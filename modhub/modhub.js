(() => {
  const URL='https://piskplionlvgrthmpzai.supabase.co', KEY='sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K', BUCKET='modhub-public';
  const safeHttpUrl=value=>{try{const parsed=new window.URL(String(value??''),location.origin);return parsed.protocol==='https:'||parsed.protocol==='http:'?parsed.href:'';}catch{return '';}};
  const client=window.supabase?.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.conversorFsAuthStorage,storageKey:'fs20-conversor-auth'}});
  const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtSize=n=>{const v=Number(n)||0;return v>=1024?(v/1024).toFixed(1)+' GB':v.toFixed(0)+' MB';};
  const toast=m=>{const el=$('#toast');if(!el)return;el.textContent=m;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),3200);};
  const imageOf=m=>{const images=Array.isArray(m.image_urls)?m.image_urls:(typeof m.image_urls==='string'?(()=>{try{return JSON.parse(m.image_urls)}catch{return []}})():[]);return safeHttpUrl(images[0]||'');};
  const favKey='cfs_modhub_favs_v2', localFavorites=()=>{try{return JSON.parse(localStorage.getItem(favKey)||'[]')}catch{return []}}, setFavs=a=>localStorage.setItem(favKey,JSON.stringify(a));
  let cloudFavorites=new Set();
  const favorites=()=>session?Array.from(cloudFavorites):localFavorites();
  async function loadFavorites(){if(!session)return;const r=await client.from('conversor_mod_favorites').select('mod_id').eq('user_id',session.user.id);if(!r.error)cloudFavorites=new Set((r.data||[]).map(x=>String(x.mod_id)));}
  async function toggleFavorite(id){if(session){if(cloudFavorites.has(String(id))){const r=await client.from('conversor_mod_favorites').delete().eq('mod_id',id).eq('user_id',session.user.id);if(r.error){toast('Não foi possível atualizar os favoritos.');return;}cloudFavorites.delete(String(id));}else{const r=await client.from('conversor_mod_favorites').insert({mod_id:id,user_id:session.user.id});if(r.error){toast('Não foi possível atualizar os favoritos.');return;}cloudFavorites.add(String(id));}}else{const a=localFavorites();setFavs(a.includes(String(id))?a.filter(x=>x!==String(id)):a.concat(String(id)));}renderCatalog();}
  const modUrl=id=>location.origin+'/modhub/mod?id='+encodeURIComponent(id);
  let session=null,publisher=false,isOwner=false,mods=[];
  async function init(){
    if(!client){toast('Não foi possível iniciar a conexão com o catálogo.');return;}
    const legacyModId=document.body.dataset.page!=='detail'?new URLSearchParams(location.search).get('mod'):null;if(legacyModId){location.replace(modUrl(legacyModId));return;}
    const s=await client.auth.getSession();session=s.data?.session||null;
    if(session){const t=await client.from('user_tags').select('tag').eq('user_id',session.user.id);publisher=(t.data||[]).some(x=>x.tag==='publicador');isOwner=(t.data||[]).some(x=>x.tag==='dono');}
    if(session)await loadFavorites();
    const pub=$('#publishPanel');if(pub&&publisher)pub.hidden=false;
    const account=$('#accountHint');if(account)account.textContent=session?'Conta conectada':'Downloads livres, sem login';
    if(document.body.dataset.page==='detail')await loadDetail();else {await loadCatalog();if(isOwner)await loadModeration();}wire();
  }
  function wire(){
    ['search','category','origin','sort'].forEach(id=>$('#'+id)?.addEventListener(id==='search'?'input':'change',renderCatalog));
    $('#onlyFav')?.addEventListener('click',e=>{e.currentTarget.classList.toggle('active');renderCatalog();});
    $('#publishForm')?.addEventListener('submit',publish);$('#commentForm')?.addEventListener('submit',addComment);
    $('#shareBtn')?.addEventListener('click',shareCurrent);$('#downloadZip')?.addEventListener('click',()=>download('zip'));$('#downloadApk')?.addEventListener('click',()=>download('apk'));
    $('#rateStars')?.addEventListener('click',e=>{const b=e.target.closest('[data-rating]');if(b)rate(Number(b.dataset.rating));});
    $('#moderationList')?.addEventListener('click',moderateClick);$('#commentsList')?.addEventListener('click',moderateCommentClick);
  }
  async function loadCatalog(){
    const box=$('#modsGrid');if(box)box.innerHTML='<div class="empty">Carregando mods publicados...</div>';
    const r=await client.from('conversor_mods').select('*').eq('status','approved').order('created_at',{ascending:false}).limit(500);
    if(r.error){if(box)box.innerHTML='<div class="empty">Não foi possível carregar os mods: '+esc(r.error.message)+'</div>';return;}
    mods=r.data||[];renderCatalog();if($('#modsCount'))$('#modsCount').textContent=mods.length;
    if($('#downloadsCount'))$('#downloadsCount').textContent=mods.reduce((a,m)=>a+(Number(m.downloads)||0),0).toLocaleString('pt-BR');
  }
  function renderCatalog(){
    const box=$('#modsGrid');if(!box)return;
    const q=($('#search')?.value||'').trim().toLocaleLowerCase('pt-BR'),cat=$('#category')?.value||'',origin=$('#origin')?.value||'',only=$('#onlyFav')?.classList.contains('active'),fav=favorites();
    let rows=mods.filter(m=>(!q||[m.title,m.brand,m.author,m.category,m.description].join(' ').toLocaleLowerCase('pt-BR').includes(q))&&(!cat||m.category===cat)&&(!origin||m.origin===origin)&&(!only||fav.includes(String(m.id))));
    const sort=$('#sort')?.value||'recent';rows.sort((a,b)=>sort==='popular'?(Number(b.downloads)-Number(a.downloads)):sort==='name'?a.title.localeCompare(b.title,'pt-BR'):new Date(b.created_at)-new Date(a.created_at));
    if(!rows.length){box.innerHTML='<div class="empty">Nenhum mod encontrado com esses filtros.</div>';return;}
    box.innerHTML=rows.map(m=>{const img=imageOf(m),liked=fav.includes(String(m.id));return '<article class="mod-card"><a class="mod-cover" href="'+modUrl(m.id)+'">'+(img?'<img src="'+esc(img)+'" alt="'+esc(m.title)+'" loading="lazy">':'<span class="cover-fallback">CFS</span>')+'</a><div class="mod-body"><div class="mod-tags"><span>'+esc(m.origin)+'</span><span>'+esc(m.category)+'</span></div><a class="mod-title" href="'+modUrl(m.id)+'">'+esc(m.title)+'</a><p class="mod-meta">'+esc(m.brand)+' · '+esc(m.author)+'</p><div class="mod-stats"><span>↓ '+(Number(m.downloads)||0).toLocaleString('pt-BR')+'</span><span>'+fmtSize(m.size)+'</span></div><div class="mod-actions"><a class="btn primary" href="'+modUrl(m.id)+'">Ver mod</a><button class="btn ghost fav-btn '+(liked?'active':'')+'" data-fav="'+m.id+'" aria-label="Favoritar">'+(liked?'♥':'♡')+'</button><button class="btn ghost share-card" data-share="'+m.id+'" aria-label="Compartilhar">↗</button></div></div></article>';}).join('');
    box.querySelectorAll('[data-fav]').forEach(b=>b.addEventListener('click',()=>{const id=String(b.dataset.fav);toggleFavorite(id);}));
    box.querySelectorAll('[data-share]').forEach(b=>b.addEventListener('click',()=>{const m=mods.find(x=>String(x.id)===String(b.dataset.share));shareUrl(modUrl(b.dataset.share),m?.title||'Mod');}));
  }
  async function loadDetail(){
    const id=new URLSearchParams(location.search).get('id'),main=$('#detailContent');if(!id){main.innerHTML='<div class="empty">Link de mod inválido.</div>';return;}
    const r=await client.from('conversor_mods').select('*').eq('id',id).eq('status','approved').maybeSingle(),m=r.data;
    if(r.error||!m){main.innerHTML='<div class="empty">Este mod não existe ou não está disponível.</div>';return;}
    window.currentMod=m;document.title=m.title+' — Mod Hub | Conversor FS';const canonicalUrl=location.origin+'/mod/'+encodeURIComponent(id);let canonical=document.querySelector('link[rel="canonical"]');if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical);}canonical.href=canonicalUrl;let descriptionMeta=document.querySelector('meta[name="description"]');if(!descriptionMeta){descriptionMeta=document.createElement('meta');descriptionMeta.name='description';document.head.appendChild(descriptionMeta);}descriptionMeta.content=String(m.description||('Confira '+m.title+' no Mod Hub do Conversor FS.')).replace(/\s+/g,' ').slice(0,300);
    const img=imageOf(m),zip=m.link_zip||(m.link_apk?null:m.link),apk=m.link_apk;
    main.innerHTML='<div class="detail-layout"><div><div class="detail-cover">'+(img?'<img src="'+esc(img)+'" alt="'+esc(m.title)+'">':'<span class="cover-fallback">CFS</span>')+'</div>'+(Array.isArray(m.image_urls)&&m.image_urls.length>1?'<div class="thumbs">'+m.image_urls.map(u=>safeHttpUrl(u)).filter(Boolean).map(u=>'<img src="'+esc(u)+'" alt="Imagem do mod" loading="lazy">').join('')+'</div>':'')+'</div><section class="detail-info"><div class="mod-tags"><span>'+esc(m.origin)+'</span><span>'+esc(m.category)+'</span></div><h1>'+esc(m.title)+'</h1><p class="detail-sub">'+esc(m.brand)+' · '+esc(m.author)+'</p><p class="description">'+esc(m.description||'Sem descrição informada.')+'</p><div class="spec-grid"><div><small>Potência</small><b>'+(m.power?esc(m.power)+' cv':'—')+'</b></div><div><small>Tamanho</small><b>'+fmtSize(m.size)+'</b></div><div><small>Downloads</small><b id="detailDownloads">'+(Number(m.downloads)||0)+'</b></div><div><small>Publicado</small><b>'+new Date(m.created_at).toLocaleDateString('pt-BR')+'</b></div></div><div class="download-actions">'+(zip?'<button id="downloadZip" class="btn primary big">↓ Baixar mod (ZIP)</button>':'')+(apk?'<button id="downloadApk" class="btn secondary big">↓ Baixar APK</button>':'')+'<button id="shareBtn" class="btn ghost big">↗ Compartilhar mod</button></div><p class="free-note">Download gratuito e sem necessidade de entrar ou criar uma conta.</p></section></div><section class="community"><div class="section-head"><div><span class="eyebrow">COMUNIDADE</span><h2>Avaliações e comentários</h2></div><div class="rating-summary" id="ratingSummary">Carregando avaliações...</div></div><div class="rating-input"><strong>O que achou deste mod?</strong><div id="rateStars" class="stars">'+[1,2,3,4,5].map(n=>'<button data-rating="'+n+'" aria-label="'+n+' estrelas">☆</button>').join('')+'</div><small id="ratingHint">Entre na sua conta para avaliar.</small></div><div id="commentsList" class="comments-list">Carregando comentários...</div><form id="commentForm" class="comment-form"><textarea name="body" maxlength="1200" placeholder="Escreva um comentário..." required></textarea><small>Os comentários passam por análise antes de aparecerem publicamente.</small><button class="btn primary" type="submit">Enviar para análise</button></form></section>';
    await Promise.all([loadRatings(m.id),loadComments(m.id)]);
  }
  async function loadRatings(id){
    const r=await client.from('conversor_mod_ratings').select('rating').eq('mod_id',id);if(r.error)return;
    const a=r.data||[],avg=a.length?a.reduce((s,x)=>s+x.rating,0)/a.length:0;$('#ratingSummary').textContent=a.length?'★ '+avg.toFixed(1).replace('.',',')+' / 5 · '+a.length+' avaliação(ões)':'Ainda sem avaliações';
    if(session){const mine=await client.from('conversor_mod_ratings').select('rating').eq('mod_id',id).eq('user_id',session.user.id).maybeSingle();$('#ratingHint').textContent=mine.data?'Sua avaliação: '+mine.data.rating+' de 5 estrelas':'Sua avaliação será pública.';paintStars(mine.data?.rating||0);}
  }
  function paintStars(n){$('#rateStars')?.querySelectorAll('button').forEach(b=>b.textContent=Number(b.dataset.rating)<=n?'★':'☆');}
  async function rate(n){if(!session){toast('Entre na sua conta para avaliar este mod.');return;}const r=await client.from('conversor_mod_ratings').upsert({mod_id:window.currentMod.id,user_id:session.user.id,rating:n},{onConflict:'mod_id,user_id'});if(r.error){toast('Não foi possível salvar sua avaliação.');return;}paintStars(n);$('#ratingHint').textContent='Sua avaliação: '+n+' de 5 estrelas';await loadRatings(window.currentMod.id);toast('Avaliação registrada!');}
  async function loadComments(id){const r=await client.from('conversor_mod_comments').select('id,author,body,created_at,is_approved').eq('mod_id',id).order('created_at',{ascending:false}).limit(100),box=$('#commentsList');if(r.error){box.textContent='Não foi possível carregar comentários.';return;}box.innerHTML=r.data?.length?r.data.map(c=>'<article class="comment '+(!c.is_approved?'comment-pending':'')+'"><b>'+esc(c.author)+'</b><small>'+new Date(c.created_at).toLocaleString('pt-BR')+(c.is_approved?'':' · Aguardando aprovação')+'</small><p>'+esc(c.body)+'</p>'+(isOwner?(!c.is_approved?'<button class="btn primary" type="button" data-comment-approve="'+c.id+'">Aprovar comentário</button>':'')+'<button class="btn ghost" type="button" data-comment-delete="'+c.id+'">Remover</button>':'')+'</article>').join(''):'<p class="empty">Ainda não há comentários publicados.</p>';}
  async function moderateCommentClick(e){if(!isOwner)return;const remove=e.target.closest('[data-comment-delete]');if(remove){if(!confirm('Remover este comentário permanentemente?'))return;remove.disabled=true;const deleted=await client.from('conversor_mod_comments').delete().eq('id',remove.dataset.commentDelete);if(deleted.error){toast('Não foi possível remover o comentário.');remove.disabled=false;return;}toast('Comentário removido.');await loadComments(window.currentMod.id);return;}const b=e.target.closest('[data-comment-approve]');if(!b)return;b.disabled=true;const r=await client.from('conversor_mod_comments').update({is_approved:true}).eq('id',b.dataset.commentApprove);if(r.error){toast('Não foi possível aprovar o comentário.');b.disabled=false;return;}toast('Comentário aprovado e publicado.');await loadComments(window.currentMod.id);}
  async function addComment(e){e.preventDefault();if(!session){toast('Entre na sua conta para comentar.');return;}const body=new FormData(e.currentTarget).get('body').toString().trim();if(!body)return;if(body.length>1200){toast('O comentário deve ter no máximo 1.200 caracteres.');return;}const author=session.user.user_metadata?.display_name||session.user.user_metadata?.username||'Usuário';const r=await client.from('conversor_mod_comments').insert({mod_id:window.currentMod.id,user_id:session.user.id,author,body});if(r.error){toast('Não foi possível enviar o comentário.');return;}e.currentTarget.reset();await loadComments(window.currentMod.id);toast('Comentário enviado para análise. Ele aparecerá após aprovação.');}
  async function download(kind){const m=window.currentMod;if(!m)return;const url=safeHttpUrl(kind==='apk'?m.link_apk:(m.link_zip||m.link));if(!url){toast('Link de download inválido ou formato não disponível.');return;}const r=await client.rpc('register_mod_download',{p_mod_id:m.id});if(r.error)toast('Download liberado, mas não foi possível atualizar o contador.');else{m.downloads=(Number(m.downloads)||0)+1;if($('#detailDownloads'))$('#detailDownloads').textContent=m.downloads;}location.assign(url);}
  async function shareCurrent(){if(window.currentMod)await shareUrl(modUrl(window.currentMod.id),window.currentMod.title);}
  async function shareUrl(url,title){try{if(navigator.share)await navigator.share({title:title+' — Conversor FS',text:'Confira este mod no Mod Hub:',url});else{await navigator.clipboard.writeText(url);toast('Link copiado!');}}catch(e){if(e.name!=='AbortError'){try{const t=document.createElement('textarea');t.value=url;document.body.append(t);t.select();document.execCommand('copy');t.remove();toast('Link copiado!');}catch{toast(url);}}}}

  async function loadModeration(){
    const panel=$('#moderationPanel'),box=$('#moderationList');if(!panel||!box||!isOwner)return;panel.hidden=false;
    const r=await client.from('conversor_mods').select('id,title,brand,author,category,created_at,status').in('status',['pending','approved','rejected']).order('created_at',{ascending:false}).limit(200);
    if(r.error){box.innerHTML='<p class="empty">Não foi possível carregar a fila de análise.</p>';return;}
    box.innerHTML=r.data?.length?r.data.map(m=>'<article class="moderation-item"><div><b>'+esc(m.title)+'</b><small>'+esc(m.brand)+' · '+esc(m.author)+' · '+esc(m.category)+' · '+new Date(m.created_at).toLocaleDateString('pt-BR')+'</small></div><div class="moderation-actions"><button class="btn primary" data-moderate="approved" data-id="'+m.id+'">Aprovar</button><button class="btn" data-moderate="rejected" data-id="'+m.id+'">Rejeitar</button></div></article>').join(''):'<p class="empty">Nenhum mod aguardando aprovação.</p>';
  }
  async function moderateClick(e){
    if(!isOwner)return;
    const remove=e.target.closest('[data-delete-mod]');
    if(remove){if(!confirm('Remover este mod permanentemente?'))return;remove.disabled=true;const deleted=await client.from('conversor_mods').delete().eq('id',remove.dataset.deleteMod);if(deleted.error){toast('Não foi possível remover o mod.');remove.disabled=false;return;}toast('Mod removido.');await Promise.all([loadModeration(),loadCatalog()]);return;}
    const b=e.target.closest('[data-moderate]');if(!b)return;
    b.disabled=true;const id=b.dataset.id,status=b.dataset.moderate;
    const r=await client.from('conversor_mods').update({status}).eq('id',id);
    if(r.error){toast('Não foi possível atualizar a publicação.');b.disabled=false;return;}
    toast(status==='approved'?'Mod aprovado e publicado!':'Mod rejeitado.');await Promise.all([loadModeration(),loadCatalog()]);
  }
  async function publish(e){
    e.preventDefault();if(!session||!publisher){toast('Sua conta não tem permissão para publicar mods.');return;}
    const form=e.currentTarget,fd=new FormData(form),zip=fd.get('archive'),image=fd.get('image');if(!(zip instanceof File)||!zip.size){toast('Selecione o arquivo ZIP ou APK.');return;}if(zip.size>1500*1024*1024){toast('O arquivo deve ter no máximo 1,5 GB.');return;}
    const btn=form.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='Enviando...';
    try{
      const ext=(zip.name.split('.').pop()||'zip').toLowerCase();if(!['zip','apk'].includes(ext))throw new Error('Envie um arquivo ZIP ou APK.');
      const path=session.user.id+'/'+crypto.randomUUID()+'.'+ext,up=await client.storage.from(BUCKET).upload(path,zip,{upsert:false,contentType:zip.type||'application/octet-stream'});if(up.error)throw up.error;
      const fileUrl=client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;let images=[];
      if(image instanceof File&&image.size){if(!/^image\/(jpeg|png|webp)$/i.test(image.type))throw new Error('A imagem deve ser JPG, PNG ou WEBP.');const ip=session.user.id+'/'+crypto.randomUUID()+'-'+image.name.replace(/[^a-z0-9._-]/gi,'_'),iu=await client.storage.from(BUCKET).upload(ip,image,{upsert:false,contentType:image.type});if(iu.error)throw iu.error;images=[client.storage.from(BUCKET).getPublicUrl(ip).data.publicUrl];}
      const row={user_id:session.user.id,title:String(fd.get('title')).trim(),origin:fd.get('origin'),category:String(fd.get('category')).trim(),brand:String(fd.get('brand')).trim(),power:fd.get('power')?Number(fd.get('power')):null,size:zip.size/1048576,author:String(fd.get('author')||session.user.user_metadata?.username||'Comunidade').trim(),original_author:String(fd.get('original_author')||'').trim(),link:fileUrl,link_zip:ext==='zip'?fileUrl:null,link_apk:ext==='apk'?fileUrl:null,description:String(fd.get('description')||'').trim(),image_urls:images,status:'pending'};
      const saved=await client.from('conversor_mods').insert(row).select('id').single();if(saved.error)throw saved.error;
      form.reset();toast('Mod enviado para análise. Após aprovação, ficará público para download e compartilhamento.');
    }catch(err){console.error(err);toast(err.message||'Falha ao publicar mod.');}
    finally{btn.disabled=false;btn.textContent='Enviar para análise';}
  }
  document.addEventListener('DOMContentLoaded',init);
})();