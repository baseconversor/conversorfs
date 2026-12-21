import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Sessão administrativa ausente." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Configuração interna incompleta." }, 500);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = authorization.replace(/^Bearer\s+/i, "");
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Sessão inválida." }, 401);

  const { data: allowed, error: roleError } = await userClient.rpc("conversor_is_support_admin");
  if (roleError || allowed !== true) return json({ error: "Acesso restrito à administração." }, 403);

  let body: { action?: string; user_id?: string };
  try { body = await req.json(); } catch { return json({ error: "Requisição inválida." }, 400); }
  if (!body.user_id) return json({ error: "Usuário não informado." }, 400);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "get_account_status") {
    const { data: authResult, error: authLookupError } = await admin.auth.admin.getUserById(body.user_id);
    if (authLookupError || !authResult.user) return json({ error: "Não foi possível localizar a conta." }, 404);
    const bannedUntil = authResult.user.banned_until ? Date.parse(authResult.user.banned_until) : 0;
    const isBanned = Number.isFinite(bannedUntil) && bannedUntil > Date.now();
    const { data: subscriptions, error: subscriptionError } = await admin
      .from("conversor_subscriptions")
      .select("plan_id,expires_at")
      .eq("user_id", body.user_id)
      .eq("status", "active");
    if (subscriptionError) return json({ error: subscriptionError.message }, 400);
    const activePlans = (subscriptions || []).filter((item) => !item.expires_at || Date.parse(item.expires_at) > Date.now());
    const planIds = [...new Set(activePlans.map((item) => item.plan_id))];
    return json({
      success: true,
      is_banned: isBanned,
      is_universal_active: planIds.includes("universal"),
      plan_ids: planIds,
      expires_at: activePlans.find((item) => item.plan_id === "universal")?.expires_at || null,
    });
  }

  if (body.action === "toggle_ban") {
    const { data, error } = await admin.auth.admin.getUserById(body.user_id);
    if (error || !data.user) return json({ error: "Não foi possível localizar a conta." }, 404);
    const until = data.user.banned_until ? Date.parse(data.user.banned_until) : 0;
    const currentlyBanned = Number.isFinite(until) && until > Date.now();
    const { data: changed, error: changeError } = await admin.auth.admin.updateUserById(
      body.user_id,
      { ban_duration: currentlyBanned ? "none" : "876000h" },
    );
    if (changeError) return json({ error: changeError.message }, 400);
    return json({ success: true, is_banned: !currentlyBanned, banned_until: changed.user?.banned_until || null });
  }

  if (body.action === "toggle_universal") {
    const now = new Date();
    const { data: current, error: findError } = await admin
      .from("conversor_subscriptions")
      .select("id,status,expires_at")
      .eq("user_id", body.user_id)
      .eq("plan_id", "universal")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (findError) return json({ error: findError.message }, 400);

    if (current?.status === "active" && (!current.expires_at || Date.parse(current.expires_at) > now.getTime())) {
      const cancelled = await admin.from("conversor_subscriptions")
        .update({ status: "cancelled", updated_at: now.toISOString() })
        .eq("id", current.id);
      if (cancelled.error) return json({ error: cancelled.error.message }, 400);
      return json({ success: true, is_active: false });
    }

    const base = current?.expires_at && Date.parse(current.expires_at) > now.getTime()
      ? new Date(current.expires_at)
      : now;
    base.setDate(base.getDate() + 30);
    const values = {
      user_id: body.user_id,
      plan_id: "universal",
      status: "active",
      renewal_type: "manual",
      starts_at: now.toISOString(),
      expires_at: base.toISOString(),
      updated_at: now.toISOString(),
    };
    const result = current
      ? await admin.from("conversor_subscriptions").update(values).eq("id", current.id).select("id,expires_at").single()
      : await admin.from("conversor_subscriptions").insert(values).select("id,expires_at").single();
    if (result.error) return json({ error: result.error.message }, 400);
    return json({ success: true, is_active: true, plan_id: "universal", expires_at: result.data.expires_at });
  }

  return json({ error: "Ação desconhecida." }, 400);
});
