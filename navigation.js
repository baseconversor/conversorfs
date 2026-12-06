/* Conversor FS — navegação consistente entre páginas */
(function () {
  "use strict";
  function goBack() {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = "/mprincipal.html";
    }
  }
  function isBackControl(el) {
    if (!el || !el.closest) return false;
    const control = el.closest('a,button,[role="button"]');
    if (!control) return false;
    if (control.hasAttribute("data-fs-back")) return true;
    const label = [
      control.innerText,
      control.getAttribute("aria-label"),
      control.getAttribute("title"),
      control.getAttribute("class")
    ].filter(Boolean).join(" ").toLowerCase();
    return /\bvoltar\b|\bgo.?back\b/.test(label) || /(^|\s)back(\s|$)/.test(label);
  }
  document.addEventListener("click", function (event) {
    if (!isBackControl(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    goBack();
  }, true);
  document.addEventListener("DOMContentLoaded", function () {
    const existing = Array.from(document.querySelectorAll('a,button,[role="button"]')).some(isBackControl);
    if (!existing) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.fsBack = "true";
      button.setAttribute("aria-label", "Voltar à página anterior");
      button.title = "Voltar à página anterior";
      button.textContent = "← Voltar";
      Object.assign(button.style, {
        position: "fixed", top: "14px", left: "14px", zIndex: "9999",
        padding: "10px 14px", borderRadius: "12px",
        border: "1px solid var(--fs-border, #444)",
        background: "var(--fs-surface, #171717)",
        color: "var(--fs-text, #fff)", font: "600 13px Inter, sans-serif",
        cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,.15)"
      });
      button.addEventListener("click", goBack);
      document.body.appendChild(button);
    }
  });
  window.ConversorFSNavigation = { back: goBack };
})();