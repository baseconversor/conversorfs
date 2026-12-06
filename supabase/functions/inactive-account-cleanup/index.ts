import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLEANUP_SECRET = Deno.env.get("INACTIVE_ACCOUNT_CLEANUP_SECRET")!;
const OWNER_ID = "ebec9bc5-346b-4c37-a3d5-3a879ab43538";
const INACTIVE_DAYS = 20;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const suppliedSecret = req.headers.get("x-cleanup-secret") ?? "";
  if (!CLEANUP_SECRET || !safeEqual(suppliedSecret, CLEANUP_SECRET)) {
    return json({ error: "Unauthorized" }, 401);
  }

  let mode = "dry_run";
  try {
    const body = await req.json();
    if (body?.mode === "execute") mode = "execute";
  } catch {
    // An empty body is a safe dry run.
  }

  const now = new Date();
  const cutoff = new Date(now.getTime() - INACTIVE_DAYS * 24 * 60 * 60 * 1000);

  const [{ data: tagRows, error: tagsError }, { data: subscriptionRows, error: subsError }] =
    await Promise.all([
      admin.from("user_tags").select("user_id,tag").eq("tag", "dono"),
      admin.from("conversor_subscriptions").select("user_id").eq("status", "active")
        .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`),
    ]);

  if (tagsError) return json({ error: "Could not load owner protections", detail: tagsError.message }, 500);
  if (subsError) return json({ error: "Could not load active subscriptions", detail: subsError.message }, 500);

  const donoIds = new Set((tagRows ?? []).map((row: { user_id: string }) => row.user_id));
  const protectedSubscriptionIds = new Set((subscriptionRows ?? []).map((row: { user_id: string }) => row.user_id));

  const users: Array<Record<string, any>> = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return json({ error: "Could not list Auth users", detail: error.message }, 500);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }

  const candidates = users.flatMap((user) => {
    if (user.id === OWNER_ID || donoIds.has(user.id) || protectedSubscriptionIds.has(user.id)) return [];
    const lastAccess = new Date(user.last_sign_in_at ?? user.created_at);
    if (Number.isNaN(lastAccess.getTime()) || lastAccess > cutoff) return [];
    return [{
      id: user.id,
      email: user.email ?? null,
      last_access_at: lastAccess.toISOString(),
      inactivity_days: Math.floor((now.getTime() - lastAccess.getTime()) / 86400000),
    }];
  });

  if (mode === "dry_run") {
    return json({
      mode,
      inactivity_days: INACTIVE_DAYS,
      cutoff: cutoff.toISOString(),
      candidate_count: candidates.length,
      protected_owner_id: OWNER_ID,
      protected_dono_tag_count: donoIds.size,
      protected_active_subscription_count: protectedSubscriptionIds.size,
      candidates,
      message: "No accounts were deleted. Send mode=execute to perform deletion.",
    });
  }

  const results: Array<{ user_id: string; status: string; detail?: string }> = [];
  for (const candidate of candidates) {
    // Recheck immediately before deletion to avoid races with a fresh login,
    // a newly assigned owner tag, or a newly activated subscription.
    const { data: freshUserData, error: freshUserError } =
      await admin.auth.admin.getUserById(candidate.id);
    if (freshUserError || !freshUserData.user) {
      results.push({ user_id: candidate.id, status: "skipped", detail: "Could not revalidate account." });
      continue;
    }

    const freshLastAccess = new Date(
      freshUserData.user.last_sign_in_at ?? freshUserData.user.created_at,
    );
    if (freshLastAccess > cutoff) {
      results.push({ user_id: candidate.id, status: "skipped", detail: "User accessed the account after the initial scan." });
      continue;
    }

    const [{ data: freshOwnerTag, error: freshTagError }, { data: freshSubscription, error: freshSubError }] =
      await Promise.all([
        admin.from("user_tags").select("user_id").eq("user_id", candidate.id).eq("tag", "dono").maybeSingle(),
        admin.from("conversor_subscriptions").select("user_id").eq("user_id", candidate.id)
          .eq("status", "active").or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`).maybeSingle(),
      ]);

    if (freshTagError || freshSubError) {
      results.push({ user_id: candidate.id, status: "skipped", detail: "Could not revalidate owner tag or subscription." });
      continue;
    }
    if (freshOwnerTag || freshSubscription) {
      results.push({ user_id: candidate.id, status: "protected", detail: "Owner tag or active subscription." });
      continue;
    }

    const { data: logRow, error: logError } = await admin
      .from("conversor_account_deletion_log")
      .insert({
        user_id: candidate.id,
        email: candidate.email,
        last_access_at: candidate.last_access_at,
        inactivity_days: candidate.inactivity_days,
        status: "pending",
      })
      .select("id")
      .single();

    if (logError || !logRow) {
      results.push({ user_id: candidate.id, status: "skipped", detail: "Audit log could not be created." });
      continue;
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(candidate.id);
    if (deleteError) {
      await admin.from("conversor_account_deletion_log")
        .update({ status: "failed", error_message: deleteError.message })
        .eq("id", logRow.id);
      results.push({ user_id: candidate.id, status: "failed", detail: deleteError.message });
      continue;
    }

    await admin.from("conversor_account_deletion_log")
      .update({ status: "deleted", deleted_at: new Date().toISOString() })
      .eq("id", logRow.id);

    const cleanupErrors: string[] = [];
    for (const table of ["profiles", "user_tags", "user_roles", "conversor_notifications"]) {
      const { error } = await admin.from(table).delete().eq(table === "profiles" ? "id" : "user_id", candidate.id);
      if (error) cleanupErrors.push(`${table}: ${error.message}`);
    }

    if (cleanupErrors.length) {
      await admin.from("conversor_account_deletion_log")
        .update({ error_message: cleanupErrors.join(" | ") })
        .eq("id", logRow.id);
    }
    results.push({
      user_id: candidate.id,
      status: "deleted",
      ...(cleanupErrors.length ? { detail: cleanupErrors.join(" | ") } : {}),
    });
  }

  return json({
    mode,
    inactivity_days: INACTIVE_DAYS,
    candidate_count: candidates.length,
    deleted_count: results.filter((r) => r.status === "deleted").length,
    results,
  });
});
