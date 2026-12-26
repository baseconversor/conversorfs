(() => {
  'use strict';
  const db = window.atendimentoSupabase, BUCKET = 'conversor-support';
  let adminUser = null, channel = null, refreshPending = false;
  const $ = id => document.getElementById(id);
  const state = {subView:'inbox',previousListView:'inbox',selectedChatId:null,conversations:[]};
  let toastTimer = null, toastText = '';
  const sendingOwnerMessages=new Set();
  const time = value => new Date(value || Date.now()).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  const dateTime = value => new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const esc = value => String(value || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const fmt = value => esc(value).replace(/\*(.*?)\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>');
const translationCache=new Map();
  async function translateSupportText(text,target='pt'){
    const key=target+'|'+text;if(translationCache.has(key))return translationCache.get(key);
    const url='https://api.mymemory.translated.net/get?q='+encodeURIComponent(text)+'&langpair=autodetect|'+encodeURIComponent(target);
    const response=await fetch(url,{headers:{Accept:'application/json'}});
    if(!response.ok)throw new Error('Serviço de tradução indisponível ('+response.status+').');
    const data=await response.json();
    if(Number(data.responseStatus)!==200||!data.responseData?.translatedText)throw new Error(data.responseDetails||'Não foi possível traduzir esta mensagem.');
    const translated=data.responseData.translatedText;
    if(translated===text)throw new Error('Não foi possível identificar o idioma desta mensagem.');
    translationCache.set(key,translated);return translated;
  }
  async function translateVisibleMessages(area,target,button){
    const bubbles=[...area.querySelectorAll('.support-translate-target')];
    if(!bubbles.length){toast('Não há mensagens para traduzir nesta conversa.');return;}
    button.disabled=true;const original=button.textContent;let done=0,failed=0;
    button.textContent='Traduzindo 0/'+bubbles.length+'...';
    for(const bubble of bubbles){
      const source=bubble.querySelector('.support-original-text')?.textContent?.trim()||'';
      const panel=bubble.querySelector('.support-translated');
      if(!source||!panel)continue;
      try{panel.textContent=await translateSupportText(source,target);panel.classList.remove('hidden');done++;}
      catch(error){failed++;panel.textContent=error.message||'Falha na tradução.';panel.classList.remove('hidden');}
      button.textContent='Traduzindo '+(done+failed)+'/'+bubbles.length+'...';
    }
    button.textContent=original;button.disabled=false;
    toast(failed?'Tradução concluída: '+done+' traduzidas, '+failed+' falharam.':'Todas as mensagens foram traduzidas.',4000);
  }
  function collapseBurstDuplicates(messages){
    const result=[];
    for(const message of messages){
      const previous=result[result.length-1];
      const sameAttachment=(previous?.attachment?.path||previous?.attachment?.name||'')===(message.attachment?.path||message.attachment?.name||'');
      const same=previous&&previous.from===message.from&&previous.text===message.text&&sameAttachment&&Math.abs(new Date(message.created_at||0)-new Date(previous.created_at||0))<8000;
      if(!same)result.push(message);
    }
    return result;
  }

  const TOPIC = {
    pagamento:{id:'pagamento',icon:'💳',label:'Pagamentos e Plano'},
    erro_conversor:{id:'bug',icon:'🐞',label:'Bug ou Erro no Site'},
    reclamacao:{id:'reclamacao',icon:'💬',label:'Reclamação / Sugestão'},
    conta:{id:'conta',icon:'👤',label:'Minha Conta e Acesso'},
    outro:{id:'outro',icon:'❔',label:'Outro Assunto'},
    suporte:{id:'outro',icon:'❔',label:'Suporte'}
  };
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
  function toast(message,duration) {
    toastText=String(message ?? '');
    const banner=$('adminToastBanner'); banner.textContent=toastText; banner.title='Toque para copiar a mensagem'; banner.style.pointerEvents='auto'; banner.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>banner.classList.add('hidden'),4000);
  }
  function topicFor(category){return TOPIC[category]||TOPIC.suporte;}
  function initials(name,email){const s=(name||email||'U').trim().split(/[\s@._-]+/).filter(Boolean);return ((s[0]||'U')[0]||'U').toUpperCase();}
  function avatarInitial(customer){return String(customer&&customer.initials||customer&&customer.fullName||customer&&customer.username||'U').trim().charAt(0).toUpperCase()||'U';}
  async function enableAdminNotifications(){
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
      const {error}=await db.from('conversor_push_subscriptions').upsert({user_id:adminUser.id,endpoint:sub.endpoint,p256dh:data.keys?.p256dh,auth:data.keys?.auth,expiration_time:sub.expirationTime,updated_at:new Date().toISOString(),last_seen_at:new Date().toISOString()},{onConflict:'endpoint'});
      if(error)throw error;
      localStorage.setItem('fs_support_admin_notifications','1');
      const btn=$('btnAdminNotifications');if(btn)btn.textContent='Notificações ativadas';
      toast('Este dispositivo receberá avisos de novos atendimentos e mensagens.');
    }catch(error){toast(error?.message||'Não foi possível ativar as notificações.');}
  }
  function notifyAdmin(title,body,ticketId){if(localStorage.getItem('fs_support_admin_notifications')!=='1'||!('Notification'in window)||Notification.permission!=='granted')return;if(!document.hidden&&state.subView==='chat'&&state.selectedChatId===ticketId)return;const options={body,tag:'support-'+ticketId,data:{url:'/gestao/atendimento/indexadm.html?atendimento='+encodeURIComponent(ticketId)}};if(navigator.serviceWorker&&navigator.serviceWorker.ready){navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,options)).catch(()=>{});}else if(document.hidden)new Notification(title,options);}
  function avatarColor(id){const colors=['from-sky-500 to-indigo-600','from-fuchsia-500 to-purple-600','from-emerald-500 to-teal-600','from-orange-500 to-red-600','from-cyan-500 to-blue-600'];let n=0;for(let i=0;i<(id||'').length;i++)n=(n+id.charCodeAt(i))%colors.length;return colors[n];}
  async function attachmentUrl(att){if(!att||!att.path)return null;const r=await db.storage.from(BUCKET).createSignedUrl(att.path,3600);return r.data&&r.data.signedUrl?r.data.signedUrl:null;}
  function syncArchive(c){c.archived=(c.status==='closed'||c.status==='resolved')&&!c.unreadByAdmin;}
  function mapMessage(row){return {id:row.id,from:row.sender_id===adminUser.id?'owner':'customer',sender_id:row.sender_id,read_at:row.read_at,text:row.body,created_at:row.created_at,time:time(row.created_at),attachment:row.attachment||null};}
  async function loadInbox(){
    const tr=await db.from('conversor_support_tickets').select('*').order('last_message_at',{ascending:false});
    if(tr.error)throw tr.error;
    const tickets=tr.data||[];
    if(!tickets.length){state.conversations=[];renderInboxList();return;}
    const ids=tickets.map(t=>t.id), userIds=[...new Set(tickets.map(t=>t.user_id))];
    const [mr,pr]=await Promise.all([
      db.from('conversor_support_messages').select('id,ticket_id,sender_id,body,created_at,attachment,read_at').in('ticket_id',ids).order('created_at',{ascending:true}),
      db.from('profiles').select('id,username,display_name,created_at').in('id',userIds)
    ]);
    if(mr.error)throw mr.error;if(pr.error)throw pr.error;
    const profiles=new Map((pr.data||[]).map(p=>[p.id,p]));
    const messagesByTicket=new Map();
    (mr.data||[]).forEach(m=>{if(!messagesByTicket.has(m.ticket_id))messagesByTicket.set(m.ticket_id,[]);messagesByTicket.get(m.ticket_id).push(mapMessage(m));});
    state.conversations=tickets.map(t=>{
      const p=profiles.get(t.user_id)||{}, msgs=messagesByTicket.get(t.id)||[];
      const name=t.customer_name||p.display_name||p.username||'Usuário';
      const email=t.customer_email||'';
      const topic=topicFor(t.category);
      const conv={id:t.id,userId:t.user_id,startedAt:dateTime(t.created_at),protocol:'#'+t.id.slice(0,8).toUpperCase(),status:t.status,unreadByAdmin:msgs.some(m=>m.from==='customer'&&!m.read_at),archived:false,topic:topic,customer:{initials:initials(name,email),avatarBg:avatarColor(t.user_id),username:p.username?'@'+p.username:(email?email.split('@')[0]:'Usuário'),fullName:name,email:email,accountId:t.user_id,plan:'Consulte os planos da conta',paymentInfo:'—',memberSince:p.created_at?new Date(p.created_at).toLocaleDateString('pt-BR'):'—',isBanned:false},messages:msgs};
      syncArchive(conv);return conv;
    });
    renderInboxList();
    if(state.selectedChatId&&state.subView==='chat')renderChatScreen();
  }
  function queueRefresh(){
    if(refreshPending)return;refreshPending=true;
    setTimeout(async()=>{refreshPending=false;try{await loadInbox();}catch(e){console.error(e);toast('Falha ao atualizar atendimentos: '+(e.message||''));}},180);
  }
  function subscribeRealtime(){
    if(channel)db.removeChannel(channel);
    channel=db.channel('conversor-support-admin')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'conversor_support_tickets'},payload=>{notifyAdmin('Novo atendimento aberto','Um cliente iniciou um atendimento. Toque para visualizar.',payload.new.id);queueRefresh();})
      .on('postgres_changes',{event:'*',schema:'public',table:'conversor_support_tickets'},queueRefresh)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'conversor_support_messages'},payload=>{if(payload.new.sender_id!==adminUser.id)notifyAdmin('Nova mensagem no atendimento','Você recebeu uma mensagem de um cliente.',payload.new.ticket_id);queueRefresh();})
      .on('postgres_changes',{event:'*',schema:'public',table:'conversor_support_messages'},queueRefresh)
      .subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')toast('Conexão em tempo real instável. Tentando reconectar...');});
  }
  async function markRead(conv){
    if(!conv)return;
    const r=await db.from('conversor_support_messages').update({read_at:new Date().toISOString()}).eq('ticket_id',conv.id).eq('sender_id',conv.userId).is('read_at',null);
    if(r.error)console.error('Não foi possível marcar mensagens como lidas:',r.error);
    conv.messages.forEach(m=>{if(m.from==='customer')m.read_at=new Date().toISOString();});
    conv.unreadByAdmin=false;syncArchive(conv);
  }
  function setSubView(view){
    state.subView=view;
    $('adminSubInbox').classList.toggle('hidden',view!=='inbox'&&view!=='archived');
    $('adminSubChat').classList.toggle('hidden',view!=='chat');
    $('adminSubProfile').classList.toggle('hidden',view!=='profile');
    if(view==='inbox'||view==='archived'){state.previousListView=view;renderInboxList();}
    if(view==='chat'){const conv=state.conversations.find(c=>c.id===state.selectedChatId);if(conv){markRead(conv).then(()=>renderInboxList());renderChatScreen();}}
    if(view==='profile')renderCustomerProfile();
  }
  function renderInboxList(){
    const archivedView=state.subView==='archived';
    $('adminInboxTitle').textContent=archivedView?'Arquivadas':'Atendimentos';
    $('btnBackFromArchived').classList.toggle('hidden',!archivedView);
    const archived=state.conversations.filter(c=>c.archived), active=state.conversations.filter(c=>!c.archived);
    $('btnOpenArchivedBox').classList.toggle('hidden',archivedView||archived.length===0);
    $('archivedCountBadge').textContent=archived.length;
    const rows=archivedView?archived:active, container=$('adminConversationsList');
    if(!rows.length){container.innerHTML='<div class="py-16 px-6 text-center text-iosMuted text-sm">'+(archivedView?'Nenhuma conversa arquivada.':'Nenhum atendimento pendente no momento.')+'</div>';return;}
    container.innerHTML=rows.map(c=>{
      const last=c.messages[c.messages.length-1], closed=c.status==='closed'||c.status==='resolved';
      return '<button type="button" data-conv-id="'+esc(c.id)+'" class="admin-conv-row w-full text-left px-4 py-3 hover:bg-white/5 transition-colors flex items-center gap-3"><div class="w-12 h-12 rounded-full bg-gradient-to-br '+c.customer.avatarBg+' flex items-center justify-center text-sm font-bold text-white shrink-0">'+esc(avatarInitial(c.customer))+'</div><div class="flex-1 min-w-0"><div class="flex items-center justify-between gap-2"><div class="flex items-center gap-1.5 min-w-0"><span class="text-[15px] font-semibold text-white truncate">'+esc(c.customer.username)+'</span>'+(closed?'<span class="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] text-iosMuted font-semibold shrink-0">Encerrado</span>':'<span class="px-1.5 py-0.5 rounded bg-iosGreen/20 text-[9.5px] text-iosGreen font-semibold shrink-0">'+(c.status==='in_progress'?'Em andamento':'Aberto')+'</span>')+'</div><span class="text-xs '+(c.unreadByAdmin?'text-iosGreen font-semibold':'text-iosMuted')+' shrink-0">'+(last?last.time:'')+'</span></div><div class="flex items-center justify-between gap-2 mt-0.5"><p class="text-[13px] text-iosMuted truncate"><span class="text-white/80 font-medium">'+c.topic.icon+' '+esc(c.topic.label)+':</span> '+esc(last?last.text:'')+'</p>'+(c.unreadByAdmin?'<span class="w-2.5 h-2.5 rounded-full bg-iosGreen shrink-0"></span>':'')+'</div></div></button>';
    }).join('');
    container.querySelectorAll('.admin-conv-row').forEach(btn=>btn.addEventListener('click',()=>{state.selectedChatId=btn.getAttribute('data-conv-id');setSubView('chat');}));
  }
  async function renderChatScreen(){
    const c=state.conversations.find(x=>x.id===state.selectedChatId);
    if(!c){setSubView('inbox');return;}
    $('adminChatAvatar').className='w-9 h-9 rounded-full bg-gradient-to-br '+c.customer.avatarBg+' flex items-center justify-center text-xs font-bold text-white shrink-0';
    $('adminChatAvatar').textContent=c.customer.initials;
    $('adminChatCustomerName').textContent=c.customer.username;
    $('adminChatSubtitle').textContent=c.topic.icon+' '+c.topic.label+(c.status==='closed'||c.status==='resolved'?' • Atendimento encerrado':' • toque no nome p/ ver perfil');
    syncQuickActionButtons(c);
    const area=$('adminChatScrollArea');area.innerHTML='<div class="flex justify-center"><span class="px-2.5 py-0.5 rounded-full bg-[#1C1C1E]/90 text-[11px] font-medium text-iosMuted">'+esc(c.startedAt)+' • '+c.topic.icon+' '+esc(c.topic.label)+'</span></div>';
    for(const m of collapseBurstDuplicates(c.messages)){
      const owner=m.from==='owner',row=document.createElement('div');row.className='flex flex-col '+(owner?'items-end':'items-start')+' msg-pop';
      let att='';
      if(m.attachment){const url=await attachmentUrl(m.attachment);if(m.attachment.isImage&&url)att='<a href="'+esc(url)+'" target="_blank" rel="noopener" class="mb-1.5 rounded-xl overflow-hidden border border-white/10 block"><img src="'+esc(url)+'" class="max-h-44 w-full object-cover" alt="'+esc(m.attachment.name)+'"></a>';else att='<a href="'+esc(url||'#')+'" target="_blank" rel="noopener" class="mb-1.5 px-2.5 py-2 rounded-xl bg-black/25 flex items-center gap-2 text-xs"><span>📎</span><span class="truncate font-medium">'+esc(m.attachment.name)+'</span></a>';}
      const bubble=document.createElement('div');bubble.className='max-w-[84%] px-3 py-2 text-[14.5px] leading-snug shadow-sm '+(owner?'ios-bubble-out bg-iosOutgoing text-white':'ios-bubble-in bg-iosIncoming text-white')+(owner?'':' support-translate-target');
      bubble.innerHTML=att+'<div class="support-original-text">'+fmt(m.text||'')+'</div>'+(owner?'':'<div class="support-translated hidden mt-2 pt-2 border-t border-white/10 text-sm"></div>')+'<div class="flex items-center justify-end gap-1 mt-1"><span class="text-[10px] '+(owner?'text-emerald-200/80':'text-iosMuted')+'">'+esc(m.time)+'</span>'+(owner?'<span title="'+(m.read_at?'Lida pelo cliente':'Enviada')+'" class="text-[11px] '+(m.read_at?'text-[#53BDEB]':'text-emerald-100/60')+' font-bold">'+(m.read_at?'✓✓':'✓')+'</span>':'')+'</div>';
      row.appendChild(bubble);area.appendChild(row);
    }
    area.scrollTop=area.scrollHeight;
  }
  function syncQuickActionButtons(c){
    const pro=$('lblQuickProTitle'),ban=$('lblQuickBanTitle'),banIcon=$('icoQuickBan'),close=$('lblQuickCloseTitle'),closeIcon=$('icoQuickClose');
    if(pro)pro.textContent='Verificando plano...';
    if(ban){ban.textContent='Verificando conta...';ban.className='text-xs font-semibold text-iosMuted truncate';}
    if(close){close.textContent=(c.status==='closed'||c.status==='resolved')?'Reabrir':'Encerrar';}
    if(closeIcon)closeIcon.textContent=(c.status==='closed'||c.status==='resolved')?'🔄':'✅';
    db.functions.invoke('atendimento-admin',{body:{action:'get_account_status',user_id:c.userId}}).then(result=>{
      if(result.error||!result.data||!result.data.success){if(pro)pro.textContent='Plano Universal';if(ban)ban.textContent='Ação de conta';return;}
      c.customer.isBanned=!!result.data.is_banned;
      const labels={free:'Gratuito',zip:'ZIP',apk:'APK',universal:'Universal'};c.customer.plan=(result.data.plan_ids||[]).map(id=>labels[id]||id).join(' + ')||'Gratuito';
      if(state.selectedChatId!==c.id)return;
      if(pro)pro.textContent=result.data.is_universal_active?'Remover Plano Universal':'Ativar Plano Universal';
      if(ban){ban.textContent=c.customer.isBanned?'Desbanir Conta':'Banir Conta';ban.className='text-xs font-semibold '+(c.customer.isBanned?'text-iosGreen':'text-red-400')+' truncate';}
      if(banIcon){banIcon.textContent=c.customer.isBanned?'🔓':'🚫';banIcon.className='w-8 h-8 rounded-xl '+(c.customer.isBanned?'bg-iosGreen/15 text-iosGreen':'bg-red-500/15 text-red-400')+' flex items-center justify-center text-sm shrink-0';}
    }).catch(error=>console.error('Falha ao consultar situação da conta:',error));
  }
  function togglePlusSheet(force){
    const sheet=$('adminPlusActionSheet'),btn=$('btnAdminPlusMenu');if(!sheet||!btn)return;
    const open=typeof force==='boolean'?force:sheet.classList.contains('hidden');
    sheet.classList.toggle('hidden',!open);btn.style.transform=open?'rotate(45deg)':'rotate(0deg)';
  }
  async function sendOwnerMessage(customText){
    const c=state.conversations.find(x=>x.id===state.selectedChatId);if(!c)return;
    const input=$('adminChatInput'),body=(customText||input.value).trim();if(!body||sendingOwnerMessages.has(c.id))return;
    sendingOwnerMessages.add(c.id);
    const btn=$('btnAdminSendMsg');btn.disabled=true;
    try{
      if(c.status==='closed'||c.status==='resolved'){const sr=await db.from('conversor_support_tickets').update({status:'in_progress'}).eq('id',c.id);if(sr.error)throw sr.error;c.status='in_progress';}
      const r=await db.from('conversor_support_messages').insert({ticket_id:c.id,sender_id:adminUser.id,body:body}).select('*').single();
      if(r.error)throw r.error;
      db.functions.invoke('support-notifications',{body:{event:'support_reply',ticket_id:c.id}})
        .then(({error})=>{if(error)console.warn('Não foi possível avisar o cliente:',error);});
      const msg=mapMessage(r.data);if(!c.messages.some(m=>m.id===msg.id))c.messages.push(msg);
      if(!customText){input.value='';input.style.height='auto';}
      await loadInbox();setSubView('chat');
    }catch(e){console.error(e);toast('Não foi possível enviar a resposta: '+(e.message||''),5000);}
    finally{sendingOwnerMessages.delete(c.id);btn.disabled=false;}
  }
  async function executeQuickAction(action){
    togglePlusSheet(false);
    const c=state.conversations.find(x=>x.id===state.selectedChatId);if(!c)return;
    if(action==='toggle_close'){
      const closing=c.status!=='closed'&&c.status!=='resolved';
      if(closing)await sendOwnerMessage('Atendimento finalizado pela equipe do Conversor FS. Se precisar de ajuda novamente, abra um novo chamado.');
      const next=closing?'closed':'in_progress';
      const r=await db.from('conversor_support_tickets').update({status:next}).eq('id',c.id);
      if(r.error){toast('Não foi possível alterar o status: '+r.error.message);return;}
      c.status=next;
      if(!closing)await sendOwnerMessage('Seu atendimento foi reaberto pela equipe do Conversor FS.');
      await loadInbox();setSubView('chat');
      toast(closing?'Atendimento encerrado':'Atendimento reaberto');return;
    }
    if(action==='send_password_reset'){
      if(!c.customer.email){toast('O e-mail da conta não está disponível neste chamado.');return;}
      const r=await db.auth.resetPasswordForEmail(c.customer.email);
      if(r.error){toast('Não foi possível solicitar a redefinição: '+r.error.message,5000);return;}
      await sendOwnerMessage('Solicitei o envio do link oficial para redefinir sua senha. Verifique sua caixa de entrada e a pasta de spam.');
      toast('Solicitação de redefinição enviada');return;
    }
    if(action==='toggle_pro'){
      const r=await db.functions.invoke('atendimento-admin',{body:{action:'toggle_universal',user_id:c.userId}});
      if(r.error||!r.data||!r.data.success){toast('Não foi possível alterar o plano: '+(r.data&&r.data.error||r.error&&r.error.message||'erro desconhecido'),5000);return;}
      if(r.data.is_active){
        const expiry=r.data.expires_at?new Date(r.data.expires_at).toLocaleDateString('pt-BR'):'';
        await sendOwnerMessage('Pagamento conferido! O *Plano Universal* foi ativado por mais 30 dias'+(expiry?' (válido até '+expiry+')':'')+'. Atualize a página para aproveitar o ZIP e o APK.');
        toast('Plano Universal ativado por 30 dias');
      }else{
        await sendOwnerMessage('O *Plano Universal* foi removido da sua conta pela administração. Seu acesso retornou às condições do plano atual.');
        toast('Plano Universal removido');
      }
      return;
    }
    if(action==='toggle_ban'){
      const r=await db.functions.invoke('atendimento-admin',{body:{action:'toggle_ban',user_id:c.userId}});
      if(r.error||!r.data||!r.data.success){toast('Não foi possível alterar o acesso: '+(r.data&&r.data.error||r.error&&r.error.message||'erro desconhecido'),5000);return;}
      c.customer.isBanned=!!r.data.is_banned;
      await sendOwnerMessage(c.customer.isBanned?'Sua conta foi suspensa pela administração do Conversor FS. Se acredita que houve um engano, responda a esta mensagem para solicitar uma revisão.':'A suspensão da sua conta foi removida. Você já pode entrar novamente no Conversor FS.');
      if(c.customer.isBanned)await db.from('conversor_support_tickets').update({status:'closed'}).eq('id',c.id);
      await loadInbox();setSubView('chat');
      toast(c.customer.isBanned?'Conta suspensa':'Conta desbloqueada');return;
    }
  }
  function renderCustomerProfile(){
    const c=state.conversations.find(x=>x.id===state.selectedChatId);if(!c)return;
    const el=$('adminProfileContent');
    el.innerHTML='<div class="flex flex-col items-center text-center pt-1"><div class="w-20 h-20 rounded-full bg-gradient-to-br '+c.customer.avatarBg+' flex items-center justify-center text-2xl font-bold text-white shadow-lg">'+esc(c.customer.initials)+'</div><h3 class="text-xl font-bold text-white mt-3">'+esc(c.customer.fullName)+'</h3><p class="text-sm text-iosMuted">'+esc(c.customer.username)+'</p><span class="mt-2 px-3 py-1 rounded-full bg-iosCard text-xs font-medium text-iosGreen">'+c.topic.icon+' '+esc(c.topic.label)+' • '+esc(c.protocol)+'</span></div><div class="space-y-1.5"><p class="text-[11px] font-semibold uppercase tracking-wider text-iosMuted px-2">Conta do Solicitante</p><div class="bg-iosCard rounded-2xl divide-y divide-iosSeparator overflow-hidden"><div class="px-4 py-3 flex items-center justify-between gap-2"><span class="text-xs text-iosMuted">E-mail da Conta</span><span class="text-[13px] font-semibold text-iosGreen select-all">'+esc(c.customer.email||'Não informado')+'</span></div><div class="px-4 py-3 flex items-center justify-between gap-2"><span class="text-xs text-iosMuted">Usuário</span><span class="text-[13px] font-medium text-white">'+esc(c.customer.username)+'</span></div><div class="px-4 py-3 flex items-center justify-between gap-2"><span class="text-xs text-iosMuted">ID da Conta</span><span class="text-[11px] font-mono text-white/90 break-all">'+esc(c.customer.accountId)+'</span></div><div class="px-4 py-3 flex items-center justify-between gap-2"><span class="text-xs text-iosMuted">Cadastro no Site</span><span class="text-[13px] text-white/90">'+esc(c.customer.memberSince)+'</span></div></div></div><div class="space-y-1.5"><p class="text-[11px] font-semibold uppercase tracking-wider text-iosMuted px-2">Atendimento & Pagamento</p><div class="bg-iosCard rounded-2xl divide-y divide-iosSeparator overflow-hidden"><div class="px-4 py-3 flex items-center justify-between gap-2"><span class="text-xs text-iosMuted">Início do Atendimento</span><span class="text-[13px] font-medium text-white">'+esc(c.startedAt)+'</span></div><div class="px-4 py-3 flex items-center justify-between gap-2"><span class="text-xs text-iosMuted">Plano Atual</span><span class="text-[13px] font-semibold text-amber-300">'+esc(c.customer.plan)+'</span></div><div class="px-4 py-3"><p class="text-xs text-iosMuted mb-1">Último Registro Financeiro</p><p class="text-[13px] font-medium text-white">'+esc(c.customer.paymentInfo)+'</p></div></div></div><div class="space-y-2 pt-1 pb-4">'+(c.topic.id==='pagamento'?'<button id="btnProfileActivatePro" type="button" class="w-full py-3 rounded-2xl bg-iosGreen text-black text-sm font-bold hover:brightness-110 transition-all">⚡ Liberar Plano Universal e Avisar no Chat</button>':'')+'<button id="btnProfileReturnChat" type="button" class="w-full py-3 rounded-2xl bg-iosCard text-iosBlue text-sm font-semibold hover:bg-iosCardHover transition-colors">Voltar para a Conversa</button></div>';
    $('btnProfileReturnChat').addEventListener('click',()=>setSubView('chat'));const planBtn=$('btnProfileActivatePro');if(planBtn)planBtn.addEventListener('click',()=>executeQuickAction('toggle_pro'));
  }
  async function init(){
    if(!db){$('adminConversationsList').textContent='Biblioteca Supabase não carregada.';return;}
    const auth=await db.auth.getUser();adminUser=auth.data&&auth.data.user;
    if(!adminUser){$('adminConversationsList').innerHTML='<div class="p-6 text-center text-sm text-iosMuted">Entre na sua conta administrativa para acessar os atendimentos.</div>';return;}
    const check=await db.rpc('conversor_is_support_admin');
    if(check.error||check.data!==true){$('adminConversationsList').innerHTML='<div class="p-6 text-center text-sm text-red-300">Acesso restrito à administração do Conversor FS.</div>';return;}
    try{await loadInbox();subscribeRealtime();setSubView('inbox');}
    catch(e){console.error(e);$('adminConversationsList').textContent='Não foi possível carregar os atendimentos: '+(e.message||'');}
  }
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/service-worker.js').catch(error=>console.warn('Service worker de notificações indisponível:',error));
  document.addEventListener('DOMContentLoaded',()=>{
    const syncAdminViewport=()=>{const vv=window.visualViewport;const h=vv?vv.height:window.innerHeight;document.documentElement.style.setProperty('--chat-vh',h+'px');document.body.style.height=h+'px';document.body.style.top=(vv?vv.offsetTop:0)+'px';};syncAdminViewport();if(window.visualViewport){window.visualViewport.addEventListener('resize',syncAdminViewport);window.visualViewport.addEventListener('scroll',syncAdminViewport);}window.addEventListener('resize',syncAdminViewport);$('adminChatInput').addEventListener('focus',()=>{syncAdminViewport();setTimeout(()=>{const area=$('adminChatScrollArea');if(area)area.scrollTop=area.scrollHeight;window.scrollTo(0,0);},180);});
    const notifyBtn=$('btnAdminNotifications');if(notifyBtn){notifyBtn.addEventListener('click',enableAdminNotifications);if(localStorage.getItem('fs_support_admin_notifications')==='1'&&('Notification'in window)&&Notification.permission==='granted')notifyBtn.textContent='Notificações ativadas';}
    $('btnOpenArchivedBox').addEventListener('click',()=>setSubView('archived'));
    $('btnBackFromArchived').addEventListener('click',()=>setSubView('inbox'));
    $('btnAdminBackToList').addEventListener('click',()=>{togglePlusSheet(false);setSubView(state.previousListView||'inbox');});
    $('btnOpenCustomerProfile').addEventListener('click',()=>{togglePlusSheet(false);setSubView('profile');});
    $('btnBackFromProfileToChat').addEventListener('click',()=>setSubView('chat'));
    $('btnAdminPlusMenu').addEventListener('click',()=>togglePlusSheet());
    $('btnCloseAdminPlusSheet').addEventListener('click',()=>togglePlusSheet(false));
    $('btnQuickTogglePro').addEventListener('click',()=>executeQuickAction('toggle_pro'));
    $('btnQuickResetPass').addEventListener('click',()=>executeQuickAction('send_password_reset'));
    $('btnQuickToggleBan').addEventListener('click',()=>executeQuickAction('toggle_ban'));
    $('btnQuickToggleClose').addEventListener('click',()=>executeQuickAction('toggle_close'));
    $('adminToastBanner').addEventListener('click',async()=>{if(!toastText)return;if(await copyToastText(toastText)){const banner=$('adminToastBanner');banner.textContent='Texto copiado!';setTimeout(()=>{if(!banner.classList.contains('hidden'))banner.textContent=toastText;},900);}});
    const input=$('adminChatInput');
    input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,96)+'px';});
    input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendOwnerMessage();}});
    $('btnAdminSendMsg').addEventListener('click',()=>sendOwnerMessage());
    const translateAll=$('btnTranslateAllAdmin');if(translateAll)translateAll.addEventListener('click',()=>translateVisibleMessages($('adminChatScrollArea'),'pt',translateAll));
    init();
  });
})();