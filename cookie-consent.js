(function () {
  "use strict";
  var KEY = "cfs-cookie-consent-v1";
  var VERSION = 1;
  var ADS_CLIENT = "ca-pub-6142952232130356";
  var saved = null;
  function readChoice() {
    try {
      var value = JSON.parse(localStorage.getItem(KEY) || "null");
      if (value && value.version === VERSION && value.necessary === true &&
          typeof value.advertising === "boolean" && typeof value.analytics === "boolean") return value;
    } catch (e) {}
    return null;
  }
  function loadAdsWhenAvailable() {
    var meta = document.querySelector('meta[name="google-adsense-account"][content="' + ADS_CLIENT + '"]');
    if (!meta || document.getElementById("cfs-adsense-loader")) return;
    var script = document.createElement("script");
    script.id = "cfs-adsense-loader";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADS_CLIENT;
    document.head.appendChild(script);
  }
  function closePanels() { banner.hidden = true; settings.hidden = true; }
  function saveChoice(advertising, analytics) {
    var wasAdvertising = !!(saved && saved.advertising);
    saved = {version: VERSION, necessary: true, advertising: !!advertising, analytics: !!analytics, updatedAt: new Date().toISOString()};
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
    closePanels();
    reopen.hidden = false;
    if (saved.advertising) loadAdsWhenAvailable();
    window.dispatchEvent(new CustomEvent("cfs:consent-changed", {detail: saved}));
    if (wasAdvertising && !saved.advertising) window.location.reload();
  }
  var style = document.createElement("style");
  style.textContent = '#cfs-cookie-banner,#cfs-cookie-settings{position:fixed;z-index:999999;left:16px;right:16px;bottom:16px;margin:auto;max-width:760px;background:#111;color:#f7f7f7;border:1px solid #343434;border-radius:18px;box-shadow:0 18px 60px #0009;padding:20px;font:14px/1.55 Inter,system-ui,sans-serif}#cfs-cookie-banner[hidden],#cfs-cookie-settings[hidden],#cfs-cookie-preferences[hidden]{display:none}#cfs-cookie-banner h2,#cfs-cookie-settings h2{font:800 18px/1.25 Inter,system-ui,sans-serif;margin:0 0 8px;color:#fff}#cfs-cookie-banner p,#cfs-cookie-settings p{margin:0 0 14px;color:#d0d0d0}#cfs-cookie-banner a,#cfs-cookie-settings a{color:#ff9a52;text-decoration:underline}.cfs-cookie-actions{display:flex;flex-wrap:wrap;gap:9px}.cfs-cookie-actions button{flex:1 1 180px;min-height:43px;padding:10px 13px;border-radius:10px;border:1px solid #777;background:#242424;color:#fff;font:700 13px Inter,system-ui,sans-serif;cursor:pointer}.cfs-cookie-actions button:focus-visible,#cfs-cookie-settings button:focus-visible{outline:3px solid #ff7714;outline-offset:2px}.cfs-cookie-actions button.cfs-primary{background:#242424;border-color:#777;color:#fff}#cfs-cookie-settings{max-width:560px}.cfs-cookie-option{display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-top:1px solid #383838}.cfs-cookie-option input{width:18px;height:18px;accent-color:#ff7714;margin-top:2px}.cfs-cookie-option strong{display:block;color:#fff;margin-bottom:2px}.cfs-cookie-option small{display:block;color:#bbb;line-height:1.45}#cfs-cookie-settings .cfs-cookie-actions{margin-top:14px}#cfs-cookie-preferences{position:fixed;z-index:999990;left:12px;bottom:12px;border:1px solid #555;background:#171717;color:#fff;border-radius:999px;padding:8px 12px;font:700 11px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 3px 14px #0005}@media(max-width:520px){#cfs-cookie-banner,#cfs-cookie-settings{left:8px;right:8px;bottom:8px;padding:16px;border-radius:15px}.cfs-cookie-actions button{flex-basis:100%}#cfs-cookie-preferences{bottom:8px;left:8px}}';
  document.head.appendChild(style);
  var banner = document.createElement("section");
  banner.id = "cfs-cookie-banner";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-modal", "false");
  banner.setAttribute("aria-labelledby", "cfs-cookie-title");
  banner.hidden = true;
  banner.innerHTML = '<h2 id="cfs-cookie-title">Sua privacidade importa</h2><p>Usamos tecnologias essenciais para manter o Conversor FS funcionando. Com sua autorização, também podemos ativar cookies de publicidade. Você pode aceitar, recusar ou escolher suas preferências. Consulte a <a href="/cookies">Política de Cookies</a> e a <a href="/privacidade">Política de Privacidade</a>.</p><div class="cfs-cookie-actions"><button type="button" data-cfs-choice="accept" class="cfs-primary">Aceitar todos</button><button type="button" data-cfs-choice="reject">Recusar opcionais</button><button type="button" data-cfs-choice="manage">Gerenciar preferências</button></div>';
  var settings = document.createElement("section");
  settings.id = "cfs-cookie-settings";
  settings.setAttribute("role", "dialog");
  settings.setAttribute("aria-modal", "true");
  settings.setAttribute("aria-labelledby", "cfs-cookie-settings-title");
  settings.hidden = true;
  settings.innerHTML = '<h2 id="cfs-cookie-settings-title">Preferências de cookies</h2><p>Escolha quais tecnologias opcionais podem ser utilizadas. Os cookies necessários ficam sempre ativos para o funcionamento e a segurança do site.</p><div class="cfs-cookie-option"><input type="checkbox" checked disabled aria-label="Cookies necessários sempre ativos"><div><strong>Necessários</strong><small>Autenticação, segurança, sessão e funcionamento básico. Sempre ativos.</small></div></div><label class="cfs-cookie-option"><input id="cfs-cookie-advertising" type="checkbox"><span><strong>Publicidade</strong><small>Permite carregar o Google AdSense e tecnologias relacionadas à exibição e medição de anúncios.</small></span></label><label class="cfs-cookie-option"><input id="cfs-cookie-analytics" type="checkbox"><span><strong>Análise</strong><small>Permite ferramentas de estatística, caso sejam adicionadas futuramente. Nenhuma ferramenta de analytics está ativada atualmente.</small></span></label><div class="cfs-cookie-actions"><button type="button" data-cfs-choice="save" class="cfs-primary">Salvar preferências</button><button type="button" data-cfs-choice="reject">Recusar opcionais</button><button type="button" data-cfs-choice="close">Voltar</button></div>';
  var reopen = document.createElement("button");
  reopen.id = "cfs-cookie-preferences";
  reopen.type = "button";
  reopen.textContent = "Preferências de cookies";
  reopen.setAttribute("aria-label", "Abrir preferências de cookies");
  reopen.hidden = true;
  document.body.appendChild(banner);
  document.body.appendChild(settings);
  document.body.appendChild(reopen);
  function openSettings() {
    document.getElementById("cfs-cookie-advertising").checked = !!(saved && saved.advertising);
    document.getElementById("cfs-cookie-analytics").checked = !!(saved && saved.analytics);
    banner.hidden = true;
    settings.hidden = false;
    document.getElementById("cfs-cookie-advertising").focus();
  }
  banner.addEventListener("click", function (event) {
    var action = event.target && event.target.getAttribute("data-cfs-choice");
    if (action === "accept") saveChoice(true, true);
    if (action === "reject") saveChoice(false, false);
    if (action === "manage") openSettings();
  });
  settings.addEventListener("click", function (event) {
    var action = event.target && event.target.getAttribute("data-cfs-choice");
    if (action === "save") saveChoice(document.getElementById("cfs-cookie-advertising").checked, document.getElementById("cfs-cookie-analytics").checked);
    if (action === "reject") saveChoice(false, false);
    if (action === "close") { settings.hidden = true; if (!saved) banner.hidden = false; }
  });
  reopen.addEventListener("click", openSettings);
  saved = readChoice();
  if (saved) {
    reopen.hidden = false;
    if (saved.advertising) loadAdsWhenAvailable();
  } else banner.hidden = false;
  window.CFSConsent = {get: function () { return saved ? Object.assign({}, saved) : null; }, open: openSettings, rejectOptional: function () { saveChoice(false, false); }};
})();