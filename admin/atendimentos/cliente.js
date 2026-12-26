(() => {
  'use strict';
  const db = window.atendimentoSupabase;
  const BUCKET = 'conversor-support';
  const TOPICS = [
    {id:'pagamento',label:'Pagamentos e Plano',icon:'💳',category:'pagamento',quick:false,placeholder:'Ex: Fiz o Pix e ainda não ativou...',prompt:'Descreva o que aconteceu com seu pagamento ou assinatura. Se desejar, toque no + para anexar o comprovante.'},
    {id:'bug',label:'Bug ou Erro no Site',icon:'🐞',category:'erro_conversor',quick:true,placeholder:'Descreva o bug, página e envie prints pelo +...',prompt:'Descreva o erro, informe em qual página ou ferramenta ocorreu e envie prints ou textos do erro. Quando terminar, toque em “Enviei tudo, encerrar envio”.'},
    {id:'conversao',label:'Conversão de Arquivos',icon:'🔄',category:'erro_conversor',quick:true,placeholder:'Informe o formato e tamanho do arquivo...',prompt:'Informe qual conversão tentou fazer, o tamanho aproximado do arquivo e a mensagem de erro. Você pode anexar prints e encerrar o envio quando terminar.'},
    {id:'reclamacao',label:'Reclamação / Sugestão',icon:'💬',category:'reclamacao',quick:true,placeholder:'Escreva sua reclamação ou sugestão...',prompt:'Escreva livremente o que aconteceu ou o que podemos melhorar no Conversor FS. Você pode anexar prints e encerrar o envio quando terminar.'},
    {id:'conta',label:'Minha Conta e Acesso',icon:'👤',category:'conta',quick:false,placeholder:'Descreva o problema com sua conta...',prompt:'Descreva a dificuldade com seu acesso, e-mail ou configurações da conta. Anexe prints se necessário.'},
    {id:'outro',label:'Outro Assunto',icon:'❔',category:'outro',quick:false,placeholder:'Escreva sua dúvida ou mensagem...',prompt:'Escreva sua dúvida ou mensagem com todos os detalhes. Você também pode anexar arquivos.'}
  ];
  let user = null, profile = null, ticket = null, channel = null, pendingFile = null;
  let state = {step:'choose_topic', topic:null, messages:[], sentCount:0};
  let finishingQuickReport = false;
  let toastTimer = null, toastText = '';
  let sendingClientMessage=false;
  const $ = id => document.getElementById(id);
  const time = value => new Date(value || Date.now()).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const esc = value => String(value || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const fmt = value => esc(value).replace(/\*(.*?)\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>');
  const translationCache=new Map();
  async function translateSupportText(text,target='pt'){
    const normalizedTarget=String(target||'pt').split('-')[0].toLowerCase();
    const key=normalizedTarget+'|'+text;if(translationCache.has(key))return translationCache.get(key);
    const url='https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl='+encodeURIComponent(normalizedTarget)+'&dt=t&q='+encodeURIComponent(text);
    const response=await fetch(url);
    if(!response.ok)throw new Error('Serviço de tradução indisponível ('+response.status+').');
    const data=await response.json();
    const translated=(data[0]||[]).map(part=>part[0]||'').join('');
    if(!translated||translated===text)throw new Error('Não foi possível traduzir esta mensagem.');
    translationCache.set(key,translated);return translated;
  }
  async function translateVisibleMessages(area,target,button){
    const bubbles=[...area.querySelectorAll('.support-translate-target')];
    if(!bubbles.length){toast('Não há mensagens para traduzir nesta conversa.');return;}
    button.disabled=true;const original=button.textContent;let done=0,failed=0;button.textContent='Traduzindo 0/'+bubbles.length+'...';
    for(const bubble of bubbles){
      const source=bubble.querySelector('.support-original-text')?.textContent?.trim()||'',panel=bubble.querySelector('.support-translated');
      if(!source||!panel)continue;
      try{panel.textContent=await translateSupportText(source,target);panel.classList.remove('hidden');done++;}
      catch(error){failed++;panel.textContent=error.message||'Falha na tradução.';panel.classList.remove('hidden');}
      button.textContent='Traduzindo '+(done+failed)+'/'+bubbles.length+'...';
    }
    button.textContent=original;button.disabled=false;
    toast(failed?'Tradução concluída: '+done+' traduzidas, '+failed+' falharam.':'Todas as mensagens foram traduzidas.',4000);
  }
  function collapseBurstDuplicates(messages){
    const result=[],seen=new Map();
    for(const message of messages){
      const attachment=message.attachment?.path||message.attachment?.name||'';
      const signature=[message.from,message.text||'',attachment].join('|');
      const timestamp=new Date(message.created_at||0).getTime();
      const previous=seen.get(signature);
      if(previous&&Math.abs(timestamp-previous)<10000)continue;
      seen.set(signature,timestamp);result.push(message);
    }
    return result;
  }
  function supportDisplayLanguage(){return (navigator.language||'pt-BR').split('-')[0].toLowerCase();}

  const size = bytes => bytes < 1024 ? bytes+' B' : bytes < 1048576 ? (bytes/1024).toFixed(1)+' KB' : (bytes/1048576).toFixed(1)+' MB';
  const safeName = name => String(name || 'arquivo').normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g,'_').slice(-100);
  async function copyToastText(value) {
    const text = String(value ?? '');
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement('textarea');
        field.value = text;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.left = '-9999px';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('O navegador bloqueou a cópia.');
      }
      return true;
    } catch (error) {
      console.warn('Não foi possível copiar o aviso:', error);
      return false;
    }
  }
  async function enableClientNotifications(){
    if(!('Notification' in window)||!('PushManager' in window)||!('serviceWorker' in navigator)){toast('Este navegador não oferece notificações push.');return;}
    try{
      let permission=Notification.permission;
      if(permission==='default')permission=await Notification.requestPermission();
      if(permission!=='granted'){const state=permission==='denied'?'BLOQUEADA':'NÃO CONCEDIDA';throw new Error('O navegador informou que a permissão de notificações está '+state+' para '+window.location.origin+'. Confira as permissões deste endereço exato no Chrome e abra o atendimento novamente. Estado retornado: '+permission+'.');}
      let reg=await navigator.serviceWorker.getRegistration('/');
      if(!reg)reg=await navigator.serviceWorker.register('/service-worker.js',{scope:'/'});
      await navigator.serviceWorker.ready;
      let sub=await reg.pushManager.getSubscription();
      const key='BCdM4c3f8LVd20X3eGheICKbbNUj_Os8tac12e4WDNvM-dYKtcjjUG3pRScKR5iqxUaG5sHGbbuvoKkNfAA6EJ0';
      const padded=key+'='.repeat((4-key.length%4)%4);
      if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(padded.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))});
      const data=sub.toJSON();
      const {error}=await db.from('conversor_push_subscriptions').upsert({user_id:user.id,endpoint:sub.endpoint,p256dh:data.keys?.p256dh,auth:data.keys?.auth,expiration_time:sub.expirationTime,updated_at:new Date().toISOString(),last_seen_at:new Date().toISOString()},{onConflict:'endpoint'});
      if(error)throw error;
      localStorage.setItem('fs_support_client_notifications','1');
      const btn=$('btnClientNotifications');if(btn)btn.textContent='Notificações ativadas';
      toast('Este dispositivo receberá avisos quando o suporte responder.');
    }catch(error){toast(error?.message||'Não foi possível ativar as notificações.');}
  }
  function notifyClientMessage(){
    if(localStorage.getItem('fs_support_client_notifications')!=='1'||!('Notification'in window)||Notification.permission!=='granted')return;
    if(!document.hidden&&document.hasFocus())return;
    const title='Nova mensagem do Conversor FS';
    const options={body:'A equipe respondeu ao seu atendimento. Toque para abrir a conversa.',tag:'support-reply-'+(ticket&&ticket.id||'chat'),data:{url:'/admin/atendimentos/Indexusuário.html'}};
    if(navigator.serviceWorker&&navigator.serviceWorker.ready){navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,options)).catch(()=>{});}
    else if(document.hidden)new Notification(title,options);
  }
  function toast(message, duration) {
    toastText = String(message ?? '');
    const banner = $('clientToastBanner');
    banner.textContent = toastText; banner.title = 'Toque para copiar a mensagem'; banner.style.pointerEvents = 'auto';
    banner.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => banner.classList.add('hidden'), 4000);
  }
  function localMessage(from,text,extra) {
    state.messages.push(Object.assign({id:'local-'+Date.now()+'-'+Math.random(),from:from,text:text,created_at:new Date().toISOString(),attachment:null},extra || {}));
    renderMessages();
  }
  function topicByCategory(category) { return TOPICS.find(t => t.category === category) || TOPICS.find(t => t.id === category) || TOPICS[5]; }
  async function getAttachmentUrl(attachment) {
    if (!attachment || !attachment.path) return null;
    const result = await db.storage.from(BUCKET).createSignedUrl(attachment.path, 3600);
    return result.data && result.data.signedUrl ? result.data.signedUrl : null;
  }
  async function renderMessages() {
    const list = $('clientMessagesList'), area = $('clientScrollArea');
    list.innerHTML = '';
    for (const msg of collapseBurstDuplicates(state.messages)) {
      const outgoing = msg.from === 'user';
      const wrap = document.createElement('div');
      wrap.className = 'flex flex-col ' + (outgoing ? 'items-end' : 'items-start') + ' msg-pop';
      let attachmentHtml = '';
      if (msg.attachment) {
        const url = await getAttachmentUrl(msg.attachment);
        if (msg.attachment.isImage && url) {
          attachmentHtml = '<a href="' + esc(url) + '" target="_blank" rel="noopener" class="mb-1.5 block rounded-xl overflow-hidden border border-white/10"><img src="' + esc(url) + '" alt="' + esc(msg.attachment.name) + '" class="max-h-48 w-full object-cover"></a>';
        } else {
          attachmentHtml = '<a href="' + esc(url || '#') + '" target="_blank" rel="noopener" class="mb-1.5 px-2.5 py-2 rounded-xl bg-black/25 flex items-center gap-2 text-xs"><span class="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold">ARQ</span><span class="truncate font-medium">' + esc(msg.attachment.name) + '</span></a>';
        }
      }
      let menuHtml = '';
      if (msg.isTopicMenu) {
        const locked = Boolean(msg.chosenId);
        menuHtml = '<div class="mt-2.5 pt-2 border-t border-white/10 space-y-1.5">' + TOPICS.map(t => {
          const chosen = msg.chosenId === t.id;
          return '<button type="button" data-topic-id="' + t.id + '" ' + (locked ? 'disabled' : '') + ' class="topic-choice-btn w-full text-left px-3 py-2 rounded-xl text-[13px] flex items-center justify-between transition-all ' + (chosen ? 'bg-iosBlue/25 border border-iosBlue text-white font-semibold' : locked ? 'bg-black/20 text-iosMuted opacity-55' : 'bg-iosBarAlt hover:bg-white/10 text-iosBlue font-medium') + '"><span>' + esc(t.label) + '</span><span class="text-xs">' + (chosen ? '✓' : '›') + '</span></button>';
        }).join('') + '</div>';
      }
      const bubble = document.createElement('div');
      bubble.className = 'max-w-[84%] px-3 py-2 text-[14.5px] leading-snug shadow-sm ' + (outgoing ? 'ios-bubble-out bg-iosOutgoing text-white' : 'ios-bubble-in bg-iosIncoming text-white') + (outgoing ? '' : ' support-translate-target');
      bubble.innerHTML = attachmentHtml + '<div class="support-original-text">' + fmt(msg.text || '') + '</div>' + (!outgoing ? '<div class="support-translated hidden mt-2 pt-2 border-t border-white/10 text-sm"></div>' : '') + menuHtml + '<div class="flex items-center justify-end gap-1 mt-1"><span class="text-[10px] ' + (outgoing ? 'text-emerald-200/80' : 'text-iosMuted') + '">' + time(msg.created_at) + '</span>' + (outgoing ? '<span title="' + (msg.read_at ? 'Lida pelo suporte' : 'Enviada') + '" class="text-[11px] ' + (msg.read_at ? 'text-[#53BDEB]' : 'text-emerald-100/60') + ' font-bold">' + (msg.read_at ? '✓✓' : '✓') + '</span>' : '') + '</div>';
      wrap.appendChild(bubble); list.appendChild(wrap);
    }
    list.querySelectorAll('.topic-choice-btn').forEach(btn => btn.addEventListener('click', () => handleSelectTopic(btn.getAttribute('data-topic-id'))));

    area.scrollTop = area.scrollHeight;
  }
  function updateFooter() {
    $('clientChooseTopicNotice').classList.toggle('hidden', state.step !== 'choose_topic');
    $('clientClosedNotice').classList.toggle('hidden', state.step !== 'closed');
    $('clientFinishReportBar').classList.toggle('hidden', !(state.step === 'collecting' && state.topic && state.topic.quick && state.sentCount > 0));
    $('clientInputRow').classList.toggle('hidden', state.step === 'choose_topic' || state.step === 'closed');
    if (state.topic) $('clientTextInput').placeholder = state.topic.placeholder;
  }
  function clearAttachment() {
    if (pendingFile && pendingFile.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    pendingFile = null; $('clientFilePicker').value = ''; $('clientAttachBar').classList.add('hidden');
  }
  function setTyping(active) {
    $('clientTypingIndicator').classList.toggle('hidden', !active);
    $('clientChatSubtitle').textContent = active ? 'digitando...' : 'Suporte Oficial';
    $('clientChatSubtitle').classList.toggle('text-iosBlue', active);
    if (active) $('clientScrollArea').scrollTop = $('clientScrollArea').scrollHeight;
  }
  async function markIncomingRead() {
    if (!ticket || !user) return;
    await db.from('conversor_support_messages').update({read_at:new Date().toISOString()}).eq('ticket_id',ticket.id).neq('sender_id',user.id).is('read_at',null);
  }
  function subscribeTicket() {
    if (channel) db.removeChannel(channel);
    if (!ticket) return;
    channel = db.channel('support-client-' + ticket.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'conversor_support_messages',filter:'ticket_id=eq.'+ticket.id},async payload => {
        const row = payload.new;
        if (row.sender_id === user.id) return;
        const exists = state.messages.some(m => m.id === row.id);
        if (!exists) { state.messages.push(mapMessage(row)); notifyClientMessage(); }
        state.step = ticket.status === 'closed' || ticket.status === 'resolved' ? 'closed' : 'human_wait';
        await renderMessages(); await markIncomingRead(); updateFooter();
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'conversor_support_tickets',filter:'id=eq.'+ticket.id},payload => {
        ticket = Object.assign({},ticket,payload.new);
        if (ticket.status === 'closed' || ticket.status === 'resolved') state.step = 'closed';
        updateFooter();
      })
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'conversor_support_messages',filter:'ticket_id=eq.'+ticket.id},payload => {
        const msg=state.messages.find(item=>item.id===payload.new.id);
        if(msg){msg.read_at=payload.new.read_at||null;renderMessages();}
      }).subscribe();
  }
  function mapMessage(row) {
    return {id:row.id,from:row.sender_id === user.id ? 'user' : 'owner',text:row.body,created_at:row.created_at,read_at:row.read_at || null,attachment:row.attachment || null};
  }
  async function loadTicketMessages() {
    const result = await db.from('conversor_support_messages').select('id,ticket_id,sender_id,body,created_at,attachment,read_at').eq('ticket_id',ticket.id).order('created_at',{ascending:true});
    if (result.error) throw result.error;
    state.messages = (result.data || []).map(mapMessage);
    await renderMessages(); await markIncomingRead(); subscribeTicket();
  }
  async function newChat() {
    if (channel) { await db.removeChannel(channel); channel = null; }
    ticket = null; state = {step:'choose_topic',topic:null,messages:[],sentCount:0}; clearAttachment();
    state.messages.push({id:'welcome-'+Date.now(),from:'bot',created_at:new Date().toISOString(),text:'Olá, *'+(profile && profile.display_name || profile && profile.username || (user.email || 'usuário').split('@')[0])+'*! Bem-vindo ao suporte oficial do *Conversor FS*.\n\nSobre qual assunto você precisa de ajuda hoje? Selecione uma opção abaixo:',isTopicMenu:true});
    $('clientChatSubtitle').textContent = 'Suporte Oficial'; updateFooter(); renderMessages();
  }
  async function handleSelectTopic(id) {
    if (state.step !== 'choose_topic') return;
    const topic = TOPICS.find(t => t.id === id); if (!topic) return;
    state.topic = topic; state.step = 'collecting';
    state.messages.forEach(m => { if (m.isTopicMenu) m.chosenId = id; });
    localMessage('user',topic.label);
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      localMessage('bot',topic.prompt);
      updateFooter();
      $('clientTextInput').focus();
    },350);
  }
  async function ensureTicket() {
    if (ticket && ticket.status !== 'closed' && ticket.status !== 'resolved') return ticket;
    const result = await db.from('conversor_support_tickets').insert({
      user_id:user.id,subject:state.topic.label,category:state.topic.category,
      customer_name:profile && (profile.display_name || profile.username) || (user.email || 'usuário').split('@')[0],
      customer_email:user.email || ''
    }).select('*').single();
    if (result.error) throw result.error;
    ticket = result.data; subscribeTicket();
    db.functions.invoke('support-notifications',{body:{event:'ticket_opened',ticket_id:ticket.id}})
      .then(({error})=>{if(error)console.warn('Não foi possível enviar aviso de novo atendimento:',error);});
    return ticket;
  }
  async function uploadAttachment(file, ticketId) {
    if (!file) return null;
    if (file.size > 20 * 1024 * 1024) throw new Error('O anexo ultrapassa o limite de 20 MB.');
    const path = user.id + '/' + ticketId + '/' + Date.now() + '-' + safeName(file.name);
    const upload = await db.storage.from(BUCKET).upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type || 'application/octet-stream'});
    if (upload.error) throw upload.error;
    return {path:path,name:file.name,size:file.size,mimeType:file.type || 'application/octet-stream',isImage:file.type.startsWith('image/')};
  }
  async function persistMessage(text,file) {
    const activeTicket = await ensureTicket();
    const attachment = await uploadAttachment(file,activeTicket.id);
    const body = text || (file ? 'Arquivo enviado: ' + file.name : '');
    const result = await db.from('conversor_support_messages').insert({ticket_id:activeTicket.id,sender_id:user.id,body:body,attachment:attachment}).select('*').single();
    if (result.error) throw result.error;
    db.functions.invoke('support-notifications',{body:{event:'customer_message',ticket_id:activeTicket.id}})
      .then(({data,error})=>{if(error||data?.error)console.warn('Não foi possível notificar a equipe sobre a mensagem:',error||data.error);});
    const mapped = mapMessage(result.data);
    if (!state.messages.some(m => m.id === mapped.id)) state.messages.push(mapped);
    await renderMessages();
    return activeTicket;
  }
  async function handleSend() {
    const input = $('clientTextInput'), text = input.value.trim(), file = pendingFile && pendingFile.file;
    if (sendingClientMessage || (!text && !file) || !state.topic || state.step === 'closed') return;
    sendingClientMessage=true;
    $('btnClientSendMsg').disabled = true;
    try {
      const activeTicket = await persistMessage(text,file);
      input.value = ''; input.style.height = 'auto'; clearAttachment(); state.sentCount++;
      if (state.topic.quick) {
        state.step = 'collecting'; updateFooter();
        toast('Mensagem enviada para o atendimento',3000);
      } else {
        state.step = 'human_wait'; updateFooter();
        localMessage('bot','Solicitação registrada ('+activeTicket.id.slice(0,8).toUpperCase()+'). Sua mensagem foi enviada à equipe do Conversor FS. Você receberá o retorno por aqui.');
        toast('Chamado enviado ao suporte',3500);
      }
    } catch (error) {
      console.error(error); toast('Não foi possível enviar: ' + (error.message || 'verifique sua conexão'),5000);
    } finally { sendingClientMessage=false; $('btnClientSendMsg').disabled = false; }
  }
  async function finishQuickReport() {
    if (finishingQuickReport || state.step !== 'collecting' || !ticket || !state.topic || !state.topic.quick) return;
    finishingQuickReport = true;
    const button = $('btnClientFinishReport');
    if (button) button.disabled = true;
    try {
      await persistMessage('Enviei as informações do reporte. O atendimento pode continuar aberto.',null);
      state.step = 'human_wait';
      localMessage('bot','Obrigado! Seu reporte foi enviado à equipe. Este atendimento continuará aberto até a equipe concluir a análise. Você pode enviar mais informações por aqui.');
      updateFooter();
    } catch (error) {
      console.error(error);
      toast('Não foi possível enviar: '+(error.message || 'tente novamente'),5000);
    } finally {
      finishingQuickReport = false;
      if (button) button.disabled = false;
    }
  }
  async function loadExistingTicket() {
    const result = await db.from('conversor_support_tickets').select('*').eq('user_id',user.id).order('last_message_at',{ascending:false}).limit(1);
    if (result.error) throw result.error;
    if (result.data && result.data.length) {
      ticket = result.data[0]; state.topic = topicByCategory(ticket.category);
      state.step = (ticket.status === 'closed' || ticket.status === 'resolved') ? 'closed' : 'human_wait';
      state.sentCount = 1;
      await loadTicketMessages(); updateFooter();
      $('clientChatSubtitle').textContent = state.step === 'closed' ? 'Histórico do atendimento' : 'Atendimento em andamento';
    } else await newChat();
  }
  async function init() {
    if (!db) { toast('Não foi possível carregar o atendimento.'); return; }
    const auth = await db.auth.getUser(); user = auth.data && auth.data.user;
    if (!user) {
      $('clientMessagesList').innerHTML = '<div class="text-center text-sm text-white/70 p-5">Entre na sua conta do Conversor FS para abrir um atendimento.<br><a class="text-iosBlue underline" href="/login">Entrar ou criar conta</a></div>';
      $('clientChooseTopicNotice').classList.add('hidden'); return;
    }
    const pr = await db.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();
    profile = pr.data || {};
    try {
      await loadExistingTicket();
      const params = new URLSearchParams(window.location.search);
      const source = params.get('origem');
      const requestedTopic = params.get('assunto');
      if (source === 'fs22' && state.step === 'choose_topic' && ['bug','outro'].includes(requestedTopic)) {
        await handleSelectTopic(requestedTopic);
      }
    } catch (error) {
      console.error(error);
      toast('Não foi possível recuperar o histórico. A conversa não foi reiniciada; tente atualizar novamente. '+(error.message || ''),6000);
    }
  }
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/service-worker.js').catch(error=>console.warn('Service worker de notificações indisponível:',error));
  document.addEventListener('DOMContentLoaded',() => {
    const notifyBtn=$('btnClientNotifications');if(notifyBtn){notifyBtn.addEventListener('click',enableClientNotifications);if(localStorage.getItem('fs_support_client_notifications')==='1'&&('Notification' in window)&&Notification.permission==='granted')notifyBtn.textContent='Notificações ativadas';}
    const translateAll=$('btnClientTranslateAll');
    if(translateAll)translateAll.addEventListener('click',()=>translateVisibleMessages($('clientMessagesList'),supportDisplayLanguage(),translateAll));

    const syncChatViewport=()=>{const vv=window.visualViewport;const h=vv?vv.height:window.innerHeight;document.documentElement.style.setProperty('--chat-vh',h+'px');document.body.style.height=h+'px';document.body.style.top=(vv?vv.offsetTop:0)+'px';};
    syncChatViewport();if(window.visualViewport){window.visualViewport.addEventListener('resize',syncChatViewport);window.visualViewport.addEventListener('scroll',syncChatViewport);}window.addEventListener('resize',syncChatViewport);
    $('clientTextInput').addEventListener('focus',()=>{syncChatViewport();setTimeout(()=>{const area=$('clientScrollArea');if(area)area.scrollTop=area.scrollHeight;window.scrollTo(0,0);},180);});
    $('btnClientRestart').addEventListener('click',() => {
      const referrer = document.referrer;
      if (referrer) {
        try { if (new URL(referrer).origin === window.location.origin && referrer !== window.location.href) { window.history.back(); return; } } catch (_) {}
      }
      if (window.history.length > 1) { window.history.back(); return; }
      window.location.assign('/app');
    });
    $('btnClientNewAfterClose').addEventListener('click',newChat);
    $('btnClientFinishReport').addEventListener('click',finishQuickReport);
    $('btnClientSendMsg').addEventListener('click',handleSend);
    $('clientTextInput').addEventListener('input',e => { e.target.style.height='auto'; e.target.style.height=Math.min(e.target.scrollHeight,96)+'px'; });
    $('clientTextInput').addEventListener('keydown',e => { if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();handleSend();} });
    $('btnClientAttach').addEventListener('click',()=>$('clientFilePicker').click());
    $('btnClientClearAttach').addEventListener('click',clearAttachment);
    $('clientFilePicker').addEventListener('change',e => {
      const file=e.target.files && e.target.files[0]; if(!file)return;
      pendingFile={file:file,previewUrl:file.type.startsWith('image/')?URL.createObjectURL(file):null};
      $('clientAttachName').textContent=file.name; $('clientAttachSize').textContent=size(file.size);
      $('clientAttachThumb').innerHTML=pendingFile.previewUrl?'<img src="'+esc(pendingFile.previewUrl)+'" class="w-full h-full object-cover" alt="Prévia">':'<span class="text-[10px] font-bold text-iosBlue">ARQ</span>';
      $('clientAttachBar').classList.remove('hidden');
    });
    $('clientToastBanner').addEventListener('click', async () => {
      if (!toastText) return;
      if (await copyToastText(toastText)) {
        const banner = $('clientToastBanner'); banner.textContent = 'Texto copiado!';
        setTimeout(() => { if (!banner.classList.contains('hidden')) banner.textContent = toastText; }, 900);
      }
    });
    init();
  });
})();