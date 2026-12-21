/* Conversor FS — bloqueio global de páginas internas sem sessão válida. */
(() => {
  "use strict";
  const path = (location.pathname || "/").replace(/\\/+$/, "").toLowerCase() || "/";
  const publicExact = new Set([
    "/", "/index.html", "/inicio", "/home.html",
    "/login", "/cadastro", "/cadastro.html", "/conta/cadastro.html",
    "/modhub", "/modhub/", "/modhub/index.html", "/modhub/mod", "/modhub/mod.html",
    "/privacidade", "/privacidade.html", "/seguranca/privacidade.html",
    "/termos", "/termos.html", "/seguranca/termos.html",
    "/cookies", "/cookies.html", "/seguranca/cookies.html",
    "/sobre", "/sobre.html", "/paginas/sobre/index.html",
    "/ajuda", "/ajuda.html", "/paginas/ajuda/index.html"
  ]);
  if (publicExact.has(path) || path.startsWith("/api/") || path.startsWith("/supabase/")) return;

  const LOGIN_URL = "/login";
  const STORE_KEY = "conversorfs-auth-return";
  let redirecting = false;
  const style = document.createElement("style");
  style.textContent = "html.cfs-auth-pending body{visibility:hidden!important}#cfs-auth-check{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#080808;color:#fff;font:600 14px Inter,system-ui,sans-serif}#cfs-auth-check span{padding:18px 22px;border:1px solid #333;border-radius:14px;background:#111}";
  (document.head || document.documentElement).appendChild(style);
  document.documentElement.classList.add("cfs-auth-pending");
  function showCheck() {
    if (!document.body || document.getElementById("cfs-auth-check")) return;
    const node = document.createElement("div");
    node.id = "cfs-auth-check";
    node.innerHTML = "<span>Verificando sua conta...</span>";
    document.body.appendChild(node);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showCheck, { once: true });
  else showCheck();

  function goLogin() {
    if (redirecting) return;
    redirecting = true;
    const next = location.pathname + location.search + location.hash;
    try { sessionStorage.setItem(STORE_KEY, next); } catch (_) {}
    location.replace(LOGIN_URL + "?next=" + encodeURIComponent(next));
  }
  function reveal() {
    document.getElementById("cfs-auth-check")?.remove();
    document.documentElement.classList.remove("cfs-auth-pending");
  }
  function loadSdk() {
    if (window.supabase?.createClient) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Não foi possível carregar a autenticação."));
      document.head.appendChild(script);
    });
  }
  async function verify() {
    try {
      await loadSdk();
      const storage = window.conversorFsAuthStorage || window.localStorage;
      if (!window.conversorFsAuthStorage) {
        const helper = document.createElement("script");
        helper.src = "/auth-storage.js";
        document.head.appendChild(helper);
        await new Promise((resolve, reject) => { helper.onload = resolve; helper.onerror = reject; });
      }
      const client = window.supabase.createClient(
        "https://piskplionlvgrthmpzai.supabase.co",
        "sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K",
        { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
          storage: window.conversorFsAuthStorage || storage, storageKey: "fs20-conversor-auth" } }
      );
      const { data, error } = await client.auth.getSession();
      if (error || !data?.session?.access_token) { goLogin(); return; }
      const { data: verified, error: userError } = await client.auth.getUser(data.session.access_token);
      if (userError || !verified?.user?.id) { await client.auth.signOut({ scope: "local" }).catch(() => {}); goLogin(); return; }
      client.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT" || event === "USER_DELETED") goLogin();
      });
      window.conversorFsAuthGuard = { client, user: verified.user };
      reveal();
    } catch (error) {
      console.error("Falha ao validar sessão:", error);
      goLogin();
    }
  }
  verify();
})();
