/* Conversor FS — mensagens de erro em português (pt-BR).
   Mantém os detalhes técnicos no console; traduz somente o que aparece na interface. */
(function () {
  'use strict';
  if (window.__CFS_PT_ERRORS__) return;
  window.__CFS_PT_ERRORS__ = true;

  const rules = [
    [/^Failed to fetch\.?$/i, 'Falha na conexão. Verifique sua internet e tente novamente.'],
    [/^Network request failed\.?$/i, 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'],
    [/^NetworkError when attempting to fetch resource\.?$/i, 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'],
    [/^Load failed\.?$/i, 'Não foi possível carregar as informações. Tente novamente.'],
    [/^User not found\.?$/i, 'Usuário não encontrado. Confira os dados e tente novamente.'],
    [/^Invalid login credentials\.?$/i, 'E-mail ou senha incorretos. Confira os dados e tente novamente.'],
    [/^Email not confirmed\.?$/i, 'Confirme seu e-mail antes de entrar.'],
    [/^Invalid email\.?$/i, 'O e-mail informado é inválido.'],
    [/^Password should be at least (\d+) characters\.?$/i, (_, n) => 'A senha deve ter pelo menos ' + n + ' caracteres.'],
    [/^Permission denied(?: for .*?)?\.?$/i, 'Você não tem permissão para realizar esta operação.'],
    [/^new row violates row-level security policy(?: for table "([^"]+)")?\.?$/i, 'Não foi possível salvar os dados por falta de permissão. Verifique o acesso da sua conta.'],
    [/^File not found\.?$/i, 'Arquivo não encontrado.'],
    [/^Object not found\.?$/i, 'O item solicitado não foi encontrado.'],
    [/^The resource was not found\.?$/i, 'O conteúdo solicitado não foi encontrado.'],
    [/^Request timeout\.?$/i, 'A solicitação demorou muito para responder. Tente novamente.'],
    [/^The operation was aborted\.?$/i, 'A operação foi interrompida. Tente novamente.'],
    [/^Unexpected error\.?$/i, 'Ocorreu um erro inesperado. Tente novamente.'],
    [/^Internal server error\.?$/i, 'O servidor encontrou um problema. Tente novamente em instantes.'],
    [/^Service unavailable\.?$/i, 'O serviço está temporariamente indisponível. Tente novamente em instantes.'],
    [/^Too many requests\.?$/i, 'Muitas tentativas em pouco tempo. Aguarde um instante e tente novamente.'],
    [/^JWT expired\.?$/i, 'Sua sessão expirou. Entre novamente na sua conta.'],
    [/^Invalid JWT\.?$/i, 'Sua sessão não é válida. Entre novamente na sua conta.'],
    [/^duplicate key value violates unique constraint.*$/i, 'Este registro já existe. Confira as informações e tente novamente.'],
    [/^Cannot read properties of undefined \(reading 'inspect'\)$/i, 'Não foi possível analisar este arquivo. Atualize a página e tente novamente.'],
    [/^Cannot read properties of (?:undefined|null).*$/i, 'Não foi possível concluir esta ação porque faltam dados necessários. Atualize a página e tente novamente.'],
    [/^Cannot read property .* of (?:undefined|null).*$/i, 'Não foi possível concluir esta ação porque faltam dados necessários. Atualize a página e tente novamente.'],
    [/^Invalid regular expression:.*$/i, 'Ocorreu uma falha ao interpretar uma regra interna. Atualize a página e tente novamente.'],
    [/^Unexpected token .*$/i, 'O sistema recebeu uma resposta em formato inesperado. Atualize a página e tente novamente.'],
    [/^JSON Parse error:.*$/i, 'Não foi possível interpretar a resposta do servidor. Tente novamente.'],
    [/^The string did not match the expected pattern\.?$/i, 'Um dos dados informados está em formato inválido. Confira e tente novamente.'],
    [/^Failed to execute '.*' on '.*':.*$/i, 'Não foi possível concluir esta ação. Confira os dados e tente novamente.']
  ];

  function translate(value) {
    if (typeof value !== 'string' || !value.trim()) return value;
    const original = value.trim();
    // Erros frequentemente chegam com prefixos como "TypeError:" ou junto de
    // uma explicação em português; nesses casos, traduzimos a mensagem inteira.
    if (/failed to fetch|network request failed|networkerror|\bload failed\b/i.test(original))
      return 'Falha na conexão. Verifique sua internet e tente novamente.';
    if (/invalid login credentials|invalid password/i.test(original))
      return 'E-mail ou senha incorretos. Confira os dados e tente novamente.';
    if (/email not confirmed/i.test(original))
      return 'Confirme seu e-mail antes de entrar.';
    if (/user not found/i.test(original))
      return 'Usuário não encontrado. Confira os dados e tente novamente.';
    if (/permission denied|row-level security|not authorized|unauthorized/i.test(original))
      return 'Você não tem permissão para realizar esta operação.';
    if (/cannot read propert(?:y|ies) of (?:undefined|null)/i.test(original))
      return 'Não foi possível concluir esta ação porque faltam dados necessários. Atualize a página e tente novamente.';
    if (/request timeout|timed out/i.test(original))
      return 'A solicitação demorou muito para responder. Tente novamente.';
    if (/internal server error|\bhttp\s*500\b/i.test(original))
      return 'O servidor encontrou um problema. Tente novamente em instantes.';
    if (/\bhttp\s*404\b|not found/i.test(original))
      return 'O conteúdo solicitado não foi encontrado.';
    for (const [pattern, replacement] of rules) {
      if (pattern.test(original)) return typeof replacement === 'function' ? replacement(...original.match(pattern)) : replacement;
    }
    return value;
  }

  function translateNode(node) {
    if (!node || node.nodeType !== Node.TEXT_NODE || !node.nodeValue) return;
    if (node.parentElement && node.parentElement.closest('script,style,textarea,code,pre')) return;
    const next = translate(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) { translateNode(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE && root !== document) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) translateNode(node);
    if (root.querySelectorAll) {
      root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(el => {
        ['title', 'placeholder', 'aria-label'].forEach(attr => {
          const value = el.getAttribute(attr);
          const next = translate(value);
          if (next !== value) el.setAttribute(attr, next);
        });
      });
    }
  }

  const nativeAlert = window.alert.bind(window);
  window.alert = message => nativeAlert(translate(String(message)));
  const nativeConfirm = window.confirm.bind(window);
  window.confirm = message => nativeConfirm(translate(String(message)));

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scan(document), { once: true });
  } else scan(document);

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') translateNode(record.target);
      else record.addedNodes.forEach(node => scan(node));
      if (record.type === 'attributes') {
        const el = record.target, attr = record.attributeName, value = el.getAttribute(attr), next = translate(value);
        if (next !== value) el.setAttribute(attr, next);
      }
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });

  window.ConversorFSErrors = Object.freeze({ translate });
})();