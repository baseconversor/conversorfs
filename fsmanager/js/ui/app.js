(function(){
'use strict';
const $=s=>document.querySelector(s);
const view=$('#view'),nav=$('#nav'),toast=$('#toast'),fileInput=$('#zipfile'),openBtn=$('#open-mod');
let ws=null,scan=null,active='directories',toastTimer=null;
const tabs=[['directories','Corrigir diretórios'],['smart','Editor inteligente'],['storeitems','Gerar Store Items'],['export','Exportar']];
function say(message){
 const copyText=String(message??'');toast.textContent=copyText;toast.title='Toque para copiar esta mensagem';toast.style.cursor='pointer';toast.onclick=async()=>{
  try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(copyText);else{const field=document.createElement('textarea');field.value=copyText;field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();document.execCommand('copy');field.remove();}toast.textContent='Texto copiado!';setTimeout(()=>{if(toast.isConnected&&toast.textContent==='Texto copiado!')toast.textContent=copyText;},1000);}catch(e){console.warn('Falha ao copiar toast',e);}
 };toast.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.style.display='none',4000);
}
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function refreshCurrent(){
 const el=$('#current');if(!el)return;
 el.textContent=ws?ws.name+' · '+ws.list().length+' arquivos · '+ws.changes.size+' alterado(s)':'Editor de arquivos de mods Farming Simulator';
 if(openBtn)openBtn.hidden=false;
}
function setTab(tab){active=tab;render()}
function shell(html){
 view.innerHTML=html;
 nav.hidden=!ws;
 nav.innerHTML=ws?tabs.map(([id,label],i)=>'<button type="button" '+(active===id?'class="active" aria-current="page"':'')+' data-tab="'+id+'"><span class="nav-number">0'+(i+1)+'</span><span>'+label+'</span>'+(active===id?'<span class="nav-arrow">›</span>':'')+'</button>').join(''):'';
 nav.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
}
function home(){
 nav.hidden=true;
 view.innerHTML='<section class="welcome"><div class="welcome-copy"><span class="eyebrow">CONVERSOR FS · FERRAMENTAS</span><h2>Seu mod. Mais organizado.</h2><p>Abra um arquivo ZIP para corrigir caminhos quebrados, personalizar componentes e exportar uma nova cópia com segurança.</p><button class="primary upload-main" id="choose-zip" type="button"><span class="upload-icon">＋</span> Abrir arquivo ZIP</button><div class="privacy-note"><span class="privacy-dot"></span> O processamento acontece no seu navegador. O ZIP original permanece intacto.</div></div><div class="welcome-art" aria-hidden="true"><div class="file-illustration"><span class="file-fold"></span><span class="file-zip">ZIP</span><span class="file-lines"></span></div><span class="orbit orbit-one"></span><span class="orbit orbit-two"></span><span class="art-label">FS MOD MANAGER</span></div></section><section class="welcome-bottom"><div><span class="step-index">01</span><b>Corrigir diretórios</b><p>Encontrar e reparar referências de arquivos.</p></div><div><span class="step-index">02</span><b>Editor inteligente</b><p>Editar componentes reconhecidos do mod.</p></div><div><span class="step-index">03</span><b>Exportar</b><p>Validar e baixar uma cópia modificada.</p></div></section>';
 $('#choose-zip').onclick=()=>fileInput.click();
}
async function loadZip(){
 const f=fileInput.files&&fileInput.files[0];if(!f)return;
 try{
  if(!window.JSZip||!FS.zip||!FS.scanner)throw Error('As bibliotecas do editor não carregaram. Atualize a página.');
  if(!/\.zip$/i.test(f.name))throw Error('Selecione um arquivo ZIP.');
  say('Abrindo e lendo o mod…');
  const next=await FS.zip.open(await f.arrayBuffer(),f.name);
  const nextScan=await FS.scanner.scan(next);
  ws=next;scan=nextScan;active='directories';refreshCurrent();render();say('Mod aberto. Escolha uma das ferramentas.');
 }catch(err){say('Não foi possível abrir o ZIP: '+err.message)}
 finally{fileInput.value=''}
}
function directories(){
 if(!ws){home();return}
 shell('<section class="tool-heading"><div><span class="eyebrow">FERRAMENTA 01</span><h2>Corrigir diretórios</h2><p>Encontre arquivos que estão dentro do ZIP, mas são apontados por caminhos incorretos. Corrigimos as referências sem mover ou apagar arquivos.</p></div><div class="tool-symbol">↗</div></section><div class="workspace-card" id="directory-workspace"></div>');
 const area=$('#directory-workspace');
 FS.directoryUI.render(ws,area,say,async()=>{scan=await FS.scanner.scan(ws);refreshCurrent()});
}
function smart(){
 if(!ws){home();return}
 shell('<section class="tool-heading"><div><span class="eyebrow">FERRAMENTA 02</span><h2>Editor inteligente</h2><p>Identifique componentes compatíveis do mod e faça alterações com segurança. As mudanças ficam nesta sessão até a exportação.</p></div><div class="tool-symbol">✳</div></section><div class="workspace-card" id="smart-workspace"></div>');
 const area=$('#smart-workspace');
 FS.directoryUI.renderSmart(ws,area,say,async()=>{scan=await FS.scanner.scan(ws);refreshCurrent()});
}
async function storeItems(){
 if(!ws){home();return}
 shell('<section class="tool-heading"><div><span class="eyebrow">FERRAMENTA 03</span><h2>Gerar Store Items</h2><p>Procure XMLs de veículos no ZIP aberto e em ZIPs internos. Os caminhos das subpastas são preservados a partir de data/ConversorFS/.</p></div><div class="tool-symbol">&lt;/&gt;</div></section><section class="workspace-card"><div class="tool-controls"><div><b>Destino padrão</b><p>data/ConversorFS/ · busca recursiva em ZIPs internos</p></div><button class="primary" id="scan-storeitems" type="button">Analisar ZIPs</button></div><div id="storeitems-result"><div class="empty-state"><b>Pronto para analisar</b><p>Clique em Analisar ZIPs para localizar os XMLs de veículos.</p></div></div></section>');
 const area=$('#storeitems-result'),btn=$('#scan-storeitems');
 btn.onclick=async()=>{
  btn.disabled=true;btn.textContent='Analisando…';area.innerHTML='<p>Verificando XMLs e arquivos ZIP internos…</p>';
  try{
   const found=[],seen=new Set(),MAX_DEPTH=5,MAX_TOTAL=600*1024*1024;let total=0,archives=0;
   const isVehicle=src=>{try{const doc=new DOMParser().parseFromString(src,'application/xml');if(doc.querySelector('parsererror'))return false;return (doc.documentElement.localName||doc.documentElement.nodeName).toLowerCase()==='vehicle'}catch{return false}};
   const walk=async(zip,prefix='',depth=0)=>{
    if(depth>MAX_DEPTH)return;
    for(const entry of Object.values(zip.files)){
     if(entry.dir)continue;
     let raw=entry.name.split(String.fromCharCode(92)).join('/');if(raw.startsWith('./'))raw=raw.slice(2);
     if(!raw||raw.split('/').includes('..'))continue;
     const slash=raw.lastIndexOf('/'),dir=slash>=0?raw.slice(0,slash+1):'';
     const path=prefix+raw;
     const ext=raw.split('.').pop().toLowerCase();
     if(ext==='zip'){
      if(depth===MAX_DEPTH)continue;
      const bytes=await entry.async('uint8array');total+=bytes.length;archives++;
      if(total>MAX_TOTAL)throw Error('A análise ultrapassou o limite de 600 MB de ZIPs internos.');
      try{const nested=await JSZip.loadAsync(bytes,{checkCRC32:true});await walk(nested,prefix+dir,depth+1)}catch(e){if(e.message.includes('600 MB'))throw e}
      continue;
     }
     if(ext!=='xml')continue;
     const bytes=await entry.async('uint8array');total+=bytes.length;
     if(total>MAX_TOTAL)throw Error('A análise ultrapassou o limite de 600 MB.');
     let src;try{src=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{continue}
     if(!isVehicle(src))continue;
     let finalPath=path;while(finalPath.startsWith('/'))finalPath=finalPath.slice(1);const key=finalPath.toLowerCase();if(seen.has(key))continue;seen.add(key);
     found.push('$data/ConversorFS/'+finalPath);
    }
   };
   const root=await JSZip.loadAsync(ws.original.slice(),{checkCRC32:true});await walk(root);
   found.sort((a,b)=>a.localeCompare(b,'pt-BR'));
   const lines=found.map(p=>'<storeItem rootNode="vehicle" xmlFilename="'+p.replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'"/>');
   area.innerHTML='<div class="grid"><div class="panel"><span class="eyebrow">VEÍCULOS IDENTIFICADOS</span><div class="stat">'+found.length+'</div></div><div class="panel"><span class="eyebrow">ZIPs INTERNOS ABERTOS</span><div class="stat">'+archives+'</div></div></div>'+(lines.length?'<div class="section-heading" style="margin-top:18px"><h3>Store Items gerados</h3><span>'+lines.length+' entrada(s)</span></div><pre id="storeitems-code">'+esc(lines.join('\n'))+'</pre><div class="actions"><button class="primary" id="copy-storeitems" type="button">Copiar Store Items</button></div>':'<div class="empty-state"><b>Nenhum XML de veículo encontrado</b><p>Foram considerados XMLs cuja raiz é &lt;vehicle&gt;.</p></div>');
   const copy=$('#copy-storeitems');if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(lines.join('\n'));say('Store Items copiados.')}catch{say('Não foi possível copiar automaticamente. Selecione o texto e copie.')}};
   say(found.length+' veículo(s) identificado(s).');
  }catch(e){area.innerHTML='<p class="error-message">'+esc(e.message)+'</p>';say('Falha na análise: '+e.message)}
  finally{btn.disabled=false;btn.textContent='Analisar ZIPs'}
 };
}
async function exporting(){
 if(!ws){home();return}
 const changed=[...ws.changes.keys()];
 shell('<section class="tool-heading"><div><span class="eyebrow">ETAPA FINAL</span><h2>Exportar mod</h2><p>Confira as alterações, valide o pacote e baixe um novo ZIP. Seu arquivo original não será sobrescrito.</p></div><div class="tool-symbol">↓</div></section><section class="export-summary"><div class="export-count"><span class="eyebrow">ALTERAÇÕES NESTA SESSÃO</span><strong>'+changed.length+'</strong><span>arquivo(s) modificado(s)</span></div><div class="export-actions"><button id="validate" type="button">Validar alterações</button><button class="primary" id="export" type="button" '+(changed.length?'':'disabled')+'>Baixar novo ZIP <span>↓</span></button></div></section><section class="export-files"><div class="section-heading"><h3>Arquivos modificados</h3><span>'+changed.length+'</span></div><div id="changed-list">'+(changed.length?changed.map(p=>'<div class="changed-file"><span class="changed-file-icon">XML</span><span>'+esc(p)+'</span><span class="changed-check">●</span></div>').join(''):'<div class="empty-state"><span class="empty-icon">◇</span><b>Nenhuma alteração por enquanto</b><p>Use Corrigir diretórios ou Editor inteligente para editar o mod. Depois volte aqui para exportar.</p></div>')+'</div></section><div id="export-result" aria-live="polite"></div>');
 const result=$('#export-result'),validate=$('#validate'),button=$('#export');
 validate.onclick=async()=>{
  validate.disabled=true;validate.textContent='Validando…';
  try{
   const v=await FS.exporter.validate(ws);
   result.innerHTML='<section class="validation-result '+(v.introduced.length?'has-errors':'is-valid')+'"><b>'+(v.introduced.length?'Foram encontrados problemas novos':'Validação concluída')+'</b><p>'+v.introduced.length+' problema(s) novo(s) · '+v.preexisting.length+' problema(s) que já existiam no ZIP original.</p>'+(v.introduced.length?'<pre>'+esc(v.introduced.join('\n'))+'</pre>':'<p>O pacote não apresentou novos erros nas verificações do editor.</p>')+'</section>';
   say(v.introduced.length?'Revise os problemas antes de exportar.':'Validação concluída.');
  }catch(e){result.innerHTML='<p class="error-message">'+esc(e.message)+'</p>';say(e.message)}
  finally{validate.disabled=false;validate.textContent='Validar alterações'}
 };
 button.onclick=async()=>{
  button.disabled=true;button.textContent='Preparando ZIP…';
  try{
   const r=await FS.exporter.exportZip(ws);
   const url=URL.createObjectURL(new Blob([r.bytes],{type:'application/zip'}));
   const a=document.createElement('a');a.href=url;a.download=r.name;document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   result.innerHTML='<section class="validation-result is-valid"><b>ZIP gerado com sucesso</b><p>'+esc(r.name)+' · '+r.bytes.length.toLocaleString('pt-BR')+' bytes. O arquivo original continua intacto.</p></section>';
   say('Novo ZIP baixado.');
  }catch(e){result.innerHTML='<section class="validation-result has-errors"><b>Não foi possível exportar</b><pre>'+esc(e.message)+'</pre></section>';say(e.message)}
  finally{button.disabled=false;button.innerHTML='Baixar novo ZIP <span>↓</span>'}
 };
}
function render(){
 refreshCurrent();
 if(!ws){home();return}
 if(active==='directories')directories();
 else if(active==='smart')smart();
 else if(active==='storeitems')storeItems();
 else if(active==='export')exporting();
 else{active='directories';directories()}
}
if(openBtn)openBtn.onclick=()=>fileInput.click();
if(fileInput)fileInput.addEventListener('change',loadZip);
render();
})();