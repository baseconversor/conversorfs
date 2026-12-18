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

  function loadAds() {
    var meta = document.querySelector('meta[name="google-adsense-account"][content="' + ADS_CLIENT + '"]');
    if (!meta || document.getElementById("cfs-adsense-loader")) return;
    var script = document.createElement("script");
    script.id = "cfs-adsense-loader";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADS_CLIENT;
    document.head.appendChild(script);
  }

  var savedChoice = readChoice();
  if (savedChoice) {
    if (savedChoice.advertising) loadAds();
    window.CFSConsent = { get: function () { return Object.assign({}, savedChoice); } };
    return;
  }

  var style = document.createElement("style");
  style.textContent =
    '#cfs-cookie-banner{position:fixed;z-index:999999;left:12px;right:12px;bottom:12px;margin:auto;max-width:560px;background:#171717;color:#f4f4f4;border:1px solid #383838;border-radius:12px;box-shadow:0 8px 28px #0008;padding:12px 14px;font:12px/1.45 Inter,system-ui,sans-serif}' +
    '#cfs-cookie-banner[hidden]{display:none}' +
    '#cfs-cookie-banner p{margin:0 0 10px;color:#d0d0d0}' +
    '#cfs-cookie-banner a{color:#ff9a52;text-decoration:underline}' +
    '.cfs-cookie-actions{display:flex;gap:8px}' +
    '.cfs-cookie-actions button{flex:1;min-height:34px;padding:7px 10px;border:1px solid #666;border-radius:8px;background:#242424;color:#fff;font:700 12px Inter,system-ui,sans-serif;cursor:pointer}' +
    '.cfs-cookie-actions button:focus-visible{outline:2px solid #ff7714;outline-offset:2px}' +
    '@media(max-width:420px){#cfs-cookie-banner{left:8px;right:8px;bottom:8px;padding:10px}.cfs-cookie-actions{gap:6px}.cfs-cookie-actions button{font-size:11px;padding:7px 5px}}';
  document.head.appendChild(style);

  var banner = document.createElement("section");
  banner.id = "cfs-cookie-banner";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-modal", "false");
  banner.setAttribute("aria-labelledby", "cfs-cookie-title");
  banner.innerHTML =
    '<p id="cfs-cookie-title"><strong>Sua privacidade importa.</strong> Usamos cookies necessários e, com sua autorização, publicidade. Consulte a <a href="/cookies">Política de Cookies</a> e a <a href="/privacidade">Privacidade</a>.</p>' +
    '<div class="cfs-cookie-actions">' +
    '<button type="button" data-cfs-choice="accept">Aceitar</button>' +
    '<button type="button" data-cfs-choice="reject">Recusar</button>' +
    '</div>';
  document.body.appendChild(banner);

  function choose(advertising) {
    savedChoice = {
      version: VERSION,
      necessary: true,
      advertising: !!advertising,
      analytics: false,
      updatedAt: new Date().toISOString()
    };
    try { localStorage.setItem(KEY, JSON.stringify(savedChoice)); } catch (e) {}
    banner.remove();
    style.remove();
    if (savedChoice.advertising) loadAds();
    window.dispatchEvent(new CustomEvent("cfs:consent-changed", { detail: savedChoice }));
    window.CFSConsent = { get: function () { return Object.assign({}, savedChoice); } };
  }

  banner.addEventListener("click", function (event) {
    var action = event.target && event.target.getAttribute("data-cfs-choice");
    if (action === "accept") choose(true);
    if (action === "reject") choose(false);
  });
})();