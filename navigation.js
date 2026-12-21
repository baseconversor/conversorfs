/* Conversor FS — navegação e restauração de posição */
(function () {
  "use strict";
  const scrollKey = "cfs-scroll:" + location.href;
  try { history.scrollRestoration = "manual"; } catch (_) {}
  function saveScroll() {
    try { sessionStorage.setItem(scrollKey, JSON.stringify({ x: window.scrollX, y: window.scrollY })); } catch (_) {}
  }
  function restoreScroll() {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(scrollKey) || "null"); } catch (_) {}
    if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y)) return;
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(saved.x, saved.y)));
  }
  window.addEventListener("pagehide", saveScroll);
  window.addEventListener("beforeunload", saveScroll);
  window.addEventListener("pageshow", restoreScroll);
  function goBack() {
    if (history.length > 1) { history.back(); return; }
    try {
      const previous = document.referrer ? new URL(document.referrer) : null;
      if (previous && previous.origin === location.origin && previous.href !== location.href) {
        location.assign(previous.href);
        return;
      }
    } catch (_) {}
    location.assign("/app");
  }
  document.addEventListener("click", function (event) {
    const control = event.target.closest("[data-fs-back], .back");
    if (!control) return;
    event.preventDefault();
    goBack();
  }, true);
  window.ConversorFSNavigation = { back: goBack, saveScroll: saveScroll };
})();