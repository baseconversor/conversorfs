(() => {
  'use strict';

  const WHATSAPP_NUMBER = '5518988234279';
  const topics = [
    ['Conversores', 'Preciso de ajuda com os conversores do Conversor FS.'],
    ['Editor de arquivos', 'Preciso de ajuda com o editor de arquivos.'],
    ['Editor 3D', 'Preciso de ajuda com o editor 3D.'],
    ['Planos e pagamentos', 'Preciso de ajuda com planos ou pagamentos.'],
    ['Conta e acesso', 'Preciso de ajuda com minha conta ou para acessar o Conversor FS.'],
    ['Problemas ou erros', 'Estou enfrentando um problema ou erro no Conversor FS.'],
    ['Outro assunto', 'Preciso de ajuda com outro assunto no Conversor FS.']
  ];

  function installHelpWidget() {
    if (document.getElementById('fs-help-widget')) return;

    const style = document.createElement('style');
    style.textContent = `
      #fs-help-widget{width:100%;box-sizing:border-box;padding:24px 16px;margin-top:28px;border-top:1px solid var(--fs-border,#303038);background:var(--fs-surface,#111114);color:var(--fs-text,#f5f5f5);font:inherit;text-align:center;position:relative;z-index:20}
      #fs-help-widget .fs-help-inner{max-width:1100px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:9px}
      #fs-help-widget .fs-help-title{font-weight:750;font-size:15px}
      #fs-help-widget .fs-help-subtitle{font-size:12px;color:var(--fs-muted,#999);margin:0}
      #fs-help-widget .fs-help-toggle{border:1px solid #e87924;background:rgba(232,121,36,.12);color:inherit;border-radius:999px;padding:10px 18px;font-weight:700;font-size:13px;cursor:pointer}
      #fs-help-widget .fs-help-toggle:hover{background:rgba(232,121,36,.2)}
      #fs-help-widget .fs-help-list{display:none;width:min(100%,360px);padding:7px;margin-top:5px;border:1px solid var(--fs-border,#303038);border-radius:14px;background:var(--fs-card,var(--fs-surface,#17171b));box-shadow:0 12px 32px rgba(0,0,0,.22);text-align:left}
      #fs-help-widget .fs-help-list.is-open{display:grid;gap:4px}
      #fs-help-widget .fs-help-option{display:block;width:100%;padding:11px 12px;border:0;border-radius:9px;background:transparent;color:inherit;text-align:left;font:inherit;font-size:13px;cursor:pointer}
      #fs-help-widget .fs-help-option:hover,#fs-help-widget .fs-help-option:focus-visible{background:rgba(232,121,36,.13);outline:none}
      #fs-help-widget .fs-help-note{font-size:11px;color:var(--fs-muted,#999);margin:2px 0 0}
    `;
    document.head.appendChild(style);

    const footer = document.createElement('footer');
    footer.id = 'fs-help-widget';
    footer.innerHTML = `
      <div class="fs-help-inner">
        <div class="fs-help-title">Precisa de ajuda?</div>
        <p class="fs-help-subtitle">Escolha um assunto e fale com nosso suporte pelo WhatsApp.</p>
        <button class="fs-help-toggle" type="button" aria-expanded="false" aria-controls="fs-help-list">Falar com o suporte</button>
        <div class="fs-help-list" id="fs-help-list" role="group" aria-label="Escolha o assunto da ajuda">
          ${topics.map(([label], index) => `<button class="fs-help-option" type="button" data-topic="${index}">${label}</button>`).join('')}
        </div>
        <p class="fs-help-note">O WhatsApp abrirá com uma mensagem pronta para você revisar e enviar.</p>
      </div>`;

    document.body.appendChild(footer);

    const toggle = footer.querySelector('.fs-help-toggle');
    const list = footer.querySelector('.fs-help-list');
    toggle.addEventListener('click', () => {
      const open = list.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });

    footer.querySelectorAll('[data-topic]').forEach(button => {
      button.addEventListener('click', () => {
        const topic = topics[Number(button.dataset.topic)];
        if (!topic) return;
        const message = 'Olá! ' + topic[1] + '\\n\\nPágina: ' + window.location.href;
        const url = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message);
        window.open(url, '_blank', 'noopener,noreferrer');
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installHelpWidget, { once: true });
  } else {
    installHelpWidget();
  }
})();