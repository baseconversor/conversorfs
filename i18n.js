/* Conversor FS — idioma global (pt-BR / en-US).
 * Tradução por catálogo explícito; não altera nomes de mods, arquivos ou identificadores técnicos.
 */
(() => {
  'use strict';
  if (window.__fsI18nLoaded) return;
  window.__fsI18nLoaded = true;

  const SUPABASE_URL = 'https://piskplionlvgrthmpzai.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K';
  const STORAGE_KEY = 'conversorfs-language';
  const DICT = {
    'Voltar':'Back','Início':'Home','Página inicial':'Home','Menu':'Menu','Configurações':'Settings',
    'Perfil':'Profile','Minha conta':'My account','Conta':'Account','Sair':'Sign out','Entrar':'Log in',
    'Cadastrar':'Sign up','Usuário':'Username','E-mail':'Email','Senha':'Password',
    'Confirmar e-mail':'Confirm email','Confirmar senha':'Confirm password','Esqueci minha conta ou senha':'I forgot my account or password',
    'Continuar com Google':'Continue with Google','Lembrar de mim':'Remember me','ou':'or',
    'Salvar':'Save','Cancelar':'Cancel','Confirmar':'Confirm','Excluir':'Delete','Editar':'Edit',
    'Enviar':'Upload','Baixar':'Download','Carregar arquivo':'Upload file','Selecionar arquivo':'Choose file',
    'Escolher arquivo':'Choose file','Arraste e solte os arquivos aqui':'Drag and drop files here',
    'Nenhum arquivo selecionado':'No file selected','Processando...':'Processing...',
    'Carregando...':'Loading...','Aguarde...':'Please wait...','Concluído':'Completed',
    'Sucesso':'Success','Erro':'Error','Aviso':'Notice','Informações':'Information',
    'Ajuda':'Help','Atendimento':'Support','Suporte':'Support','Notificações':'Notifications',
    'Planos':'Plans','Meu plano':'My plan','Moedas':'Coins','Comprar moedas':'Buy coins',
    'Conversor FS':'FS Converter','Conversor ZIP':'ZIP Converter','Conversor APK':'APK Converter',
    'Conversor de texturas':'Texture Converter','Garagem 3D':'3D Garage','Gerenciador de arquivos':'File Manager',
    'ModHub':'ModHub','Publicar mod':'Publish mod','Catálogo':'Catalog','Tutoriais':'Tutorials',
    'Sobre':'About','Privacidade':'Privacy','Termos de uso':'Terms of Use','Política de cookies':'Cookie Policy',
    'Segurança':'Security','Aparência':'Appearance','Tema':'Theme','Idioma':'Language',
    'Português (Brasil)':'Portuguese (Brazil)','Inglês (Estados Unidos)':'English (United States)',
    'Selecione o idioma':'Select language','Idioma do site':'Website language',
    'Alterar idioma':'Change language','Idioma salvo':'Language saved',
    'Não foi possível salvar o idioma.':'Could not save the language.',
    'Atualizar':'Update','Atualização disponível':'Update available',
    'Pesquisar':'Search','Buscar':'Search','Filtrar':'Filter','Limpar':'Clear',
    'Nome':'Name','Descrição':'Description','Data':'Date','Status':'Status','Ações':'Actions',
    'Ativo':'Active','Inativo':'Inactive','Pendente':'Pending','Aprovado':'Approved',
    'Rejeitado':'Rejected','Expirado':'Expired','Grátis':'Free','Premium':'Premium',
    'Escolha uma opção':'Choose an option','Nenhum resultado encontrado.':'No results found.',
    'Tente novamente.':'Please try again.','Ver detalhes':'View details',
    'Abrir':'Open','Fechar':'Close','Próximo':'Next','Anterior':'Previous',
    'Conectar':'Connect','Desconectar':'Disconnect','Copiar':'Copy','Copiado!':'Copied!',
    'Selecione os arquivos para começar.':'Select files to get started.',
    'Ocorreu um erro.':'An error occurred.','Operação concluída com sucesso!':'Operation completed successfully!'
  };

  const normalize = value => String(value || '').replace(/\\s+/g, ' ').trim();
  function translateText(value) {
    const original = normalize(value);
    if (!original) return value;
    if (Object.prototype.hasOwnProperty.call(DICT, original)) return DICT[original];
    return value;
  }
  function apply(root = document) {
    if (document.documentElement.lang !== 'en-US') {
      document.documentElement.lang = 'pt-BR';
      return;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !normalize(node.nodeValue)) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || /^(SCRIPT|STYLE|CODE|PRE|TEXTAREA|INPUT|OPTION)$/i.test(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-no-translate],script,style,code,pre,textarea,[contenteditable="true"]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const translated = translateText(node.nodeValue);
      if (translated !== node.nodeValue) {
        if (!node.__fsOriginalText) node.__fsOriginalText = node.nodeValue;
        node.nodeValue = translated;
      }
    }
    root.querySelectorAll?.('[placeholder],[title],[aria-label]').forEach(el => {
      for (const attr of ['placeholder','title','aria-label']) {
        const value = el.getAttribute(attr);
        if (value && DICT[normalize(value)]) {
          if (!el.hasAttribute('data-fs-original-' + attr)) el.setAttribute('data-fs-original-' + attr, value);
          el.setAttribute(attr, DICT[normalize(value)]);
        }
      }
    });
    document.title = translateText(document.title);
  }
  function setLanguage(code, persist = true) {
    const language = code === 'en-US' || code === 'en' ? 'en-US' : 'pt-BR';
    localStorage.setItem(STORAGE_KEY, language);
    document.documentElement.lang = language;
    if (language === 'en-US') apply();
    else location.reload();
    window.fsLanguage = language;
    window.dispatchEvent(new CustomEvent('fs:language-changed', { detail: { language } }));
    if (persist) savePreference(language).catch(error => console.warn('Idioma não sincronizado:', error));
  }
  async function savePreference(language) {
    const client = window.conversorFsSupabase || window.supabaseClient || window._supabase;
    const user = window.conversorFsUser;
    if (client && user) {
      const { error } = await client.from('user_locale_preferences').upsert({
        user_id: user.id, language_code: language,
        language_name: language === 'en-US' ? 'English (United States)' : 'Português (Brasil)',
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });
      if (error) throw error;
      return;
    }
    const raw = sessionStorage.getItem('fs20-conversor-auth') || localStorage.getItem('fs20-conversor-auth');
    let session;
    try { session = JSON.parse(raw || 'null'); } catch (_) {}
    if (!session?.access_token || !session?.user?.id) return;
    const response = await fetch(SUPABASE_URL + '/rest/v1/user_locale_preferences?user_id=eq.' + encodeURIComponent(session.user.id), {
      method: 'PATCH',
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ language_code: language, language_name: language === 'en-US' ? 'English (United States)' : 'Português (Brasil)', updated_at: new Date().toISOString() })
    });
    if (!response.ok) throw new Error('Falha ao atualizar preferência');
  }
  async function loadPreference() {
    let language = localStorage.getItem(STORAGE_KEY);
    const client = window.conversorFsSupabase || window.supabaseClient || window._supabase;
    if (client && window.conversorFsUser) {
      const { data, error } = await client.from('user_locale_preferences').select('language_code').eq('user_id', window.conversorFsUser.id).maybeSingle();
      if (!error && data?.language_code) language = data.language_code;
    }
    language = language === 'en' || language === 'en-US' ? 'en-US' : 'pt-BR';
    localStorage.setItem(STORAGE_KEY, language);
    window.fsLanguage = language;
    document.documentElement.lang = language;
    if (language === 'en-US') apply();
  }
  function addSettingsControl() {
    if (!/configura(c|ç)(o|õ)es?\\.html$/i.test(location.pathname) && !/configura(c|ç)(o|õ)es?$/i.test(location.pathname)) return;
    const mount = () => {
      if (document.getElementById('fs-language-setting')) return;
      const host = document.querySelector('#settingsCard') || document.querySelector('main') || document.body;
      const section = document.createElement('section');
      section.id = 'fs-language-setting';
      section.style.cssText = 'max-width:760px;margin:18px auto;padding:18px;border:1px solid #e5e7eb;border-radius:16px;background:#fff;color:#111827';
      section.innerHTML = '<h2 style="font-size:1.05rem;font-weight:700;margin-bottom:6px">Idioma / Language</h2><p style="font-size:.88rem;margin-bottom:12px;color:#52525b">Escolha o idioma de todo o site. / Choose the language for the entire website.</p><select id="fs-language-select" aria-label="Idioma do site" style="width:100%;padding:12px;border:1px solid #d4d4d8;border-radius:10px;background:#fff;color:#111827"><option value="pt-BR">🇧🇷 Português (Brasil)</option><option value="en-US">🇺🇸 English (United States)</option></select><p id="fs-language-feedback" role="status" style="font-size:.8rem;margin-top:8px"></p>';
      host.appendChild(section);
      const select = section.querySelector('select');
      select.value = window.fsLanguage || 'pt-BR';
      select.addEventListener('change', async () => {
        select.disabled = true;
        try {
          await savePreference(select.value);
          localStorage.setItem(STORAGE_KEY, select.value);
          location.reload();
        } catch (error) {
          section.querySelector('#fs-language-feedback').textContent = 'Não foi possível salvar o idioma. Tente novamente.';
          select.disabled = false;
        }
      });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  }
  window.fsSetLanguage = setLanguage;
  window.fsApplyTranslations = apply;
  loadPreference().then(addSettingsControl).catch(error => console.warn('Falha ao carregar idioma:', error));
  const observer = new MutationObserver(records => {
    if (window.fsLanguage !== 'en-US') return;
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          const translated = translateText(node.nodeValue);
          if (translated !== node.nodeValue) node.nodeValue = translated;
        } else if (node.nodeType === Node.ELEMENT_NODE) apply(node);
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
