/* UI da ferramenta Corrigir Diretórios. */
(function(FS){
  function render(ws,container,say,onApplied){
    const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const count=x=>x.occurrences>1?' · '+x.occurrences+' ocorrências':'';
    container.innerHTML='<section class="hero"><span class="pill">FS MANAGER · REPARO DE CAMINHOS</span><h2>Corrigir Diretórios</h2><p class="muted">Localiza arquivos dentro do ZIP e atualiza referências quebradas em XML e I3D. Para rodas, compara as medidas físicas declaradas nos XMLs disponíveis. O ZIP original não é alterado.</p><div class="actions"><button class="primary" id="dir-scan">Analisar diretórios</button></div><div id="dir-status" class="muted" aria-live="polite">Pronto para analisar '+esc(ws.name)+'</div></section><div id="dir-report"></div>';
    const status=container.querySelector('#dir-status'),report=container.querySelector('#dir-report');
    container.querySelector('#dir-scan').onclick=async()=>{
      status.textContent='Analisando XML, I3D, texturas, medidas das rodas e dependências...';
      try{
        const r=await FS.directoryFixer.analyze(ws);window.__fsDirReport=r;
        const fix=r.findings.filter(x=>x.status==='corrigivel'),amb=r.findings.filter(x=>x.status==='ambiguo'),miss=r.findings.filter(x=>x.status==='faltando');
        status.textContent='Análise concluída.';
        report.innerHTML='<div class="grid"><article class="panel"><div class="stat">'+r.fixable+'</div><span class="muted">Referências que podem ser corrigidas</span></article><article class="panel"><div class="stat">'+amb.length+'</div><span class="muted">Referências ambíguas</span></article><article class="panel"><div class="stat">'+miss.length+'</div><span class="muted">Arquivos não encontrados</span></article><article class="panel"><div class="stat">'+r.errors.length+'</div><span class="muted">Arquivos que não puderam ser lidos</span></article></div><h3>Detalhes encontrados</h3><div id="dir-details"></div><div class="actions"><button class="primary" id="dir-apply" '+(r.fixable?'':'disabled')+'>Corrigir '+r.fixable+' referência(s)</button></div><p class="muted">Arquivos ambíguos ou ausentes não serão alterados automaticamente. Nenhum arquivo será movido, renomeado ou excluído.</p>';
        const details=report.querySelector('#dir-details');
        details.innerHTML=[...fix.map(x=>'<div class="file"><b>Corrigível · '+esc(x.file)+'</b>'+x.changes.map(c=>'<div>'+esc(c.old)+' → '+esc(c.value)+' <span class="pill">'+esc(c.reason)+'</span></div>').join('')+'</div>'),...amb.map(x=>'<div class="file danger">Ambíguo · '+esc(x.file)+' · '+esc(x.ref)+count(x)+(x.reason?'<div>'+esc(x.reason)+'</div>':'')+'<div>Possibilidades: '+(x.candidates||[]).map(esc).join(', ')+'</div></div>'),...miss.map(x=>'<div class="file danger">Não encontrado · '+esc(x.file)+' · '+esc(x.ref)+count(x)+'</div>'),...r.errors.map(x=>'<div class="file danger">Falha de leitura · '+esc(x.file)+' · '+esc(x.message)+'</div>')].join('')||'<p class="muted">Nenhuma referência quebrada encontrada.</p>';
        const btn=report.querySelector('#dir-apply');btn.onclick=async()=>{btn.disabled=true;status.textContent='Aplicando correções e validando o mod...';try{
          const a=await FS.directoryFixer.apply(ws,r);status.textContent=a.validation.introduced.length?'Correções aplicadas, mas a validação encontrou problemas novos. Revise antes de exportar.':'Correções aplicadas e validadas.';
          report.insertAdjacentHTML('beforeend','<article class="panel"><div class="stat">'+a.changed+'</div>referências corrigidas<div class="muted">Problemas novos na validação: '+a.validation.introduced.length+'</div>'+(a.validation.introduced.length?'<pre>'+esc(a.validation.introduced.join('\\n'))+'</pre><p class="danger">Download bloqueado: revise os problemas antes de exportar.</p>':'<div class="actions"><button class="primary" id="dir-download">Baixar ZIP corrigido</button></div>')+'</article>');
          const dl=report.querySelector('#dir-download');if(dl)dl.onclick=async()=>{try{const bytes=await ws.build();const blob=new Blob([bytes],{type:'application/zip'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=ws.name.replace(/\\.zip$/i,'')+'_DIRETORIOS_CORRIGIDOS.zip';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);say('ZIP corrigido gerado.');}catch(e){say(e.message)}};
          if(onApplied)await onApplied();
        }catch(e){status.textContent='Não foi possível aplicar: '+e.message;btn.disabled=false;say(e.message)}};
      }catch(e){status.textContent='Falha na análise: '+e.message;say(e.message)}
    };
  }
  FS.directoryUI={render};
})(globalThis.FS=globalThis.FS||{});
