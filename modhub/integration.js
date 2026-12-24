(() => {
 const SUPABASE_URL="https://piskplionlvgrthmpzai.supabase.co", KEY="sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K";
 const db=window.supabase?.createClient(SUPABASE_URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.conversorFsAuthStorage,storageKey:"fs20-conversor-auth"}});
 let session=null, cloudFavs=new Set();
 const safeUrl=v=>{try{const u=new URL(String(v||""));return ["https:","http:"].includes(u.protocol)?u.href:""}catch{return ""}};
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const imgs=v=>{if(Array.isArray(v))return v.map(safeUrl).filter(Boolean);try{return JSON.parse(v||"[]").map(safeUrl).filter(Boolean)}catch{return []}};
 const fmtSize=v=>{const n=Number(v)||0;return n>=1024?(n/1024).toFixed(1)+" GB":n.toFixed(n%1?1:0)+" MB"};
 async function loadRealCatalog(){
  const grid=document.getElementById("mods-grid");
  if(!db){showToast("Não foi possível conectar ao catálogo.");return}
  if(grid)grid.innerHTML='<div class="col-span-full py-8 text-center text-zinc-400">Carregando mods publicados...</div>';
  try{
   const auth=await db.auth.getSession();session=auth.data?.session||null;
   const r=await db.from("conversor_mods").select("id,title,origin,category,brand,power,size,author,link,link_zip,link_apk,description,downloads,created_at,image_urls").eq("status","approved").order("created_at",{ascending:false}).limit(500);
   if(r.error)throw r.error;
   const rows=r.data||[],ids=rows.map(x=>x.id);let averages=new Map();
   if(ids.length){const rr=await db.from("conversor_mod_ratings").select("mod_id,rating").in("mod_id",ids);if(!rr.error){const groups={};(rr.data||[]).forEach(x=>(groups[x.mod_id]??=[]).push(Number(x.rating)||0));Object.entries(groups).forEach(([id,a])=>averages.set(String(id),a.reduce((s,n)=>s+n,0)/a.length));}}
   allMods=rows.map(x=>{const images=imgs(x.image_urls),formats=[];if(x.link_zip||(!x.link_apk&&x.link))formats.push("ZIP");if(x.link_apk)formats.push("APK");if(!formats.length)formats.push("ZIP");return{id:Number(x.id),title:x.title||"Mod sem título",image:images[0]||"https://placehold.co/800x450/18181C/FF7714?text=Conversor+FS",images,category:x.category||"Outros",formats,format:formats.join(" / "),brand:x.brand||"—",author:x.author||"Comunidade",converter:x.origin||"Conversor FS",size:fmtSize(x.size),downloads:Number(x.downloads)||0,rating:(averages.get(String(x.id))||0).toFixed(1),description:x.description||"Sem descrição informada.",comments:[],link:x.link||"",link_zip:x.link_zip||x.link||"",link_apk:x.link_apk||"",created_at:x.created_at};});
   if(session){const f=await db.from("conversor_mod_favorites").select("mod_id").eq("user_id",session.user.id);if(!f.error){cloudFavs=new Set((f.data||[]).map(x=>String(x.mod_id)));favorites=Array.from(cloudFavs).map(Number)}}else{try{favorites=JSON.parse(localStorage.getItem("fs20_modhub_favs_v1")||"[]").map(Number)}catch{favorites=[]}}
   renderModsGrid();
  }catch(e){console.error("ModHub catalog",e);if(grid)grid.innerHTML='<div class="col-span-full py-8 text-center text-red-400">Não foi possível carregar os mods publicados.</div>';showToast("Falha ao carregar os mods do catálogo.")}
 }
 async function toggleFavorite(modId){
  const id=Number(modId);if(!Number.isFinite(id))return;
  if(session){let r;if(cloudFavs.has(String(id))){r=await db.from("conversor_mod_favorites").delete().eq("mod_id",id).eq("user_id",session.user.id);if(!r.error)cloudFavs.delete(String(id))}else{r=await db.from("conversor_mod_favorites").insert({mod_id:id,user_id:session.user.id});if(!r.error)cloudFavs.add(String(id))}if(r?.error){showToast("Não foi possível atualizar os favoritos.");return}favorites=Array.from(cloudFavs).map(Number)}
  else{favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];try{localStorage.setItem("fs20_modhub_favs_v1",JSON.stringify(favorites))}catch{}}
  renderModsGrid();if(state.activeModId===id)updateModalFavButton(id);
 }
 async function triggerModDownload(format){
  const mod=allMods.find(x=>x.id===Number(state.activeModId));if(!mod)return;
  const url=safeUrl(String(format).toUpperCase()==="APK"?mod.link_apk:(mod.link_zip||mod.link));
  if(!url){showToast("Este mod não possui esse formato disponível.");return}
  const box=document.getElementById("download-progress-box"),bar=document.getElementById("download-bar"),pct=document.getElementById("download-percent"),b1=document.getElementById("modal-download-btn"),b2=document.getElementById("modal-download-apk-btn");
  box?.classList.remove("hidden");if(bar)bar.style.width="100%";if(pct)pct.textContent="100%";if(b1)b1.disabled=true;if(b2)b2.disabled=true;
  try{const r=await db.rpc("register_mod_download",{p_mod_id:mod.id});if(!r.error&&r.data!=null)mod.downloads=Number(r.data);else mod.downloads++}catch(e){console.warn("Contador de downloads:",e);mod.downloads++}
  const label=document.getElementById("modal-downloads");if(label)label.textContent=formatDownloads(mod.downloads);renderModsGrid();showToast("Abrindo o download...");location.assign(url);
 }
 async function renderModalComments(mod){
  const list=document.getElementById("modal-comments-list"),count=document.getElementById("modal-comments-count");if(!list||!count)return;
  list.innerHTML='<p class="text-xs text-zinc-500 text-center py-4">Carregando comentários...</p>';
  const r=await db.from("conversor_mod_comments").select("id,author,body,created_at").eq("mod_id",mod.id).eq("is_approved",true).order("created_at",{ascending:false}).limit(100);
  if(r.error){list.textContent="Não foi possível carregar os comentários.";count.textContent="0";return}
  const rows=r.data||[];count.textContent=String(rows.length);
  list.innerHTML=rows.length?rows.map(c=>`<div class="bg-fs-bg p-3 rounded-xl space-y-1"><div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-white">${esc(c.author||"Usuário")}</span><span class="text-[10px] text-zinc-500">${new Date(c.created_at).toLocaleDateString("pt-BR")}</span></div><p class="text-xs text-zinc-300 whitespace-pre-wrap">${esc(c.body)}</p></div>`).join(""):'<p class="text-xs text-zinc-500 text-center py-4">Nenhum comentário aprovado ainda.</p>';
 }
 async function submitComment(e){
  e.preventDefault();if(!session){showToast("Entre na sua conta para avaliar e comentar.");return}
  const mod=allMods.find(x=>x.id===Number(state.activeModId));if(!mod)return;
  const text=document.getElementById("comment-text"),stars=document.getElementById("comment-stars"),authorInput=document.getElementById("comment-user"),body=(text?.value||"").trim(),rating=Number(stars?.value||5);
  if(!body){showToast("Escreva um comentário antes de enviar.");return}if(body.length>1200){showToast("O comentário deve ter no máximo 1.200 caracteres.");return}
  const button=document.getElementById("comment-submit");if(button){button.disabled=true;button.textContent="Enviando..."}
  try{
   const profile=await db.from("profiles").select("username,display_name").eq("id",session.user.id).maybeSingle();
   const author=(profile.data?.username||profile.data?.display_name||session.user.user_metadata?.username||session.user.user_metadata?.display_name||authorInput?.value||"Usuário").toString().trim().slice(0,60);
   const rate=await db.from("conversor_mod_ratings").upsert({mod_id:mod.id,user_id:session.user.id,rating},{onConflict:"mod_id,user_id"});if(rate.error)throw rate.error;
   const comment=await db.from("conversor_mod_comments").insert({mod_id:mod.id,user_id:session.user.id,author,body});if(comment.error)throw comment.error;
   if(text)text.value="";showToast("Comentário enviado para análise. Ele aparecerá após aprovação.");await renderModalComments(mod);
   const rr=await db.from("conversor_mod_ratings").select("rating").eq("mod_id",mod.id);if(!rr.error){const a=(rr.data||[]).map(x=>Number(x.rating)||0);mod.rating=a.length?(a.reduce((s,n)=>s+n,0)/a.length).toFixed(1):"0.0";const el=document.getElementById("modal-rating");if(el)el.innerHTML=`<i data-lucide="star" class="w-3.5 h-3.5 fill-fs-orange"></i> ${mod.rating}`;renderModsGrid();lucide.createIcons()}
  }catch(err){console.error("ModHub comment",err);showToast("Não foi possível enviar sua avaliação. Tente novamente.")}
  finally{if(button){button.disabled=false;button.textContent="Enviar"}}
 }
 // Disponibiliza as ações usadas pelos onclick/onSubmit da interface existente.
 window.toggleFavorite = toggleFavorite;
 window.triggerModDownload = triggerModDownload;
 window.submitComment = submitComment;
 window.renderModalComments = renderModalComments;
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",loadRealCatalog,{once:true});else loadRealCatalog();
})();