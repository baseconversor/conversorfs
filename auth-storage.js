/* Conversor FS: sessão temporária por padrão; persistência somente por escolha explícita. */
(() => {
  const REMEMBER_KEY = 'conversorfs-remember-login';
  const AUTH_KEY = 'fs20-conversor-auth';
  const ADMIN_COOKIE = 'cfs_admin_session';

  function syncAdminCookie(rawValue) {
    let token = '';
    let expiresAt = 0;
    try {
      const session = rawValue ? JSON.parse(rawValue) : null;
      token = typeof session?.access_token === 'string' ? session.access_token : '';
      expiresAt = Number(session?.expires_at || 0);
    } catch (_) {}

    if (!token) {
      document.cookie = ADMIN_COOKIE + '=; Path=/; SameSite=Lax; Secure; Max-Age=0';
      return;
    }

    const remember = localStorage.getItem(REMEMBER_KEY) === '1';
    const maxAge = remember && expiresAt
      ? Math.max(60, Math.min(604800, expiresAt - Math.floor(Date.now() / 1000)))
      : 0;
    document.cookie = ADMIN_COOKIE + '=' + encodeURIComponent(token) +
      '; Path=/; SameSite=Lax; Secure' + (maxAge ? '; Max-Age=' + maxAge : '');
  }

  if (localStorage.getItem(REMEMBER_KEY) !== '1') localStorage.removeItem(AUTH_KEY);
  window.conversorFsAuthStorage = {
    getItem(key) {
      const value = localStorage.getItem(REMEMBER_KEY) === '1'
        ? localStorage.getItem(key)
        : sessionStorage.getItem(key);
      if (key === AUTH_KEY) syncAdminCookie(value);
      return value;
    },
    setItem(key, value) {
      if (localStorage.getItem(REMEMBER_KEY) === '1') {
        localStorage.setItem(key, value);
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, value);
        localStorage.removeItem(key);
      }
      if (key === AUTH_KEY) syncAdminCookie(value);
    },
    removeItem(key) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
      if (key === AUTH_KEY) syncAdminCookie(null);
    }
  };
})();
