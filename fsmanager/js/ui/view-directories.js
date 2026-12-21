/* UI da ferramenta Corrigir Diretórios. */
(function(FS){
  function render(ws,container,say,onApplied){
    const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const count=x=>x.occurrences>1?' · '+x.occurrences+' ocorrências':'';
    container.innerHTML='<div class="tool-controls"><div><span class="eyebrow">REPARO AUTOMÁTICO DE REFERÊNCIAS</span><p>Procura os arquivos dentro do ZIP e corrige somente caminhos com destino identificado com segurança.</p><div id="dir-status" aria-live="polite">Pronto para analisar '+esc(ws.name)+'</div></div><button class="primary" id="dir-scan" type="button">Analisar diretórios</button></div><div id="dir-report"></div>';
    const status=container.querySelector('#dir-status'),report=container.querySelector('#dir-report');
    container.querySelector('#dir-scan').onclick=async()=>{
      status.textContent='Analisando XML, I3D, texturas, medidas das rodas e dependências...';
      try{
        const r=await FS.directoryFixer.analyze(ws);window.__fsDirReport=r;
        const fix=r.findings.filter(x=>x.status==='corrigivel'),amb=r.findings.filter(x=>x.status==='ambiguo'),miss=r.findings.filter(x=>x.status==='faltando');
        status.textContent='Análise concluída.';
        report.innerHTML='<div class="grid"><article class="panel"><div class="stat">'+r.files.length+'</div><span class="muted">Arquivos dentro do ZIP</span></article><article class="panel"><div class="stat">'+r.fixable+'</div><span class="muted">Referências que podem ser corrigidas</span></article><article class="panel"><div class="stat">'+amb.length+'</div><span class="muted">Referências ambíguas</span></article><article class="panel"><div class="stat">'+miss.length+'</div><span class="muted">Referências não encontradas</span></article></div><h3>Todos os arquivos do ZIP</h3><input id="dir-file-search" type="search" placeholder="Procurar arquivo por nome, pasta ou extensão" style="width:100%;margin:8px 0;padding:12px;border:1px solid var(--line,#ccc);border-radius:10px"><div id="dir-file-summary" class="muted"></div><div id="dir-file-list" style="max-height:360px;overflow:auto"></div><h3>Detalhes das referências</h3><div id="dir-details"></div><div class="actions"><button class="primary" id="dir-apply" '+(r.fixable?'':'disabled')+'>Corrigir '+r.fixable+' referência(s)</button></div><p class="muted">Referências ambíguas ou ausentes não são alteradas automaticamente. Você pode remover do XML apenas a referência selecionada; nenhum outro arquivo será apagado.</p>';
        const details=report.querySelector('#dir-details');
        details.innerHTML=[...fix.map(x=>'<div class="file"><b>Corrigível · '+esc(x.file)+'</b>'+x.changes.map(c=>'<div>'+esc(c.old)+' → '+esc(c.value)+' <span class="pill">'+esc(c.reason)+'</span></div>').join('')+'</div>'),...amb.map(x=>'<div class="file danger">Ambíguo · '+esc(x.file)+' · '+esc(x.ref)+count(x)+(x.reason?'<div>'+esc(x.reason)+'</div>':'')+'<div>Possibilidades: '+(x.candidates||[]).map(esc).join(', ')+'</div></div>'),...miss.map((x,i)=>'<div class="file danger">Não encontrado · '+esc(x.file)+' · '+esc(x.ref)+count(x)+(x.schema?'<div class="muted">Referência de esquema XML (XSD). Você pode remover somente o atributo que aponta para ele.</div>':'')+(x.attr?'<div class="muted">Atributo: '+esc(x.attr)+'</div>':'')+(x.attr||x.text?'<button type="button" class="danger" data-remove-ref="'+i+'">Excluir esta referência do XML</button>':'')+'</div>'),...r.errors.map(x=>'<div class="file danger">Falha de leitura · '+esc(x.file)+' · '+esc(x.message)+'</div>')].join('')||'<p class="muted">Nenhuma referência quebrada encontrada.</p>';
        const fileSearch=report.querySelector('#dir-file-search'),fileList=report.querySelector('#dir-file-list'),fileSummary=report.querySelector('#dir-file-summary');
        const renderFiles=()=>{const q=fileSearch.value.trim().toLowerCase(),matches=r.files.filter(f=>!q||f.path.toLowerCase().includes(q)||f.ext.toLowerCase()===q.replace(/^\\./,''));fileSummary.textContent=matches.length+' de '+r.files.length+' arquivo(s) · exibindo '+Math.min(matches.length,300);fileList.innerHTML=matches.slice(0,300).map(f=>'<div class="file"><b>'+esc(f.path)+'</b><span class="muted"> · '+esc(f.ext||'sem extensão')+' · '+Number(f.size||0).toLocaleString('pt-BR')+' bytes</span></div>').join('')||'<p class="muted">Nenhum arquivo corresponde à busca.</p>';};
        fileSearch.oninput=renderFiles;renderFiles();
        report.querySelectorAll('[data-remove-ref]').forEach(b=>b.onclick=async()=>{const item=miss[Number(b.dataset.removeRef)];if(!item||(!item.attr&&!item.text))return;if(!confirm('Excluir somente a referência '+item.ref+' do arquivo '+item.file+'? O arquivo referenciado não será apagado.'))return;b.disabled=true;try{const result=await FS.directoryFixer.removeReferences(ws,[item]);say('Referência removida do XML. Problemas novos após validação: '+result.validation.introduced.length+'.');if(onApplied)await onApplied();container.querySelector('#dir-scan').click();}catch(e){b.disabled=false;say('Não foi possível remover a referência: '+e.message);}});
        const btn=report.querySelector('#dir-apply');btn.onclick=async()=>{btn.disabled=true;status.textContent='Aplicando correções e validando o mod...';try{
          const a=await FS.directoryFixer.apply(ws,r);status.textContent=a.validation.introduced.length?'Correções aplicadas, mas a validação encontrou problemas novos. Revise antes de exportar.':'Correções aplicadas e validadas.';
          report.insertAdjacentHTML('beforeend','<article class="panel"><div class="stat">'+a.changed+'</div>referências corrigidas<div class="muted">Problemas novos na validação: '+a.validation.introduced.length+'</div>'+(a.validation.introduced.length?'<pre>'+esc(a.validation.introduced.join('\\n'))+'</pre><p class="danger">Revise os problemas antes de exportar.</p>':'<p class="muted">Alterações aplicadas à sessão do mod. Continue usando outras ferramentas; o ZIP será gerado somente em Exportar.</p>')+'</article>');
          if(onApplied)await onApplied();
        }catch(e){status.textContent='Não foi possível aplicar: '+e.message;btn.disabled=false;say(e.message)}};
      }catch(e){status.textContent='Falha na análise: '+e.message;say(e.message)}
    };
  }

  async function renderSmart(ws,container,say,onApplied){
    const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    container.innerHTML='<div class="tool-controls"><div><span class="eyebrow">PERSONALIZAÇÃO DE COMPONENTES</span><p>Identifica rodas e materiais compatíveis para permitir ajustes sem editar os arquivos manualmente.</p><div id="smart-status" aria-live="polite">Preparando análise de '+esc(ws.name)+'</div></div><button class="primary" id="smart-scan" type="button">Analisar novamente</button></div><div id="smart-report"></div>';
    const status=container.querySelector('#smart-status'),report=container.querySelector('#smart-report');
    async function scan(){
      status.textContent='Lendo XMLs, I3Ds, rodas e materiais...';
      try{
        const r=await FS.smartEditor.inspect(ws);window.__fsSmartReport=r;
        const wheelGroups=[...new Set(r.wheels.map(w=>w.brand))].map(brand=>({brand,items:r.wheels.filter(w=>w.brand===brand)}));
        const wheelCards=wheelGroups.map((g,i)=>'<article class="panel"><b>'+esc(g.brand.toUpperCase())+'</b><p class="muted">'+g.items.length+' referência(s) identificada(s) em '+new Set(g.items.map(w=>w.file)).size+' arquivo(s) XML.</p><p>'+esc([...new Set(g.items.map(w=>w.config))].join(' · '))+'</p><button class="danger" data-remove-brand="'+i+'">Remover todas as rodas '+esc(g.brand.toUpperCase())+' ('+g.items.length+')</button></article>').join('');
        const colorCards=r.colors.map((c,i)=>'<article class="panel"><b>'+esc(c.material)+'</b><p class="muted">'+esc(c.file)+' · '+esc(c.attr)+' · '+esc(c.value)+'</p><label>Nova cor</label><input type="color" value="#808080" data-color="'+i+'"><button data-recolor="'+i+'">Aplicar cor</button></article>').join('');
        report.innerHTML='<div class="grid"><article class="panel"><div class="stat">'+r.wheels.length+'</div>Rodas personalizadas identificadas</article><article class="panel"><div class="stat">'+r.colors.length+'</div>Parâmetros de cor editáveis</article><article class="panel"><div class="stat">'+r.brands.length+'</div>Marcas encontradas</article><article class="panel"><div class="stat">'+r.errors.length+'</div>Arquivos com erro de leitura</article></div><h3>Marcas e componentes</h3>'+(r.brands.map(b=>'<span class="pill">'+esc(b.name)+' · '+b.count+'</span> ').join('')||'<p class="muted">Nenhuma marca conhecida identificada.</p>')+'<h3>Rodas identificadas</h3><div class="grid">'+(wheelCards||'<p class="muted">Nenhuma referência de roda com marca identificada.</p>')+'</div><h3>Cores dos materiais</h3><div class="grid">'+(colorCards||'<p class="muted">Nenhum parâmetro de cor compatível encontrado nos I3Ds.</p>')+'</div><h3>Erros de leitura</h3>'+r.errors.map(e=>'<div class="file danger">'+esc(e.file)+' · '+esc(e.message)+'</div>').join('')+'<p class="muted">As alterações deste editor foram aplicadas à sessão do mod. Continue em outras ferramentas; para gerar um único arquivo final, use a aba Exportar.</p><p class="muted">Remover rodas elimina as configurações do veículo e da loja, as referências de carregamento e os arquivos personalizados de rodas e dependências locais que não sejam compartilhados. A cor só pode ser alterada quando existe um atributo de cor reconhecido no material.</p>';
        report.querySelectorAll('[data-remove-brand]').forEach(b=>b.onclick=async()=>{
          const g=wheelGroups[+b.dataset.removeBrand];
          if(!confirm('Remover TODAS as rodas '+g.brand.toUpperCase()+' encontradas no mod? Serão removidas as configurações da loja/veículo, referências de carregamento e arquivos personalizados de rodas e dependências não compartilhadas. O ZIP original permanece intacto.'))return;
          try{const result=await FS.smartEditor.removeWheels(ws,g.items);say('Remoção concluída: '+result.configsRemoved+' blocos/configurações, '+result.filesDeleted+' arquivos de rodas/dependências excluídos. '+(result.protectedFiles?'Arquivos compartilhados preservados: '+result.protectedFiles+'.':''));await scan();if(onApplied)await onApplied()}catch(e){say(e.message)}
        });
        report.querySelectorAll('[data-recolor]').forEach(b=>b.onclick=async()=>{
          const c=r.colors[+b.dataset.recolor],hex=report.querySelector('[data-color="'+b.dataset.recolor+'"]').value;
          try{await FS.smartEditor.recolorMaterial(ws,c,hex);say('Cor aplicada à cópia em memória.');await scan();if(onApplied)await onApplied()}catch(e){say(e.message)}
        });

        status.textContent='Análise concluída.';
      }catch(e){status.textContent='Falha na análise: '+e.message;say(e.message)}
    }
    container.querySelector('#smart-scan').onclick=scan;
    await scan();
  }

  FS.directoryUI={render,renderSmart};
})(globalThis.FS=globalThis.FS||{});
