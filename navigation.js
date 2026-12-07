/* Conversor FS — botão Voltar padronizado apenas nas ferramentas */
(function () {
  "use strict";
  function goBack() {
    if (window.history.length > 1) { window.history.back(); return; }
    try { const previous = document.referrer ? new URL(document.referrer) : null; if (previous && previous.origin === window.location.origin && previous.href !== window.location.href) window.location.assign(previous.href); } catch (error) { /* sem histórico interno, permanece na página */ }
  }
  function findBackControl() {
    return document.querySelector("[data-fs-back], a.back, button.back, [role='button'].back");
  }
  function installStyle() {
    if (document.getElementById("fs-back-style")) return;
    const style = document.createElement("style");
    style.id = "fs-back-style";
    style.textContent = `
      .fs-back-standard {
        box-sizing: border-box !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 8px !important;
        min-height: 42px !important;
        padding: 10px 15px !important;
        border: 1px solid rgba(255,119,20,.42) !important;
        border-radius: 12px !important;
        background: rgba(255,119,20,.10) !important;
        color: var(--fs-text, #fff) !important;
        font: 700 13px/1.2 Inter, system-ui, sans-serif !important;
        text-decoration: none !important;
        cursor: pointer !important;
        transition: background .18s ease, border-color .18s ease, transform .18s ease !important;
      }
      .fs-back-standard:hover {
        background: rgba(255,119,20,.18) !important;
        border-color: #ff7714 !important;
        transform: translateY(-1px) !important;
      }
      .fs-back-floating {
        position: fixed !important;
        top: 14px !important;
        left: 14px !important;
        z-index: 9999 !important;
      }
    `;
    document.head.appendChild(style);
  }
  function init() {
    installStyle();
    const existing = findBackControl();
    if (existing) {
      existing.classList.add("fs-back-standard");
      existing.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        goBack();
      }, true);
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fs-back-standard fs-back-floating";
    button.dataset.fsBack = "true";
    button.setAttribute("aria-label", "Voltar à página anterior");
    button.textContent = "← Voltar";
    button.addEventListener("click", goBack);
    document.body.appendChild(button);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.ConversorFSNavigation = { back: goBack };
})();