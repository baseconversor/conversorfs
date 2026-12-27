/* Conversor FS — preferências globais de aparência */
(function () {
  "use strict";
  const MODE_KEY = "conversorfs-theme";
  const LEGACY_MODE_KEY = "conversorfs-color-mode";
  const GAME_KEY = "conversorfs-game-theme";
  const ACCENTS = {
    fs19: { color: "#FF7714", hover: "#FF8A33", rgb: "255,119,20" },
    fs22: { color: "#2563EB", hover: "#3B82F6", rgb: "37,99,235" },
    fs25: { color: "#22C55E", hover: "#4ADE80", rgb: "34,197,94" }
  };

  function normalizeMode(value) { return value === "light" ? "light" : "dark"; }
  function normalizeGame(value) {
    if (value === "default" || value === "fs19") return "fs19";
    return ACCENTS[value] ? value : "fs19";
  }
  function apply(mode, game) {
    const selectedMode = normalizeMode(mode);
    const selectedGame = normalizeGame(game);
    const accent = ACCENTS[selectedGame];
    const root = document.documentElement;
    root.setAttribute("data-theme", selectedMode);
    root.setAttribute("data-fs-game", selectedGame);
    // Compatibilidade com estilos antigos do menu principal.
    root.setAttribute("data-fs-theme", selectedGame === "fs19" ? "default" : selectedGame);
    if (document.body) {
      document.body.setAttribute("data-theme", selectedMode);
      document.body.setAttribute("data-fs-game", selectedGame);
      document.body.setAttribute("data-fs-theme", selectedGame === "fs19" ? "default" : selectedGame);
    }
    root.style.setProperty("--fs-orange", accent.color);
    root.style.setProperty("--fs-orange-hover", accent.hover);
    root.style.setProperty("--fs-accent", accent.color);
    root.style.setProperty("--fs-accent-hover", accent.hover);
    root.style.setProperty("--fs-accent-rgb", accent.rgb);
    root.classList.toggle("dark", selectedMode === "dark");
    root.classList.toggle("light", selectedMode === "light");
    // Atualização imediata para componentes que dependem de JavaScript.
    const detail = { mode: selectedMode, game: selectedGame, accent };
    window.dispatchEvent(new CustomEvent("conversorfs:themechange", { detail }));
    try {
      localStorage.setItem(MODE_KEY, selectedMode);
      localStorage.setItem(LEGACY_MODE_KEY, selectedMode);
      localStorage.setItem(GAME_KEY, selectedGame);
    } catch (_) {}
    document.querySelectorAll("[data-color-mode]").forEach(button => {
      const active = button.getAttribute("data-color-mode") === selectedMode;
      button.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-fs-theme]").forEach(button => {
      const active = normalizeGame(button.getAttribute("data-fs-theme")) === selectedGame;
      button.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-game]").forEach(button => {
      const active = normalizeGame(button.getAttribute("data-game")) === selectedGame;
      button.classList.toggle("active", active);
    });
    const segmented = document.getElementById("gameSegmented");
    if (segmented) segmented.setAttribute("data-selected", selectedGame);
    return { mode: selectedMode, game: selectedGame, accent };
  }
  function read() {
    let mode = "dark", game = "fs19";
    try {
      mode = localStorage.getItem(MODE_KEY) || localStorage.getItem(LEGACY_MODE_KEY) || "dark";
      game = localStorage.getItem(GAME_KEY) || "fs19";
    } catch (_) {}
    return apply(mode, game);
  }
  function setMode(mode) {
    const current = read();
    return apply(mode, current.game);
  }
  function setGame(game) {
    const current = read();
    return apply(current.mode, game);
  }

  read();
  document.addEventListener("DOMContentLoaded", function () {
    read(); // Aplica também os atributos/classes ao body após sua criação.
    document.querySelectorAll("[data-fs-theme]").forEach(button => {
      button.addEventListener("click", () => setGame(button.getAttribute("data-fs-theme")));
    });
    document.querySelectorAll("[data-color-mode]").forEach(button => {
      button.addEventListener("click", () => setMode(button.getAttribute("data-color-mode")));
    });
  });
  window.ConversorFSTheme = {
    set: setMode,
    setGame,
    get: () => read().mode,
    getGame: () => read().game,
    getPreferences: read
  };
  // Alias compatível com o controlador antigo do menu principal.
  window.ConversorTheme = {
    setMode,
    setGame,
    getMode: () => read().mode,
    getGame: () => read().game
  };

  // Mantém todas as abas sincronizadas quando uma preferência é alterada.
  window.addEventListener("storage", function (event) {
    if (event.key === MODE_KEY || event.key === LEGACY_MODE_KEY || event.key === GAME_KEY) read();
  });
  // Restaura o estado quando o navegador retorna a uma página pelo histórico/BFCache.
  window.addEventListener("pageshow", read);
  window.addEventListener("focus", read);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) read();
  });

  function installGlobalBackButton() {
    const path = (window.location.pathname || "/").replace(/\/+$/, "").toLowerCase() || "/";
    const excludedPaths = new Set(["/", "/index.html", "/home", "/home.html", "/cadastro", "/cadastro.html", "/login", "/app", "/app.html", "/mprincipal", "/mprincipal.html", "/converter/zip", "/converter/zip/index.html", "/converter/apk", "/converter/apk/index.html", "/converter/fs22", "/converter/fs22/index22.html"]);
    const pageBackButton = document.querySelector('[data-fs-back], [aria-label="Voltar"], .back-btn, .manager-back, button[onclick*="handleBack"], a.back, button.back');
    if (excludedPaths.has(path) || pageBackButton || document.getElementById("fs-global-back")) return;
    const button = document.createElement("button");
    button.id = "fs-global-back";
    button.type = "button";
    button.className = "fs-global-back";
    button.setAttribute("aria-label", "Voltar");
    button.title = "Voltar";
    button.innerHTML = '<span aria-hidden="true">‹</span><span class="fs-global-back-label">Voltar</span>';
    button.addEventListener("click", function () {
      if (window.history.length > 1) window.history.back();
      else window.location.href = "/app";
    });
    document.body.appendChild(button);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", installGlobalBackButton, { once: true });
  else installGlobalBackButton();
})();