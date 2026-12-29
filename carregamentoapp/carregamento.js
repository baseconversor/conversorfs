(() => {
  'use strict';

  const STORAGE_KEY = 'cfsChristmasSplashSeen';
  const SVG_URL = '/carregamentoapp/tela-natalina.svg?v=1';

  try {
    if (sessionStorage.getItem(STORAGE_KEY) === '1') {
      document.documentElement.classList.add('cfs-christmas-seen');
      return;
    }
    sessionStorage.setItem(STORAGE_KEY, '1');
  } catch (_) {}

  const splash = document.createElement('div');
  splash.id = 'cfsChristmasSplash';
  splash.setAttribute('role', 'button');
  splash.setAttribute('tabindex', '0');
  splash.setAttribute('aria-label', 'Entrar no Conversor FS');

  const mount = document.createElement('div');
  mount.id = 'cfsChristmasSvgMount';
  mount.setAttribute('aria-hidden', 'true');
  splash.appendChild(mount);

  const close = () => {
    if (splash.dataset.closing === '1') return;
    splash.dataset.closing = '1';
    splash.classList.add('cfs-leaving');
    window.setTimeout(() => splash.remove(), 700);
  };

  splash.addEventListener('click', close);
  splash.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      close();
    }
  });

  document.body.prepend(splash);

  fetch(SVG_URL, { cache: 'no-cache' })
    .then(response => {
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !type.includes('svg')) throw new Error('Tela de entrada indisponível');
      return response.text();
    })
    .then(source => {
      const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
      if (parsed.documentElement.localName !== 'svg' || parsed.querySelector('parsererror')) {
        throw new Error('SVG de entrada inválido');
      }
      mount.appendChild(document.importNode(parsed.documentElement, true));
      splash.style.display = 'flex';
    })
    .catch(() => splash.remove());
})();
