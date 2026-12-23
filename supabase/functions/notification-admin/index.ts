import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OWNER_ID = "fe3797a8-4754-4e51-abc3-113113afe207";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function validActionUrl(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > 500) throw new Error("Link de ação inválido.");
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
  const url = new URL(value);
  if (url.protocol !== "https:" || !["conversorfs.vercel.app", "conversor-fs.vercel.app"].includes(url.hostname)) {
    throw new Error("Use um caminho interno do Conversor FS ou um link HTTPS do próprio site.");
  }
  return url.toString();
}

const authClient = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function loadUsers() {
  const users: Array<Record<string, any>> = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const ids = users.map((u) => u.id);
  const profilesById = new Map<string, Record<string, any>>();
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await admin.from("profiles").select("id,username,display_name").in("id", ids.slice(i, i + 500));
    if (error) throw error;
    for (const profile of data ?? []) profilesById.set(profile.id, profile);
  }
  return users.map((u) => {
    const profile = profilesById.get(u.id);
    return {
      id: u.id,
      email: u.email ?? "",
      username: profile?.username ?? "",
      display_name: profile?.display_name ?? "",
    };
  }).sort((a, b) => (a.display_name || a.username || a.email).localeCompare(b.display_name || b.username || b.email, "pt-BR"));
}

function isAllowedPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const hosts = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "push.services.mozilla.com", "web.push.apple.com", "notify.windows.com"];
    return url.protocol === "https:" && !url.username && !url.password && hosts.some((host) => url.hostname === host || url.hostname.endsWith("." + host));
  } catch { return false; }
}
async function sendPushToUsers(userIds: string[], payload: Record<string, unknown>) {
  const subscriptions: Array<Record<string, any>> = [];
  for (let i = 0; i < userIds.length; i += 500) {
    const { data, error } = await admin.from("conversor_push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth").in("user_id", userIds.slice(i, i + 500));
    if (error) throw error;
    subscriptions.push(...(data ?? []));
  }
  if (!subscriptions.length) return { sent: 0, failed: 0, removed: 0, subscribed: 0 };
  let removed = 0;
  const invalid = subscriptions.filter((sub) => !isAllowedPushEndpoint(sub.endpoint));
  for (const sub of invalid) {
    const { error } = await admin.from("conversor_push_subscriptions").delete().eq("id", sub.id);
    if (!error) removed++;
  }
  const validSubscriptions = subscriptions.filter((sub) => isAllowedPushEndpoint(sub.endpoint));
  if (!validSubscriptions.length) return { sent: 0, failed: 0, removed, subscribed: subscriptions.length };
  const { data: vapid, error: vapidError } = await admin.rpc("get_conversor_push_vapid");
  if (vapidError || !vapid?.publicKey || !vapid?.privateKey || !vapid?.subject) throw vapidError ?? new Error("Configuração VAPID indisponível.");
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  let sent = 0, failed = 0;
  for (let i = 0; i < validSubscriptions.length; i += 20) {
    const batch = validSubscriptions.slice(i, i + 20);
    await Promise.all(batch.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: "normal" });
        sent++;
      } catch (error) {
        const statusCode = Number((error as any)?.statusCode ?? 0);
        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await admin.from("conversor_push_subscriptions").delete().eq("id", sub.id);
          if (deleteError) console.error("push subscription cleanup:", deleteError); else removed++;
        } else { failed++; console.error("web push delivery failed:", statusCode, (error as Error)?.message ?? error); }
      }
    }));
  }
  return { sent, failed, removed, subscribed: subscriptions.length };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return json({ error: "Faça login para continuar." }, 401);

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Sessão inválida ou expirada." }, 401);
  if (authData.user.id !== OWNER_ID) return json({ error: "Acesso permitido somente ao dono do Conversor FS." }, 403);

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: "Corpo da solicitação inválido." }, 400); }

  try {
    if (body.action === "users") {
      return json({ users: await loadUsers() });
    }

    if (body.action === "history") {
      const { data, error } = await admin.from("conversor_notification_broadcasts")
        .select("id,title,message,recipient_count,sent_at")
        .order("sent_at", { ascending: false }).limit(50);
      if (error) throw error;
      return json({ broadcasts: data ?? [] });
    }

    if (body.action !== "send") return json({ error: "Ação desconhecida." }, 400);

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const details = typeof body.full_details === "string" ? body.full_details.trim() : "";
    const summary = typeof body.summary === "string" ? body.summary.trim() : details.slice(0, 220);
    const category = ["profile", "system", "modhub", "subscription"].includes(body.category) ? body.category : "system";
    const actionLabel = typeof body.action_label === "string" ? body.action_label.trim().slice(0, 40) : null;
    const actionUrl = validActionUrl(body.action_url);

    if (!title || title.length > 120) return json({ error: "O título deve ter entre 1 e 120 caracteres." }, 400);
    if (!details || details.length > 5000) return json({ error: "A mensagem deve ter entre 1 e 5.000 caracteres." }, 400);
    if (summary.length > 300) return json({ error: "O resumo pode ter no máximo 300 caracteres." }, 400);
    if ((actionLabel && !actionUrl) || (!actionLabel && actionUrl)) return json({ error: "Preencha o texto e o link da ação juntos." }, 400);

    const users = await loadUsers();
    const recipient = body.recipient === "all" ? "all" : String(body.recipient ?? "");
    const recipients = recipient === "all" ? users : users.filter((u) => u.id === recipient);
    if (!recipients.length) return json({ error: "Nenhum destinatário válido foi encontrado." }, 400);

    const { data: broadcast, error: broadcastError } = await admin
      .from("conversor_notification_broadcasts")
      .insert({ title, message: details, sent_by: authData.user.id, recipient_count: 0 })
      .select("id").single();
    if (broadcastError || !broadcast) throw broadcastError ?? new Error("Não foi possível registrar o envio.");

    let inserted = 0;
    for (let i = 0; i < recipients.length; i += 500) {
      const batch = recipients.slice(i, i + 500).map((user) => ({
        user_id: user.id,
        title,
        message: details,
        is_read: false,
        broadcast_id: broadcast.id,
        category,
        summary,
        full_details: details,
        action_label: actionLabel,
        action_url: actionUrl,
      }));
      const { error } = await admin.from("conversor_notifications").insert(batch);
      if (error) {
        await admin.from("conversor_notification_broadcasts")
          .update({ recipient_count: inserted }).eq("id", broadcast.id);
        throw new Error(`Envio parcial: ${inserted} de ${recipients.length} destinatários. ${error.message}`);
      }
      inserted += batch.length;
    }

    const { error: countError } = await admin.from("conversor_notification_broadcasts")
      .update({ recipient_count: inserted }).eq("id", broadcast.id);
    if (countError) throw countError;

    let pushStats = { sent: 0, failed: 0, removed: 0, subscribed: 0 };
    try {
      pushStats = await sendPushToUsers(recipients.map((user) => user.id), { title, body: summary || details.slice(0, 220), url: actionUrl || "/notificacoes.html", tag: broadcast.id, category });
    } catch (pushError) { console.error("notification-admin push delivery:", pushError); }
    return json({ success: true, broadcast_id: broadcast.id, recipient_count: inserted, push: pushStats });
  } catch (error) {
    console.error("notification-admin:", error);
    return json({ error: error instanceof Error ? error.message : "Erro interno ao processar notificações." }, 500);
  }
});
