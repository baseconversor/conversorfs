/* DIRECTORY FIXER: corrige referências locais quebradas sem mover, renomear ou apagar arquivos. */
(function(FS){
  // Detecta qualquer extensão de arquivo, inclusive formatos futuros ou específicos de mods.
  const REF=/\.[a-z][a-z0-9]{0,15}$/i;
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
            // I3D: inspeciona todos os atributos com extensão de arquivo,
            // não apenas File.filename e Shapes.externalShapesFile.
            for(const a of n.attrs)if(REF.test(a.value.trim()))refs.push({attr:a.name,value:a.value,node:n,shapes:/^externalShapesFile$/i.test(a.name)});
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
            wheels.push({file,ref:a.value,target:found||a.value,brand:(label||'personalizada').toLowerCase(),nodeId:n.id,tag:n.name,config:(()=>{for(let q=n.parent;q;q=q.parent)if(/^wheelConfiguration$/i.test(q.name))return FS.xml.attr(q,'name')||FS.xml.attr(q,'saveId')||'Configuração';return 'Configuração não identificada';})()});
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
    const allPaths=ws.list(), pathSet=new Set(allPaths.map(p=>p.toLowerCase()));
    const resolveLocal=(from,ref)=>{
      const raw=clean(ref);if(!raw||!REF.test(raw)||raw.startsWith('      const direct=normPath(FS.zip.dirname(from)+'/'+raw);
      if(pathSet.has(direct.toLowerCase()))return allPaths.find(p=>p.toLowerCase()===direct.toLowerCase());
      const normalized=normPath(raw);
      if(pathSet.has((normalized||'').toLowerCase()))return allPaths.find(p=>p.toLowerCase()===normalized.toLowerCase());
      const base=baseName(raw).toLowerCase(),matches=allPaths.filter(p=>baseName(p).toLowerCase()===base);
      return matches.length===1?matches[0]:null;
    };
    // Identifica os XMLs de rodas selecionados e todos os veículos que os carregam.
    const wheelXmls=new Set();
    for(const item of items){
      const target=item.target&&pathSet.has(item.target.toLowerCase())?allPaths.find(p=>p.toLowerCase()===item.target.toLowerCase()):resolveLocal(item.file,item.ref);
      if(target)wheelXmls.add(target);
    }
    if(!wheelXmls.size)throw new Error('Não foi possível localizar os XMLs das rodas selecionadas. Analise o mod novamente.');
    const affectedXmls=new Set();
    for(const file of allPaths){
      if(FS.zip.ext(file)!=='xml')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        if(doc.nodes.some(n=>/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name)&&wheelXmls.has(resolveLocal(file,FS.xml.attr(n,'filename')))))affectedXmls.add(file);
      }catch(_){}
    }
    // Coleta dependências locais dos XMLs/I3Ds das rodas (I3D, shapes e texturas).
    const assetSet=new Set(wheelXmls), queue=[...wheelXmls];
    while(queue.length){
      const file=queue.shift(),ext=FS.zip.ext(file);
      if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          if(!REF.test(a.value.trim()))continue;
          const dep=resolveLocal(file,a.value);
          if(dep&&!assetSet.has(dep)){assetSet.add(dep);queue.push(dep);}
        }
      }catch(_){}
    }
    // Retira os sistemas completos de rodas dos XMLs de veículo e seletores da loja.
    let configsRemoved=0,filesChanged=0;
    for(const file of affectedXmls){
      let src=await ws.text(file),doc=FS.xml.parse(src),ranges=[];
      for(const n of doc.nodes){
        if(/^wheels$/i.test(n.name)&&n.parent)ranges.push({start:n.start,end:n.end});
        if(/^configuration$/i.test(n.name)&&/^wheel$/i.test(FS.xml.attr(n,'name'))&&Number.isInteger(n.start)&&Number.isInteger(n.end))ranges.push({start:n.start,end:n.end});
      }
      // Também remove blocos wheelConfigurations fora do wrapper principal.
      for(const n of doc.nodes)if(/^wheelConfigurations$/i.test(n.name))ranges.push({start:n.start,end:n.end});
      ranges.sort((a,b)=>a.start-b.start);
      const merged=[];
      for(const r of ranges){const last=merged[merged.length-1];if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r});}
      for(const r of merged.sort((a,b)=>b.start-a.start))src=src.slice(0,r.start)+src.slice(r.end);
      // Remove atributos filename que ainda apontem para XMLs de rodas removidos
      // (por exemplo, referências indevidas em estados/luzes).
      for(const wheelPath of wheelXmls){
        const variants=[wheelPath,'./'+wheelPath].map(v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
        for(const v of variants)src=src.replace(new RegExp("\\s+filename=[\"']"+v+"[\"']","gi"),'');
      }
      FS.xml.parse(src);ws.write(file,src);filesChanged++;configsRemoved+=ranges.length;
    }
    // Não apaga dependências compartilhadas com arquivos que permanecerão no mod.
    const protectedAssets=new Set();
    for(const file of allPaths){
      if(assetSet.has(file)||affectedXmls.has(file)|| (FS.zip.ext(file)!=='xml'&&FS.zip.ext(file)!=='i3d'))continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          const dep=resolveLocal(file,a.value);
          if(dep&&assetSet.has(dep))protectedAssets.add(dep);
        }
      }catch(_){}
    }
    let filesDeleted=0;
    for(const file of assetSet){
      if(!protectedAssets.has(file)){ws.delete(file);filesDeleted++;}
    }
    if(!filesChanged&&!filesDeleted)throw new Error('Nenhuma configuração ou arquivo de roda pôde ser removido. Analise o mod novamente.');
    return {removed:items.length,configsRemoved,filesChanged,filesDeleted,protectedFiles:protectedAssets.size};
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
)||raw.includes('://'))return null;
      const direct=normPath(FS.zip.dirname(from)+'/'+raw);
      if(pathSet.has(direct.toLowerCase()))return allPaths.find(p=>p.toLowerCase()===direct.toLowerCase());
      const normalized=normPath(raw);
      if(pathSet.has((normalized||'').toLowerCase()))return allPaths.find(p=>p.toLowerCase()===normalized.toLowerCase());
      const base=baseName(raw).toLowerCase(),matches=allPaths.filter(p=>baseName(p).toLowerCase()===base);
      return matches.length===1?matches[0]:null;
    };
    // Identifica os XMLs de rodas selecionados e todos os veículos que os carregam.
    const wheelXmls=new Set();
    for(const item of items){
      const target=item.target&&pathSet.has(item.target.toLowerCase())?allPaths.find(p=>p.toLowerCase()===item.target.toLowerCase()):resolveLocal(item.file,item.ref);
      if(target)wheelXmls.add(target);
    }
    if(!wheelXmls.size)throw new Error('Não foi possível localizar os XMLs das rodas selecionadas. Analise o mod novamente.');
    const affectedXmls=new Set();
    for(const file of allPaths){
      if(FS.zip.ext(file)!=='xml')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        if(doc.nodes.some(n=>/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name)&&wheelXmls.has(resolveLocal(file,FS.xml.attr(n,'filename')))))affectedXmls.add(file);
      }catch(_){}
    }
    // Coleta dependências locais dos XMLs/I3Ds das rodas (I3D, shapes e texturas).
    const assetSet=new Set(wheelXmls), queue=[...wheelXmls];
    while(queue.length){
      const file=queue.shift(),ext=FS.zip.ext(file);
      if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          if(!REF.test(a.value.trim()))continue;
          const dep=resolveLocal(file,a.value);
          if(dep&&!assetSet.has(dep)){assetSet.add(dep);queue.push(dep);}
        }
      }catch(_){}
    }
    // Retira os sistemas completos de rodas dos XMLs de veículo e seletores da loja.
    let configsRemoved=0,filesChanged=0;
    for(const file of affectedXmls){
      let src=await ws.text(file),doc=FS.xml.parse(src),ranges=[];
      for(const n of doc.nodes){
        if(/^wheels$/i.test(n.name)&&n.parent)ranges.push({start:n.start,end:n.end});
        if(/^configuration$/i.test(n.name)&&/^wheel$/i.test(FS.xml.attr(n,'name'))&&Number.isInteger(n.start)&&Number.isInteger(n.end))ranges.push({start:n.start,end:n.end});
      }
      // Também remove blocos wheelConfigurations fora do wrapper principal.
      for(const n of doc.nodes)if(/^wheelConfigurations$/i.test(n.name))ranges.push({start:n.start,end:n.end});
      ranges.sort((a,b)=>a.start-b.start);
      const merged=[];
      for(const r of ranges){const last=merged[merged.length-1];if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r});}
      for(const r of merged.sort((a,b)=>b.start-a.start))src=src.slice(0,r.start)+src.slice(r.end);
      // Remove atributos filename que ainda apontem para XMLs de rodas removidos
      // (por exemplo, referências indevidas em estados/luzes).
      for(const wheelPath of wheelXmls){
        const variants=[wheelPath,'./'+wheelPath].map(v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
        for(const v of variants)src=src.replace(new RegExp("\\s+filename=[\\"']"+v+"[\\"']","gi"),'');
      }
      FS.xml.parse(src);ws.write(file,src);filesChanged++;configsRemoved+=ranges.length;
    }
    // Não apaga dependências compartilhadas com arquivos que permanecerão no mod.
    const protectedAssets=new Set();
    for(const file of allPaths){
      if(assetSet.has(file)||affectedXmls.has(file)|| (FS.zip.ext(file)!=='xml'&&FS.zip.ext(file)!=='i3d'))continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          const dep=resolveLocal(file,a.value);
          if(dep&&assetSet.has(dep))protectedAssets.add(dep);
        }
      }catch(_){}
    }
    let filesDeleted=0;
    for(const file of assetSet){
      if(!protectedAssets.has(file)){ws.delete(file);filesDeleted++;}
    }
    if(!filesChanged&&!filesDeleted)throw new Error('Nenhuma configuração ou arquivo de roda pôde ser removido. Analise o mod novamente.');
    return {removed:items.length,configsRemoved,filesChanged,filesDeleted,protectedFiles:protectedAssets.size};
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
)||raw.includes('://'))return null;
      const direct=normPath(FS.zip.dirname(from)+'/'+raw);
      if(pathSet.has(direct.toLowerCase()))return allPaths.find(p=>p.toLowerCase()===direct.toLowerCase());
      const normalized=normPath(raw);
      if(pathSet.has((normalized||'').toLowerCase()))return allPaths.find(p=>p.toLowerCase()===normalized.toLowerCase());
      const base=baseName(raw).toLowerCase(),matches=allPaths.filter(p=>baseName(p).toLowerCase()===base);
      return matches.length===1?matches[0]:null;
    };
    // Identifica os XMLs de rodas selecionados e todos os veículos que os carregam.
    const wheelXmls=new Set();
    for(const item of items){
      const target=item.target&&pathSet.has(item.target.toLowerCase())?allPaths.find(p=>p.toLowerCase()===item.target.toLowerCase()):resolveLocal(item.file,item.ref);
      if(target)wheelXmls.add(target);
    }
    if(!wheelXmls.size)throw new Error('Não foi possível localizar os XMLs das rodas selecionadas. Analise o mod novamente.');
    const affectedXmls=new Set();
    for(const file of allPaths){
      if(FS.zip.ext(file)!=='xml')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        if(doc.nodes.some(n=>/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name)&&wheelXmls.has(resolveLocal(file,FS.xml.attr(n,'filename')))))affectedXmls.add(file);
      }catch(_){}
    }
    // Coleta dependências locais dos XMLs/I3Ds das rodas (I3D, shapes e texturas).
    const assetSet=new Set(wheelXmls), queue=[...wheelXmls];
    while(queue.length){
      const file=queue.shift(),ext=FS.zip.ext(file);
      if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          if(!REF.test(a.value.trim()))continue;
          const dep=resolveLocal(file,a.value);
          if(dep&&!assetSet.has(dep)){assetSet.add(dep);queue.push(dep);}
        }
      }catch(_){}
    }
    // Retira os sistemas completos de rodas dos XMLs de veículo e seletores da loja.
    let configsRemoved=0,filesChanged=0;
    for(const file of affectedXmls){
      let src=await ws.text(file),doc=FS.xml.parse(src),ranges=[];
      for(const n of doc.nodes){
        if(/^wheels$/i.test(n.name)&&n.parent)ranges.push({start:n.start,end:n.end});
        if(/^configuration$/i.test(n.name)&&/^wheel$/i.test(FS.xml.attr(n,'name'))&&Number.isInteger(n.start)&&Number.isInteger(n.end))ranges.push({start:n.start,end:n.end});
      }
      // Também remove blocos wheelConfigurations fora do wrapper principal.
      for(const n of doc.nodes)if(/^wheelConfigurations$/i.test(n.name))ranges.push({start:n.start,end:n.end});
      ranges.sort((a,b)=>a.start-b.start);
      const merged=[];
      for(const r of ranges){const last=merged[merged.length-1];if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r});}
      for(const r of merged.sort((a,b)=>b.start-a.start))src=src.slice(0,r.start)+src.slice(r.end);
      // Remove atributos filename que ainda apontem para XMLs de rodas removidos
      // (por exemplo, referências indevidas em estados/luzes).
      for(const wheelPath of wheelXmls){
        const variants=[wheelPath,'./'+wheelPath].map(v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
        for(const v of variants)src=src.replace(new RegExp("\\s+filename=[\"']"+v+"[\"']","gi"),'');
      }
      FS.xml.parse(src);ws.write(file,src);filesChanged++;configsRemoved+=ranges.length;
    }
    // Não apaga dependências compartilhadas com arquivos que permanecerão no mod.
    const protectedAssets=new Set();
    for(const file of allPaths){
      if(assetSet.has(file)||affectedXmls.has(file)|| (FS.zip.ext(file)!=='xml'&&FS.zip.ext(file)!=='i3d'))continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          const dep=resolveLocal(file,a.value);
          if(dep&&assetSet.has(dep))protectedAssets.add(dep);
        }
      }catch(_){}
    }
    let filesDeleted=0;
    for(const file of assetSet){
      if(!protectedAssets.has(file)){ws.delete(file);filesDeleted++;}
    }
    if(!filesChanged&&!filesDeleted)throw new Error('Nenhuma configuração ou arquivo de roda pôde ser removido. Analise o mod novamente.');
    return {removed:items.length,configsRemoved,filesChanged,filesDeleted,protectedFiles:protectedAssets.size};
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
)||raw.includes('://'))return null;
      const direct=normPath(FS.zip.dirname(from)+'/'+raw);
      if(pathSet.has(direct.toLowerCase()))return allPaths.find(p=>p.toLowerCase()===direct.toLowerCase());
      const normalized=normPath(raw);
      if(pathSet.has((normalized||'').toLowerCase()))return allPaths.find(p=>p.toLowerCase()===normalized.toLowerCase());
      const base=baseName(raw).toLowerCase(),matches=allPaths.filter(p=>baseName(p).toLowerCase()===base);
      return matches.length===1?matches[0]:null;
    };
    // Identifica os XMLs de rodas selecionados e todos os veículos que os carregam.
    const wheelXmls=new Set();
    for(const item of items){
      const target=item.target&&pathSet.has(item.target.toLowerCase())?allPaths.find(p=>p.toLowerCase()===item.target.toLowerCase()):resolveLocal(item.file,item.ref);
      if(target)wheelXmls.add(target);
    }
    if(!wheelXmls.size)throw new Error('Não foi possível localizar os XMLs das rodas selecionadas. Analise o mod novamente.');
    const affectedXmls=new Set();
    for(const file of allPaths){
      if(FS.zip.ext(file)!=='xml')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        if(doc.nodes.some(n=>/^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i.test(n.name)&&wheelXmls.has(resolveLocal(file,FS.xml.attr(n,'filename')))))affectedXmls.add(file);
      }catch(_){}
    }
    // Coleta dependências locais dos XMLs/I3Ds das rodas (I3D, shapes e texturas).
    const assetSet=new Set(wheelXmls), queue=[...wheelXmls];
    while(queue.length){
      const file=queue.shift(),ext=FS.zip.ext(file);
      if(ext!=='xml'&&ext!=='i3d')continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          if(!REF.test(a.value.trim()))continue;
          const dep=resolveLocal(file,a.value);
          if(dep&&!assetSet.has(dep)){assetSet.add(dep);queue.push(dep);}
        }
      }catch(_){}
    }
    // Retira os sistemas completos de rodas dos XMLs de veículo e seletores da loja.
    let configsRemoved=0,filesChanged=0;
    for(const file of affectedXmls){
      let src=await ws.text(file),doc=FS.xml.parse(src),ranges=[];
      for(const n of doc.nodes){
        if(/^wheels$/i.test(n.name)&&n.parent)ranges.push({start:n.start,end:n.end});
        if(/^configuration$/i.test(n.name)&&/^wheel$/i.test(FS.xml.attr(n,'name'))&&Number.isInteger(n.start)&&Number.isInteger(n.end))ranges.push({start:n.start,end:n.end});
      }
      // Também remove blocos wheelConfigurations fora do wrapper principal.
      for(const n of doc.nodes)if(/^wheelConfigurations$/i.test(n.name))ranges.push({start:n.start,end:n.end});
      ranges.sort((a,b)=>a.start-b.start);
      const merged=[];
      for(const r of ranges){const last=merged[merged.length-1];if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r});}
      for(const r of merged.sort((a,b)=>b.start-a.start))src=src.slice(0,r.start)+src.slice(r.end);
      // Remove atributos filename que ainda apontem para XMLs de rodas removidos
      // (por exemplo, referências indevidas em estados/luzes).
      for(const wheelPath of wheelXmls){
        const variants=[wheelPath,'./'+wheelPath].map(v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
        for(const v of variants)src=src.replace(new RegExp("\\s+filename=[\\"']"+v+"[\\"']","gi"),'');
      }
      FS.xml.parse(src);ws.write(file,src);filesChanged++;configsRemoved+=ranges.length;
    }
    // Não apaga dependências compartilhadas com arquivos que permanecerão no mod.
    const protectedAssets=new Set();
    for(const file of allPaths){
      if(assetSet.has(file)||affectedXmls.has(file)|| (FS.zip.ext(file)!=='xml'&&FS.zip.ext(file)!=='i3d'))continue;
      try{
        const doc=FS.xml.parse(await ws.text(file));
        for(const n of doc.nodes)for(const a of n.attrs){
          const dep=resolveLocal(file,a.value);
          if(dep&&assetSet.has(dep))protectedAssets.add(dep);
        }
      }catch(_){}
    }
    let filesDeleted=0;
    for(const file of assetSet){
      if(!protectedAssets.has(file)){ws.delete(file);filesDeleted++;}
    }
    if(!filesChanged&&!filesDeleted)throw new Error('Nenhuma configuração ou arquivo de roda pôde ser removido. Analise o mod novamente.');
    return {removed:items.length,configsRemoved,filesChanged,filesDeleted,protectedFiles:protectedAssets.size};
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
