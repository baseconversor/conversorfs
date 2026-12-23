import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OWNER_USER_ID = "fe3797a8-4754-4e51-abc3-113113afe207";
const ALLOWED_ORIGINS = new Set(["https://conversorfs.com.br", "https://www.conversorfs.com.br"]);
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://conversorfs.com.br",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json"
});
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: cors(origin) });

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function makeRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const raw = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "").toUpperCase();
  return "CFS-" + raw.match(/.{1,6}/g)!.join("-");
}
function validUsername(v: unknown) {
  return typeof v === "string" && /^[a-z0-9_]+$/.test(v.toLowerCase());
}
function validNewUsername(v: unknown) {
  return typeof v === "string" && /^[a-z0-9_]+$/.test(v);
}
async function syncPublicProfile(userId: string, username: string) {
  await rest("/rest/v1/profiles?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: userId, username, display_name: username })
  });
}
async function publicUsernameTaken(username: string, exceptUserId = "") {
  const rows = await rest("/rest/v1/profiles?username=eq." + encodeURIComponent(username) + "&select=id&limit=2");
  return Array.isArray(rows) && rows.some((row: any) => row.id !== exceptUserId);
}
function validPassword(v: unknown) {
  return typeof v === "string" && v.length > 0 && new TextEncoder().encode(v).length <= 72;
}
async function rest(path: string, init: RequestInit = {}) {
  const response = await fetch(SUPABASE_URL + path, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  const text = await response.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(data?.message || data?.msg || data?.error_description || data?.error || "Falha interna de autenticação.");
  return data;
}
async function db(action: string, data: Record<string, unknown>) {
  return await rest("/rest/v1/rpc/username_auth_db", { method: "POST", body: JSON.stringify({ p_action: action, p_data: data }) });
}
async function gateway(action: string, data: Record<string, unknown>) {
  return await rest("/rest/v1/rpc/auth_gateway_db", { method: "POST", body: JSON.stringify({ p_action: action, p_data: data }) });
}
async function admin(method: string, path: string, body?: unknown) {
  return await rest("/auth/v1/admin/" + path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}
async function userFromToken(token: string) {
  const r = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + token } });
  if (!r.ok) throw new Error("Sua sessão expirou. Entre novamente.");
  return await r.json();
}
async function signIn(email: string, password: string, publicKey: string) {
  const r = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: { apikey: publicKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const reason = String(data.msg || data.message || data.error_description || "").toLowerCase();
    if (reason.includes("email not confirmed")) throw new Error("Confirme seu e-mail pelo link enviado antes de entrar.");
    if (reason.includes("invalid login credentials")) throw new Error("Usuário ou senha incorretos.");
    throw new Error("O serviço de autenticação não conseguiu validar o acesso. Tente novamente em instantes.");
  }
  return data;
}
async function newRecoveryCode(userId: string) {
  const code = makeRecoveryCode();
  await db("store_recovery", { user_id: userId, code_hash: await sha256(code) });
  return code;
}
async function verifyPassword(profile: any, password: string, publicKey: string) {
  if (typeof password !== "string" || !password.length) throw new Error("Informe sua senha atual.");
  await signIn(profile.auth_email, password, publicKey);
}
async function verifyRecovery(userId: string, code: string) {
  if (!code || typeof code !== "string") throw new Error("Informe o código de recuperação.");
  const hash = await sha256(code.trim().toUpperCase());
  const consumed = await db("consume_recovery", { user_id: userId, code_hash: hash });
  if (!consumed?.consumed) throw new Error("Código de recuperação inválido ou já utilizado.");
}
async function isOwner(userId: string) {
  if (userId === OWNER_USER_ID) return true;
  const rows = await rest("/rest/v1/user_tags?user_id=eq." + encodeURIComponent(userId) + "&tag=eq.dono&select=id&limit=1");
  return Array.isArray(rows) && rows.length > 0;
}
async function authProfile(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Sessão não informada.");
  const user = await userFromToken(token);
  const profile = await db("profile_by_id", { user_id: user.id });
  if (!profile) throw new Error("Perfil da conta não encontrado.");
  return { token, user, profile };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405, origin);
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origem não autorizada." }, 403, origin);

  try {
    const body = await req.json();
    const action = String(body.action || "");
    const publicKey = req.headers.get("apikey") || "";
    const deviceToken = String(body.device_token || "");
    const deviceHash = deviceToken ? await sha256(deviceToken) : "";
    const deviceLabel = String(body.device_label || "Dispositivo").slice(0, 80);

    if (action === "signup") {
      const username = String(body.username || "").trim().toLowerCase();
      const password = body.password;
      if (/^CFS-/i.test(username)) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      if (!validNewUsername(username)) throw new Error("Use apenas letras minúsculas, números ou underline no usuário.");
      if (!validPassword(password)) throw new Error("A senha deve ter entre 1 e 72 bytes.");
      if (!deviceHash) throw new Error("Não foi possível identificar este dispositivo. Atualize a página.");
      const linkedCount = Number(await gateway("device_count", { device_key_hash: deviceHash }));
      if (linkedCount >= 2) throw new Error("Este aparelho já atingiu o limite de 2 contas.");
      const used = await db("lookup_username", { username });
      if (used || await publicUsernameTaken(username)) throw new Error("Esse nome de usuário já está em uso.");
      const passwordHash = await sha256(String(password).trim().toUpperCase());
      const codeCheck = await db("recovery_hash_exists", { code_hash: passwordHash });
      if (codeCheck?.exists) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      const email = username + "@accounts.conversorfs.app";
      const created = await admin("POST", "users", {
        email, password, email_confirm: true,
        user_metadata: { username, display_name: username }
      });
      const userId = created.user?.id || created.id;
      if (!userId) throw new Error("Não foi possível criar a conta.");
      try {
        await db("create_profile", { user_id: userId, username, auth_email: email, display_name: username });
        await rest("/rest/v1/profiles?id=eq." + userId, { method: "PATCH", body: JSON.stringify({ username, username_changed_at: null }) }).catch(() => null);
        await gateway("device_register", { user_id: userId, device_key_hash: deviceHash, device_label: deviceLabel, is_primary: true });
        const recoveryCode = await newRecoveryCode(userId);
        const session = await signIn(email, password, publicKey);
        return json({ success: true, session, recovery_code: recoveryCode, username }, 200, origin);
      } catch (e) {
        await admin("DELETE", "users/" + userId).catch(() => null);
        throw e;
      }
    }


    if (action === "register_email_profile") {
      const username = String(body.username || "").trim().toLowerCase();
      const email = String(body.email || "").trim().toLowerCase();
      const userId = String(body.user_id || "");
      if (!validNewUsername(username)) throw new Error("Use apenas letras minúsculas, números ou underline no usuário.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um Gmail ou endereço de e-mail válido.");
      if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("Cadastro inválido. Atualize a página e tente novamente.");
      const authRecord = await admin("GET", "users/" + userId);
      const authUser = authRecord.user || authRecord;
      if (String(authUser.email || "").toLowerCase() !== email) throw new Error("Não foi possível validar o e-mail deste cadastro.");
      const existing = await db("profile_by_id", { user_id: userId });
      if (existing) {
        if (String(existing.username || "").toLowerCase() !== username || String(existing.auth_email || "").toLowerCase() !== email) {
          throw new Error("Esta conta já possui um perfil diferente. Entre em contato com o suporte.");
        }
        await syncPublicProfile(userId, existing.username);
        return json({ success: true, message: "Perfil já cadastrado e sincronizado." }, 200, origin);
      }
      const collision = await db("lookup_username", { username });
      if (collision || await publicUsernameTaken(username, userId)) throw new Error("Esse nome de usuário já está em uso.");
      await db("create_profile", { user_id: userId, username, auth_email: email, display_name: username });
      await syncPublicProfile(userId, username);
      return json({ success: true, message: "Perfil criado. Confirme o e-mail para liberar o acesso." }, 200, origin);
    }

    if (action === "login_email") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = body.password;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !validPassword(password)) throw new Error("Informe e-mail e uma senha válida.");
      if (!deviceHash) throw new Error("Não foi possível identificar este dispositivo.");
      const profile = await db("lookup_email", { email });
      if (!profile || profile.account_status !== "active") throw new Error("E-mail ou senha incorretos.");
      const session = await signIn(profile.auth_email, password, publicKey);
      const device = await gateway("device_lookup_user", { device_key_hash: deviceHash, user_id: profile.user_id });
      const linkedCount = Number(await gateway("device_count", { device_key_hash: deviceHash }));
      const devices = await gateway("user_devices", { user_id: profile.user_id });
      const ownDevice = Boolean(device);
      if (!ownDevice && linkedCount >= 2) throw new Error("Este aparelho já atingiu o limite de 2 contas.");
      if (!ownDevice && (devices || []).length > 0 && linkedCount === 0 && !(await isOwner(profile.user_id))) {
        await gateway("device_request", { user_id: profile.user_id, device_key_hash: deviceHash, device_label: deviceLabel });
        return json({ error: "Este é um novo dispositivo. Foi enviada uma solicitação de autorização ao proprietário." }, 403, origin);
      }
      if (!ownDevice) await gateway("device_register", { user_id: profile.user_id, device_key_hash: deviceHash, device_label: deviceLabel, is_primary: true });
      else await gateway("device_touch", { user_id: profile.user_id, device_key_hash: deviceHash });
      return json({ success: true, session, username: profile.username }, 200, origin);
    }

    if (action === "oauth_profile") {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!token) throw new Error("Sessão Google não encontrada.");
      const user = await userFromToken(token);
      const oauthLinkedCount = Number(await gateway("device_count", { device_key_hash: deviceHash }));
      if (oauthLinkedCount >= 2 && !(await gateway("device_lookup_user", { device_key_hash: deviceHash, user_id: user.id }))) throw new Error("Este aparelho já atingiu o limite de 2 contas.");
      let profile = await db("profile_by_id", { user_id: user.id });
      if (!profile) {
        const email = String(user.email || "").toLowerCase();
        if (!email || !user.email_confirmed_at) throw new Error("Confirme seu e-mail Google antes de continuar.");
        const localPart = email.split("@")[0] || "usuario";
        let base = localPart.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
        if (!base) base = "usuario";
        let username = "";
        for (let n = 0; n < 1000; n++) {
          const suffix = n === 0 ? "" : n.toString(36);
          const candidate = base + suffix;
          const collision = await db("lookup_username", { username: candidate });
          if (!collision && !(await publicUsernameTaken(candidate, user.id))) { username = candidate; break; }
        }
        if (!username) throw new Error("Não foi possível gerar um usuário exclusivo. Tente novamente.");
        profile = await db("create_profile", { user_id: user.id, username, auth_email: email, display_name: username });
        await syncPublicProfile(user.id, username);
        profile = await db("profile_by_id", { user_id: user.id });
      }
      if (!profile || profile.account_status !== "active") throw new Error("Perfil sem permissão de acesso.");
      await syncPublicProfile(user.id, profile.username).catch(() => null);
      const device = await gateway("device_lookup_user", { device_key_hash: deviceHash, user_id: user.id });
      const linkedCount = Number(await gateway("device_count", { device_key_hash: deviceHash }));
      const devices = await gateway("user_devices", { user_id: user.id });
      const ownDevice = Boolean(device);
      if (!ownDevice && linkedCount >= 2) throw new Error("Este aparelho já atingiu o limite de 2 contas.");
      if (!ownDevice && (devices || []).length > 0 && linkedCount === 0 && !(await isOwner(user.id))) {
        await gateway("device_request", { user_id: user.id, device_key_hash: deviceHash, device_label: deviceLabel });
        throw new Error("Este é um novo dispositivo. Foi enviada uma solicitação de autorização ao proprietário.");
      }
      if (!ownDevice) await gateway("device_register", { user_id: user.id, device_key_hash: deviceHash, device_label: deviceLabel, is_primary: true });
      else await gateway("device_touch", { user_id: user.id, device_key_hash: deviceHash });
      return json({ success: true, username: profile.username }, 200, origin);
    }

    if (action === "login") {
      const username = String(body.username || "").trim().toLowerCase();
      const password = body.password;
      if (/^CFS-/i.test(username)) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      if (!validUsername(username) || !validPassword(password)) throw new Error("Informe usuário e uma senha válida.");
      if (!deviceHash) throw new Error("Não foi possível identificar este dispositivo.");
      const source = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      const sourceHash = await sha256(source);
      const limit = await gateway("rate_check", { username, source_hash: sourceHash });
      if (limit?.blocked) return json({ error: "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente." }, 429, origin);
      const profile = await db("lookup_username", { username });
      if (!profile || profile.account_status !== "active") {
        await gateway("log_attempt", { username, source_hash: sourceHash, succeeded: false });
        throw new Error("Usuário ou senha incorretos.");
      }
      let session;
      try { session = await signIn(profile.auth_email, password, publicKey); }
      catch {
        await gateway("log_attempt", { username, source_hash: sourceHash, succeeded: false });
        throw new Error("Usuário ou senha incorretos.");
      }
      const device = await gateway("device_lookup_user", { device_key_hash: deviceHash, user_id: profile.user_id });
      const linkedCount = Number(await gateway("device_count", { device_key_hash: deviceHash }));
      const devices = await gateway("user_devices", { user_id: profile.user_id });
      const ownDevice = Boolean(device);
      if (!ownDevice && linkedCount >= 2) {
        await gateway("log_attempt", { username, source_hash: sourceHash, succeeded: false });
        throw new Error("Este aparelho já atingiu o limite de 2 contas.");
      }
      if (!ownDevice && (devices || []).length > 0 && linkedCount === 0 && !(await isOwner(profile.user_id))) {
        await gateway("device_request", { user_id: profile.user_id, device_key_hash: deviceHash, device_label: deviceLabel });
        await gateway("log_attempt", { username, source_hash: sourceHash, succeeded: false });
        return json({ error: "Este é um novo dispositivo. Foi enviada uma solicitação de autorização ao proprietário." }, 403, origin);
      }
      if (!ownDevice) await gateway("device_register", { user_id: profile.user_id, device_key_hash: deviceHash, device_label: deviceLabel, is_primary: true });
      else await gateway("device_touch", { user_id: profile.user_id, device_key_hash: deviceHash });
      await gateway("log_attempt", { username, source_hash: sourceHash, succeeded: true });
      return json({ success: true, session, username: profile.username }, 200, origin);
    }

    if (action === "recover_password") {
      const username = String(body.username || "").trim().toLowerCase();
      const code = String(body.recovery_code || "").trim().toUpperCase();
      const password = body.new_password;
      if (!validPassword(password)) throw new Error("A senha deve ter entre 1 e 72 bytes.");
      const profile = await db("lookup_username", { username });
      if (!profile) throw new Error("Usuário ou código inválido.");
      if ((await db("recovery_hash_exists", { code_hash: await sha256(password) }))?.exists) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      await verifyRecovery(profile.user_id, code);
      await admin("PUT", "users/" + profile.user_id, { password });
      const recoveryCode = await newRecoveryCode(profile.user_id);
      return json({ success: true, recovery_code: recoveryCode, message: "Senha redefinida. Guarde o novo código de recuperação." }, 200, origin);
    }

    if (action === "change_password") {
      const { user, profile } = await authProfile(req);
      const nextPassword = body.new_password;
      if (!validPassword(nextPassword)) throw new Error("A senha deve ter entre 1 e 72 bytes.");
      if ((await db("recovery_hash_exists", { code_hash: await sha256(String(nextPassword).trim().toUpperCase()) }))?.exists) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      let usedCode = false;
      if (body.recovery_code) { await verifyRecovery(user.id, String(body.recovery_code)); usedCode = true; }
      else await verifyPassword(profile, String(body.current_password || ""), publicKey);
      await admin("PUT", "users/" + user.id, { password: nextPassword });
      const recoveryCode = usedCode ? await newRecoveryCode(user.id) : null;
      return json({ success: true, ...(recoveryCode ? { recovery_code: recoveryCode } : {}) }, 200, origin);
    }

    if (action === "change_username") {
      const { user, profile } = await authProfile(req);
      const username = String(body.new_username || "").trim().toLowerCase();
      if (/^CFS-/i.test(username)) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      if (!validNewUsername(username)) throw new Error("Use apenas letras minúsculas, números ou underline no usuário.");
      const hashCandidate = await sha256(username.trim().toUpperCase());
      if ((await db("recovery_hash_exists", { code_hash: hashCandidate }))?.exists) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      const collision = await db("lookup_username", { username });
      if ((collision && collision.user_id !== user.id) || await publicUsernameTaken(username, user.id)) throw new Error("Esse nome de usuário já está em uso.");
      if (username === profile.username) throw new Error("Esse já é seu nome de usuário.");
      if (profile.username_changed_at && Date.now() < new Date(profile.username_changed_at).getTime() + 5 * 86400000) throw new Error("Você só poderá alterar o nome de usuário novamente após 5 dias.");
      if (body.recovery_code) await verifyRecovery(user.id, String(body.recovery_code));
      else await verifyPassword(profile, String(body.current_password || ""), publicKey);
      const changed = await db("change_username", { user_id: user.id, username, auth_email: profile.auth_email });
      await rest("/rest/v1/profiles?id=eq." + user.id, { method: "PATCH", body: JSON.stringify({ username, display_name: username, username_changed_at: changed.username_changed_at }) });
      await rest("/rest/v1/profiles?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ id: user.id, username, display_name: username, username_changed_at: changed.username_changed_at }) });
      await admin("PUT", "users/" + user.id, { user_metadata: { ...(user.user_metadata || {}), username } }).catch(() => null);
      const replacement = body.recovery_code ? await newRecoveryCode(user.id) : null;
      return json({ success: true, username: changed.username, username_changed_at: changed.username_changed_at, recovery_code: replacement }, 200, origin);
    }

    if (action === "delete_account") {
      const { user, profile } = await authProfile(req);
      if (await isOwner(user.id)) throw new Error("A conta do proprietário não pode ser excluída.");
      if (body.recovery_code) await verifyRecovery(user.id, String(body.recovery_code));
      else await verifyPassword(profile, String(body.current_password || ""), publicKey);
      await admin("DELETE", "users/" + user.id);
      return json({ success: true }, 200, origin);
    }

    if (action === "get_profile") {
      const { user, profile } = await authProfile(req);
      return json({ success: true, profile: { user_id: user.id, username: profile.username, display_name: profile.username, username_changed_at: profile.username_changed_at, account_status: profile.account_status } }, 200, origin);
    }

    if (action === "owner_recover_account") {
      const { user } = await authProfile(req);
      if (!(await isOwner(user.id))) throw new Error("Acesso restrito ao proprietário.");
      const username = String(body.username || "").trim().toLowerCase();
      const nextPassword = body.new_password;
      if (!validPassword(nextPassword)) throw new Error("A senha deve ter entre 1 e 72 bytes.");
      if ((await db("recovery_hash_exists", { code_hash: await sha256(String(nextPassword).trim().toUpperCase()) }))?.exists) throw new Error("Você não pode usar o código de recuperação como usuário ou senha.");
      const target = await db("lookup_username", { username });
      if (!target) throw new Error("Conta não encontrada.");
      if (await isOwner(target.user_id)) throw new Error("A recuperação da própria conta do proprietário deve ser feita pelo acesso seguro do Supabase.");
      await admin("PUT", "users/" + target.user_id, { password: nextPassword });
      const recoveryCode = await newRecoveryCode(target.user_id);
      return json({ success: true, username, recovery_code: recoveryCode, message: "Senha redefinida pelo proprietário. Entregue o novo código ao titular por um canal seguro." }, 200, origin);
    }

    if (action === "owner_device_requests") {
      const { user } = await authProfile(req);
      if (!(await isOwner(user.id))) throw new Error("Acesso restrito ao proprietário.");
      return json({ success: true, requests: await gateway("owner_requests", { owner_id: user.id }) }, 200, origin);
    }

    if (action === "owner_approve_device") {
      const { user } = await authProfile(req);
      if (!(await isOwner(user.id))) throw new Error("Acesso restrito ao proprietário.");
      await gateway("owner_approve_device", { owner_id: user.id, request_id: body.request_id, replace_primary: Boolean(body.replace_primary) });
      return json({ success: true }, 200, origin);
    }

    if (action === "owner_revoke_device") {
      const { user } = await authProfile(req);
      if (!(await isOwner(user.id))) throw new Error("Acesso restrito ao proprietário.");
      await gateway("owner_revoke_device", { owner_id: user.id, device_id: body.device_id });
      return json({ success: true }, 200, origin);
    }

    throw new Error("Ação de autenticação desconhecida.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado.";
    const status = /not allowed|restrito|não autorizada/i.test(message) ? 403 : 400;
    return json({ error: message }, status, origin);
  }
});
