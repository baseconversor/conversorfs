/* DIRECTORY FIXER: corrige referências locais quebradas sem mover, renomear ou apagar arquivos. */
(function(FS){
  const REF=/\.(i3d|xml|dds|png|jpe?g|ast|ogg|wav|lua|shapes|gls)$/i;
  const clean=s=>String(s||'').trim().replace(/\\/g,'/');
  const rel=(fromDir,target)=>{
    const a=fromDir?fromDir.split('/').filter(Boolean):[], b=target.split('/').filter(Boolean);let i=0;
    while(i<a.length&&i<b.length&&a[i].toLowerCase()===b[i].toLowerCase())i++;
    return [...Array(a.length-i).fill('..'),...b.slice(i)].join('/')||FS.zip.basename(target);
  };
  const normPath=s=>{
    const parts=clean(s).replace(/^\.\//,'').split('/').filter(Boolean),out=[];
    for(const part of parts){if(part==='.')continue;if(part==='..'){if(out.length)out.pop();continue;}out.push(part);}
    return out.join('/');
  };
  const baseName=s=>normPath(s).split('/').pop()||'';
  function indexFiles(paths){
    const byBase=new Map(), byStem=new Map(), byPath=new Map();
    for(const original of paths){
      const p=normPath(original), lower=p.toLowerCase(), b=baseName(p).toLowerCase(),s=p.replace(/\.[^.]+$/,'').toLowerCase();
      if(!byBase.has(b))byBase.set(b,[]);byBase.get(b).push(original);
      if(!byStem.has(s))byStem.set(s,[]);byStem.get(s).push(original);
      if(!byPath.has(lower))byPath.set(lower,[]);byPath.get(lower).push(original);
    }
    return {byBase,byStem,byPath};
  }
  function wheelSizeFromName(ref){
    const m=FS.zip.basename(ref).match(/^(\d{3})_(\d{2})R(\d{2})_(\d)$/i);
    if(!m)return null;
    const width=Number(m[1])/1000, aspect=Number(m[2])/100, rim=(Number(m[3])+Number(m[4])/10)*0.0254;
    return {width,radius:(rim+2*width*aspect)/2};
  }
  async function indexWheelFiles(paths,ws){
    const out=[];
    for(const p of paths){
      if(FS.zip.ext(p)!=='xml')continue;
      try{
        const doc=FS.xml.parse(await ws.text(p));
        if(!/^wheel$/i.test(doc.root.name))continue;
        const physics=doc.nodes.find(n=>/^physics$/i.test(n.name));
        if(!physics)continue;
        const radius=Number(FS.xml.attr(physics,'radius')),width=Number(FS.xml.attr(physics,'width'));
        if(Number.isFinite(radius)&&radius>0&&Number.isFinite(width)&&width>0)out.push({path:p,radius,width});
      }catch(_){}
    }
    return out;
  }
  function matchWheelBySize(ref,wheelFiles){
    const wanted=wheelSizeFromName(ref);
    if(!wanted||!wheelFiles.length)return null;
    const ranked=wheelFiles.map(w=>({...w,score:Math.hypot((w.radius-wanted.radius)/0.08,(w.width-wanted.width)/0.15)})).sort((a,b)=>a.score-b.score);
    const best=ranked[0];
    return {status:'corrigivel',path:best.path,reason:'Roda mais próxima pelas medidas disponíveis (raio e largura), mesmo com diferença significativa',match:{requested:wanted,found:{radius:best.radius,width:best.width},score:Number(best.score.toFixed(3)),differenceSignificant:best.score>0.85}};
  }
  function findTarget(ref,from,paths,lower,idx,wheelFiles,isWheelRef){
    const raw=clean(ref);if(!raw||raw.includes('://'))return {status:'externo'};
    const fromDir=normPath(FS.zip.dirname(from));
    // $data normalmente aponta para assets do jogo; só redireciona se houver
    // um homônimo local inequívoco dentro do ZIP.
    if(raw.charCodeAt(0)===36){
      const local=idx.byBase.get(baseName(raw).toLowerCase())||[];
      if(local.length===1)return {status:'corrigivel',path:local[0],reason:'Dependência $data encontrada dentro do ZIP'};
      if(local.length>1)return {status:'ambiguo',candidates:local,reason:'Referência $data tem vários arquivos locais com o mesmo nome'};
      return {status:'externo'};
    }
    const normalized=normPath(raw);
    const direct=[normPath(fromDir+'/'+normalized),normalized].filter(Boolean);
    for(const candidate of [...new Set(direct)]){
      const matches=idx.byPath.get(candidate.toLowerCase())||[];
      if(matches.length===1){const actual=matches[0];return {status:normPath(actual)===candidate?'ok':'corrigivel',path:actual,reason:'Caminho localizado sem diferença de caixa'};}
      if(matches.length>1)return {status:'ambiguo',candidates:matches,reason:'Mais de um arquivo corresponde ao mesmo caminho'};
    }
    const r=FS.scanner.resolve(paths,lower,raw,['',fromDir]);
    if(r.status==='ok')return {status:'ok',path:r.path};
    if(r.status==='caixa')return {status:'corrigivel',path:r.path,reason:'Maiúsculas/minúsculas'};
    if(r.status==='extensao')return {status:'corrigivel',path:r.path,reason:'Extensão diferente'};
    const base=baseName(normalized).toLowerCase(),exact=idx.byBase.get(base)||[];
    if(exact.length===1)return {status:'corrigivel',path:exact[0],reason:'Arquivo localizado em outra pasta'};
    if(exact.length>1)return {status:'ambiguo',candidates:exact,reason:'Existem arquivos com o mesmo nome em pastas diferentes'};
    if(isWheelRef){const wheelMatch=matchWheelBySize(raw,wheelFiles);if(wheelMatch)return wheelMatch;if(wheelFiles.length)return {status:'ambiguo',candidates:wheelFiles.map(w=>w.path),reason:'Referência de roda sem medidas suficientes para escolher com segurança'};}
    if(/\\.(dds|png|jpe?g|ast)$/i.test(raw)){const stem=normalized.replace(/\\.[^.]+$/,'').toLowerCase(),alts=idx.byStem.get(stem)||[],compatible=alts.filter(p=>/\\.(dds|png|jpe?g|ast)$/i.test(p));if(compatible.length===1)return {status:'corrigivel',path:compatible[0],reason:'Textura encontrada com outra extensão'};if(compatible.length>1)return {status:'ambiguo',candidates:compatible};}
    return {status:'faltando'};
  }
  async function analyze(ws){
    const files=ws.list(),paths=new Set(files),lower=new Map(files.map(p=>[p.toLowerCase(),p])),idx=indexFiles(files);
    const wheelFiles=await indexWheelFiles(files,ws),findings=[],errors=[],unresolved=new Map();
    for(const file of files){
      const ext=FS.zip.ext(file);if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const src=await ws.text(file),doc=FS.xml.parse(src),changes=[];
        for(const n of doc.nodes){
          const refs=[];
          if(ext==='i3d'){
            if(n.name==='File'&&n.attrs.some(a=>a.name==='filename')){const a=n.attrs.find(a=>a.name==='filename');refs.push({attr:'filename',value:a.value,node:n});}
            if(n.name==='Shapes'&&n.attrs.some(a=>a.name==='externalShapesFile')){const a=n.attrs.find(a=>a.name==='externalShapesFile');refs.push({attr:'externalShapesFile',value:a.value,node:n,shapes:true});}
          }else{
            for(const a of n.attrs)if(REF.test(a.value.trim()))refs.push({attr:a.name,value:a.value,node:n});
            if(n.text!==null&&REF.test(n.text.trim())&&!/[\n<]/.test(n.text.trim()))refs.push({text:true,value:n.text.trim(),node:n});
          }
          for(const ref of refs){
            const isWheelRef=ext==='xml'&&/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name)&&ref.attr==='filename';
            const found=findTarget(ref.value,file,paths,lower,idx,wheelFiles,isWheelRef);
            if(found.status==='corrigivel'){
              const isI3d=ext==='i3d',relativeAttr=ref.node.attrs.find(a=>a.name==='relativePath');
              const useRelative=isI3d?(ref.shapes||!relativeAttr||relativeAttr.value.toLowerCase()==='true'):true;
              const value=useRelative?rel(FS.zip.dirname(file),found.path):found.path;
              if(clean(ref.value)!==value)changes.push({id:ref.node.id,attr:ref.attr,text:!!ref.text,value,old:ref.value,reason:found.reason,target:found.path,match:found.match||null});
            }else if(found.status==='ambiguo'||found.status==='faltando'){
              const key=[file,ref.value,found.status,(found.candidates||[]).join('|')].join('::');
              const existing=unresolved.get(key);
              if(existing)existing.occurrences++;
              else unresolved.set(key,{file,ref:ref.value,status:found.status,candidates:found.candidates||[],reason:found.reason||null,occurrences:1});
            }
          }
        }
        if(changes.length)findings.push({file,status:'corrigivel',changes});
        if(changes.length)ws.__directoryPreview=ws.__directoryPreview||new Map();
        if(changes.length)ws.__directoryPreview.set(file,{src,changes});
      }catch(e){errors.push({file,message:e.message});}
    }
    findings.push(...unresolved.values());
    return {findings,errors,wheelFiles,fixable:findings.filter(x=>x.status==='corrigivel').reduce((n,x)=>n+x.changes.length,0),
      ambiguous:findings.filter(x=>x.status==='ambiguo').length,missing:findings.filter(x=>x.status==='faltando').length};
  }
  async function apply(ws,report){
    const preview=ws.__directoryPreview||new Map();let changed=0;
    for(const [file,item] of preview){const src=await ws.text(file);const edits=item.changes.map(c=>({id:c.id,attr:c.attr,text:c.text,value:c.value}));
      ws.write(file,FS.xml.apply(src,edits));changed+=edits.length;
    }
    delete ws.__directoryPreview;
    const validation=await FS.exporter.validate(ws);
    return {changed,validation};
  }

  /* EDITOR INTELIGENTE: detecta componentes identificáveis e oferece ações conservadoras. */
  const BRAND_RE=/michelin|lizard|trelleborg|continental|firestone|bkt|nokian|bridgestone|goodyear|mitas|pirelli/i;
  async function inspectCustom(ws){
    const files=ws.list(), wheels=[], colors=[], brands=new Map(), errors=[];
    for(const file of files){
      const ext=FS.zip.ext(file);
      if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const src=await ws.text(file),doc=FS.xml.parse(src);
        const hits=[...src.matchAll(/michelin|lizard|trelleborg|continental|firestone|bkt|nokian|bridgestone|goodyear|mitas|pirelli/ig)];
        for(const h of hits){const key=h[0].toLowerCase();brands.set(key,(brands.get(key)||0)+1);}
        if(ext==='xml'){
          for(const n of doc.nodes){
            if(!/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name))continue;
            const a=n.attrs.find(x=>x.name==='filename');if(!a||! /\.xml$/i.test(a.value))continue;
            const target=FS.zip.norm(FS.zip.dirname(file)+'/'+clean(a.value));
            const sameBase=files.filter(x=>FS.zip.basename(x).toLowerCase()===FS.zip.basename(a.value).toLowerCase());
            const candidates=files.includes(target)?[target]:(sameBase.length===1?sameBase:[]);
            let found=null,content='';
            for(const candidate of candidates){try{content=await ws.text(candidate);found=candidate;break;}catch(_){}}
            const label=(content.match(BRAND_RE)||a.value.match(BRAND_RE)||[])[0];
            if(label)wheels.push({file,ref:a.value,target:found||a.value,brand:label.toLowerCase(),nodeId:n.id,tag:n.name,config:(()=>{for(let q=n.parent;q;q=q.parent)if(/^wheelConfiguration$/i.test(q.name))return FS.xml.attr(q,'name')||FS.xml.attr(q,'saveId')||'Configuração';return 'Configuração não identificada';})()});
          }
        }else{
          for(const n of doc.nodes){
            if(!/^material$/i.test(n.name))continue;
            for(const a of n.attrs)if(/^(diffuseColor|specularColor|emissiveColor|ambientColor)$/i.test(a.name)&&/^[\d.\s+-]+$/.test(a.value.trim())){
              colors.push({file,id:n.id,material:FS.xml.attr(n,'name')||'Material sem nome',materialId:FS.xml.attr(n,'materialId')||'',attr:a.name,value:a.value});
            }
          }
        }
      }catch(e){errors.push({file,message:e.message});}
    }
    return {wheels,colors,brands:[...brands].map(([name,count])=>({name,count})),errors};
  }
  async function removeWheel(ws,item){
    const src=await ws.text(item.file),doc=FS.xml.parse(src),n=doc.nodes[item.nodeId];
    if(!n||! /^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name))throw new Error('A referência da roda mudou; analise o mod novamente.');
    const out=src.slice(0,n.start)+src.slice(n.end);
    FS.xml.parse(out);ws.write(item.file,out);
    return {file:item.file,removed:item.ref};
  }
  async function removeWheels(ws,items){
    if(!Array.isArray(items)||!items.length)throw new Error('Nenhuma roda selecionada.');
    const byFile=new Map();
    for(const item of items){if(!byFile.has(item.file))byFile.set(item.file,[]);byFile.get(item.file).push(item);}
    let removed=0,configsRemoved=0,filesChanged=0;
    for(const [file,group] of byFile){
      const src=await ws.text(file),doc=FS.xml.parse(src),targets=[];
      for(const item of group){
        const n=doc.nodes[item.nodeId];
        if(!n||!/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name))continue;
        const a=n.attrs.find(x=>x.name==='filename');
        if(!a||a.value!==item.ref)continue;
        // Remove the complete selectable configuration, not just the wheel node.
        // The game builds its shop options from wheelConfiguration entries.
        let target=n;
        for(let q=n.parent;q;q=q.parent){
          if(/^wheelConfiguration$/i.test(q.name)){target=q;break;}
        }
        if(!Number.isInteger(target.start)||!Number.isInteger(target.end)||target.start<0||target.end<=target.start||target.end>src.length)continue;
        targets.push({node:target,wheel:n});
      }
      const uniqueConfigs=[...new Map(targets.map(x=>[x.node.id,x.node])).values()];
      if(!uniqueConfigs.length)continue;
      const ranges=uniqueConfigs.map(n=>({start:n.start,end:n.end})).sort((a,b)=>a.start-b.start);
      const merged=[];
      for(const range of ranges){
        const last=merged[merged.length-1];
        if(last&&range.start<=last.end)last.end=Math.max(last.end,range.end);
        else merged.push({...range});
      }
      let out=src;
      for(const range of merged.sort((a,b)=>b.start-a.start))out=out.slice(0,range.start)+out.slice(range.end);
      // Parse before writing: malformed XML is never saved to the workspace.
      FS.xml.parse(out);
      ws.write(file,out);
      removed+=targets.length;
      configsRemoved+=uniqueConfigs.length;
      filesChanged++;
    }
    if(!removed)throw new Error('Nenhuma configuração de roda foi removida. Analise o mod novamente.');
    return {removed,configsRemoved,files:filesChanged};
  }
  async function recolorMaterial(ws,item,hex){
    if(!/^#[0-9a-f]{6}$/i.test(hex))throw new Error('Cor inválida.');
    const src=await ws.text(item.file),doc=FS.xml.parse(src),n=doc.nodes[item.id];
    if(!n||!/^material$/i.test(n.name))throw new Error('Material não encontrado; analise o mod novamente.');
    const a=n.attrs.find(x=>x.name===item.attr);if(!a)throw new Error('Parâmetro de cor não encontrado.');
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const parts=a.value.trim().split(/\s+/);
    const value=(parts.length>=4?[...rgb,parts[3]]:rgb).join(' ');
    ws.write(item.file,FS.xml.apply(src,[{id:item.id,attr:item.attr,value}]));
    return {file:item.file,material:item.material,color:value};
  }
  FS.smartEditor={inspect:inspectCustom,removeWheel,removeWheels,recolorMaterial};

  FS.directoryFixer={analyze,apply};
})(globalThis.FS=globalThis.FS||{});
)){
      const local=idx.byBase.get(baseName(raw).toLowerCase())||[];
      if(local.length===1)return {status:'corrigivel',path:local[0],reason:'Dependência $data encontrada dentro do ZIP'};
      if(local.length>1)return {status:'ambiguo',candidates:local,reason:'Referência $data tem vários arquivos locais com o mesmo nome'};
      return {status:'externo'};
    }
    const normalized=normPath(raw);
    // Primeiro tenta caminhos completos relativos ao XML e à raiz do ZIP.
    const direct=[normPath(fromDir+'/'+normalized),normalized].filter(Boolean);
    for(const candidate of [...new Set(direct)]){
      const matches=idx.byPath.get(candidate.toLowerCase())||[];
      if(matches.length===1){
        const actual=matches[0];
        return {status:normPath(actual)===candidate?'ok':'corrigivel',path:actual,reason:'Caminho localizado sem diferença de caixa'};
      }
      if(matches.length>1)return {status:'ambiguo',candidates:matches,reason:'Mais de um arquivo corresponde ao mesmo caminho'};
    }
    // Compatibilidade com o resolvedor existente (extensão/caixa).
    const r=FS.scanner.resolve(paths,lower,raw,['',fromDir]);
    if(r.status==='ok')return {status:'ok',path:r.path};
    if(r.status==='caixa')return {status:'corrigivel',path:r.path,reason:'Maiúsculas/minúsculas'};
    if(r.status==='extensao')return {status:'corrigivel',path:r.path,reason:'Extensão diferente'};
    // Procura pelo nome-base em qualquer subpasta, sem diferenciar caixa.
    const base=baseName(normalized).toLowerCase(), exact=idx.byBase.get(base)||[];
    if(exact.length===1)return {status:'corrigivel',path:exact[0],reason:'Arquivo localizado em outra pasta'};
    if(exact.length>1)return {status:'ambiguo',candidates:exact,reason:'Existem arquivos com o mesmo nome em pastas diferentes'};
    if(isWheelRef){
      const wheelMatch=matchWheelBySize(raw,wheelFiles);
      if(wheelMatch)return wheelMatch;
      if(wheelFiles.length)return {status:'ambiguo',candidates:wheelFiles.map(w=>w.path),reason:'Referência de roda sem medidas suficientes para escolher com segurança'};
    }
    if(/\.(dds|png|jpe?g|ast)$/i.test(raw)){
      const stem=normalized.replace(/\.[^.]+$/,'').toLowerCase(), alts=idx.byStem.get(stem)||[];
      const compatible=alts.filter(p=>/\.(dds|png|jpe?g|ast)$/i.test(p));
      if(compatible.length===1)return {status:'corrigivel',path:compatible[0],reason:'Textura encontrada com outra extensão'};
      if(compatible.length>1)return {status:'ambiguo',candidates:compatible};
    }
    return {status:'faltando'};
  }
  async function analyze(ws){
    const files=ws.list(),paths=new Set(files),lower=new Map(files.map(p=>[p.toLowerCase(),p])),idx=indexFiles(files);
    const wheelFiles=await indexWheelFiles(files,ws),findings=[],errors=[],unresolved=new Map();
    for(const file of files){
      const ext=FS.zip.ext(file);if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const src=await ws.text(file),doc=FS.xml.parse(src),changes=[];
        for(const n of doc.nodes){
          const refs=[];
          if(ext==='i3d'){
            if(n.name==='File'&&n.attrs.some(a=>a.name==='filename')){const a=n.attrs.find(a=>a.name==='filename');refs.push({attr:'filename',value:a.value,node:n});}
            if(n.name==='Shapes'&&n.attrs.some(a=>a.name==='externalShapesFile')){const a=n.attrs.find(a=>a.name==='externalShapesFile');refs.push({attr:'externalShapesFile',value:a.value,node:n,shapes:true});}
          }else{
            for(const a of n.attrs)if(REF.test(a.value.trim()))refs.push({attr:a.name,value:a.value,node:n});
            if(n.text!==null&&REF.test(n.text.trim())&&!/[\n<]/.test(n.text.trim()))refs.push({text:true,value:n.text.trim(),node:n});
          }
          for(const ref of refs){
            const isWheelRef=ext==='xml'&&/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name)&&ref.attr==='filename';
            const found=findTarget(ref.value,file,paths,lower,idx,wheelFiles,isWheelRef);
            if(found.status==='corrigivel'){
              const isI3d=ext==='i3d',relativeAttr=ref.node.attrs.find(a=>a.name==='relativePath');
              const useRelative=isI3d?(ref.shapes||!relativeAttr||relativeAttr.value.toLowerCase()==='true'):true;
              const value=useRelative?rel(FS.zip.dirname(file),found.path):found.path;
              if(clean(ref.value)!==value)changes.push({id:ref.node.id,attr:ref.attr,text:!!ref.text,value,old:ref.value,reason:found.reason,target:found.path,match:found.match||null});
            }else if(found.status==='ambiguo'||found.status==='faltando'){
              const key=[file,ref.value,found.status,(found.candidates||[]).join('|')].join('::');
              const existing=unresolved.get(key);
              if(existing)existing.occurrences++;
              else unresolved.set(key,{file,ref:ref.value,status:found.status,candidates:found.candidates||[],reason:found.reason||null,occurrences:1});
            }
          }
        }
        if(changes.length)findings.push({file,status:'corrigivel',changes});
        if(changes.length)ws.__directoryPreview=ws.__directoryPreview||new Map();
        if(changes.length)ws.__directoryPreview.set(file,{src,changes});
      }catch(e){errors.push({file,message:e.message});}
    }
    findings.push(...unresolved.values());
    return {findings,errors,wheelFiles,fixable:findings.filter(x=>x.status==='corrigivel').reduce((n,x)=>n+x.changes.length,0),
      ambiguous:findings.filter(x=>x.status==='ambiguo').length,missing:findings.filter(x=>x.status==='faltando').length};
  }
  async function apply(ws,report){
    const preview=ws.__directoryPreview||new Map();let changed=0;
    for(const [file,item] of preview){const src=await ws.text(file);const edits=item.changes.map(c=>({id:c.id,attr:c.attr,text:c.text,value:c.value}));
      ws.write(file,FS.xml.apply(src,edits));changed+=edits.length;
    }
    delete ws.__directoryPreview;
    const validation=await FS.exporter.validate(ws);
    return {changed,validation};
  }

  /* EDITOR INTELIGENTE: detecta componentes identificáveis e oferece ações conservadoras. */
  const BRAND_RE=/michelin|lizard|trelleborg|continental|firestone|bkt|nokian|bridgestone|goodyear|mitas|pirelli/i;
  async function inspectCustom(ws){
    const files=ws.list(), wheels=[], colors=[], brands=new Map(), errors=[];
    for(const file of files){
      const ext=FS.zip.ext(file);
      if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const src=await ws.text(file),doc=FS.xml.parse(src);
        const hits=[...src.matchAll(/michelin|lizard|trelleborg|continental|firestone|bkt|nokian|bridgestone|goodyear|mitas|pirelli/ig)];
        for(const h of hits){const key=h[0].toLowerCase();brands.set(key,(brands.get(key)||0)+1);}
        if(ext==='xml'){
          for(const n of doc.nodes){
            if(!/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name))continue;
            const a=n.attrs.find(x=>x.name==='filename');if(!a||! /\.xml$/i.test(a.value))continue;
            const target=FS.zip.norm(FS.zip.dirname(file)+'/'+clean(a.value));
            const sameBase=files.filter(x=>FS.zip.basename(x).toLowerCase()===FS.zip.basename(a.value).toLowerCase());
            const candidates=files.includes(target)?[target]:(sameBase.length===1?sameBase:[]);
            let found=null,content='';
            for(const candidate of candidates){try{content=await ws.text(candidate);found=candidate;break;}catch(_){}}
            const label=(content.match(BRAND_RE)||a.value.match(BRAND_RE)||[])[0];
            if(label)wheels.push({file,ref:a.value,target:found||a.value,brand:label.toLowerCase(),nodeId:n.id,tag:n.name,config:(()=>{for(let q=n.parent;q;q=q.parent)if(/^wheelConfiguration$/i.test(q.name))return FS.xml.attr(q,'name')||FS.xml.attr(q,'saveId')||'Configuração';return 'Configuração não identificada';})()});
          }
        }else{
          for(const n of doc.nodes){
            if(!/^material$/i.test(n.name))continue;
            for(const a of n.attrs)if(/^(diffuseColor|specularColor|emissiveColor|ambientColor)$/i.test(a.name)&&/^[\d.\s+-]+$/.test(a.value.trim())){
              colors.push({file,id:n.id,material:FS.xml.attr(n,'name')||'Material sem nome',materialId:FS.xml.attr(n,'materialId')||'',attr:a.name,value:a.value});
            }
          }
        }
      }catch(e){errors.push({file,message:e.message});}
    }
    return {wheels,colors,brands:[...brands].map(([name,count])=>({name,count})),errors};
  }
  async function removeWheel(ws,item){
    const src=await ws.text(item.file),doc=FS.xml.parse(src),n=doc.nodes[item.nodeId];
    if(!n||! /^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name))throw new Error('A referência da roda mudou; analise o mod novamente.');
    const out=src.slice(0,n.start)+src.slice(n.end);
    FS.xml.parse(out);ws.write(item.file,out);
    return {file:item.file,removed:item.ref};
  }
  async function removeWheels(ws,items){
    if(!Array.isArray(items)||!items.length)throw new Error('Nenhuma roda selecionada.');
    const byFile=new Map();
    for(const item of items){if(!byFile.has(item.file))byFile.set(item.file,[]);byFile.get(item.file).push(item);}
    let removed=0,configsRemoved=0,filesChanged=0;
    for(const [file,group] of byFile){
      const src=await ws.text(file),doc=FS.xml.parse(src),targets=[];
      for(const item of group){
        const n=doc.nodes[item.nodeId];
        if(!n||!/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name))continue;
        const a=n.attrs.find(x=>x.name==='filename');
        if(!a||a.value!==item.ref)continue;
        // Remove the complete selectable configuration, not just the wheel node.
        // The game builds its shop options from wheelConfiguration entries.
        let target=n;
        for(let q=n.parent;q;q=q.parent){
          if(/^wheelConfiguration$/i.test(q.name)){target=q;break;}
        }
        if(!Number.isInteger(target.start)||!Number.isInteger(target.end)||target.start<0||target.end<=target.start||target.end>src.length)continue;
        targets.push({node:target,wheel:n});
      }
      const uniqueConfigs=[...new Map(targets.map(x=>[x.node.id,x.node])).values()];
      if(!uniqueConfigs.length)continue;
      const ranges=uniqueConfigs.map(n=>({start:n.start,end:n.end})).sort((a,b)=>a.start-b.start);
      const merged=[];
      for(const range of ranges){
        const last=merged[merged.length-1];
        if(last&&range.start<=last.end)last.end=Math.max(last.end,range.end);
        else merged.push({...range});
      }
      let out=src;
      for(const range of merged.sort((a,b)=>b.start-a.start))out=out.slice(0,range.start)+out.slice(range.end);
      // Parse before writing: malformed XML is never saved to the workspace.
      FS.xml.parse(out);
      ws.write(file,out);
      removed+=targets.length;
      configsRemoved+=uniqueConfigs.length;
      filesChanged++;
    }
    if(!removed)throw new Error('Nenhuma configuração de roda foi removida. Analise o mod novamente.');
    return {removed,configsRemoved,files:filesChanged};
  }
  async function recolorMaterial(ws,item,hex){
    if(!/^#[0-9a-f]{6}$/i.test(hex))throw new Error('Cor inválida.');
    const src=await ws.text(item.file),doc=FS.xml.parse(src),n=doc.nodes[item.id];
    if(!n||!/^material$/i.test(n.name))throw new Error('Material não encontrado; analise o mod novamente.');
    const a=n.attrs.find(x=>x.name===item.attr);if(!a)throw new Error('Parâmetro de cor não encontrado.');
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const parts=a.value.trim().split(/\s+/);
    const value=(parts.length>=4?[...rgb,parts[3]]:rgb).join(' ');
    ws.write(item.file,FS.xml.apply(src,[{id:item.id,attr:item.attr,value}]));
    return {file:item.file,material:item.material,color:value};
  }
  FS.smartEditor={inspect:inspectCustom,removeWheel,removeWheels,recolorMaterial};

  FS.directoryFixer={analyze,apply};
})(globalThis.FS=globalThis.FS||{});
