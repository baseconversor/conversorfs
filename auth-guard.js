/* Conversor FS — proteção de páginas internas.
 * Executa depois que os scripts da página carregam, reaproveitando a sessão Supabase compartilhada.
 */
(() => {
  'use strict';
  async function protectPage() {
    const publicPaths = new Set(['/', '/index.html', '/inicio', '/home.html', '/login', '/cadastro.html']);
    if (publicPaths.has(location.pathname)) return;
    try {
      if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        throw new Error('Cliente de autenticação indisponível');
      }
      const client = window.supabaseClient || window._supabase || window.fs22Supabase ||
        window.supabase.createClient(
          'https://piskplionlvgrthmpzai.supabase.co',
          'sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K',
          { auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
            storage: window.conversorFsAuthStorage || window.localStorage,
            storageKey: 'fs20-conversor-auth'
          }}
        );
      const { data, error } = await client.auth.getSession();
      if (error || !data?.session?.user) {
        const next = location.pathname + location.search + location.hash;
        location.replace('/login?next=' + encodeURIComponent(next));
        return;
      }
      window.conversorFsSession = data.session;
      window.conversorFsSupabase = client;
      window.conversorFsUser = data.session.user;
      window.dispatchEvent(new CustomEvent('fs:auth-ready', { detail: { userId: data.session.user.id } }));
      if (!document.querySelector('script[data-fs-i18n]')) {
        const i18nScript = document.createElement('script');
        i18nScript.src = '/i18n.js?v=2';
        i18nScript.dataset.fsI18n = 'true';
        i18nScript.onload = loadLocaleOnboarding;
        document.head.appendChild(i18nScript);
      } else {
        loadLocaleOnboarding();
      }
      function loadLocaleOnboarding() {
        if (document.querySelector('script[data-fs-locale-onboarding]')) return;
        const localeScript = document.createElement('script');
        localeScript.src = '/locale-onboarding.js?v=2';
        localeScript.defer = true;
        localeScript.dataset.fsLocaleOnboarding = 'true';
        document.head.appendChild(localeScript);
      }
    } catch (error) {
      console.error('Proteção de acesso Conversor FS:', error);
      const next = location.pathname + location.search + location.hash;
      location.replace('/login?next=' + encodeURIComponent(next));
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', protectPage, { once: true });
  } else {
    protectPage();
  }
})();
