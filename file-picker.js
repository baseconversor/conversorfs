/* Conversor FS — seletor de arquivos compatível com Chrome Android e navegadores móveis. */
(() => {
  "use strict";

  function prepare(input) {
    if (!input || input.type !== "file") return;
    input.hidden = false;
    input.classList.remove("hidden");
    input.style.setProperty("display", "block", "important");
    input.style.position = "fixed";
    input.style.left = "1px";
    input.style.top = "1px";
    input.style.width = "1px";
    input.style.height = "1px";
    input.style.opacity = "0";
    input.style.padding = "0";
    input.style.margin = "0";
    input.style.border = "0";
    input.style.pointerEvents = "none";
    input.style.zIndex = "-1";
  }

  function open(input) {
    if (!input || input.disabled) return;
    prepare(input);
    try {
      if (typeof input.showPicker === "function") {
        input.showPicker();
        return;
      }
    } catch (_) {
      // Alguns WebViews não permitem showPicker; usa click() como alternativa.
    }
    try {
      input.click();
    } catch (error) {
      console.error("[Conversor FS] Não foi possível abrir o seletor de arquivos:", error);
    }
  }

  window.CFSOpenFilePicker = open;

  const prepareAll = () => document.querySelectorAll('input[type="file"]').forEach(prepare);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", prepareAll, { once: true });
  } else {
    prepareAll();
  }

  // Trata etiquetas associadas ou que contenham um input file.
  document.addEventListener("click", event => {
    const label = event.target.closest && event.target.closest("label");
    if (!label) return;
    const input = label.control ||
      (label.htmlFor && document.getElementById(label.htmlFor)) ||
      label.querySelector('input[type="file"]');
    if (!input || input.type !== "file" || event.target === input) return;
    event.preventDefault();
    event.stopPropagation();
    open(input);
  }, true);
})();
