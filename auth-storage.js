/* Conversor FS: sessão temporária por padrão; persistência somente por escolha explícita. */
(() => {
  const REMEMBER_KEY = 'conversorfs-remember-login';
  const AUTH_KEY = 'fs20-conversor-auth';
  if (localStorage.getItem(REMEMBER_KEY) !== '1') localStorage.removeItem(AUTH_KEY);
  window.conversorFsAuthStorage = {
    getItem(key) {
      return localStorage.getItem(REMEMBER_KEY) === '1' ? localStorage.getItem(key) : sessionStorage.getItem(key);
    },
    setItem(key, value) {
      if (localStorage.getItem(REMEMBER_KEY) === '1') {
        localStorage.setItem(key, value);
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, value);
        localStorage.removeItem(key);
      }
    },
    removeItem(key) { localStorage.removeItem(key); sessionStorage.removeItem(key); }
  };
})();
