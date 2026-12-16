/* DIRECTORY FIXER: corrige referências locais quebradas sem mover, renomear ou apagar arquivos. */
(function(FS){
  const REF=/\\.(i3d|xml|dds|png|jpe?g|ast|ogg|wav|lua|shapes|gls)$/i;
  const clean=s=>String(s||'').trim().replace(/\\\\/g,'/');
  const rel=(fromDir,target)=>{
    const a=fromDir?fromDir.split('/').filter(Boolean):[], b=target.split('/').filter(Boolean);let i=0;
    while(i<a.length&&i<b.length&&a[i].toLowerCase()===b[i].toLowerCase())i++;
    return [...Array(a.length-i).fill('..'),...b.slice(i)].join('/')||FS.zip.basename(target);
  };
  function indexFiles(paths){
    const byBase=new Map(), byStem=new Map();
    for(const p of paths){const b=FS.zip.basename(p).toLowerCase(),s=p.replace(/\\.[^.]+$/,'').toLowerCase();
      if(!byBase.has(b))byBase.set(b,[]);byBase.get(b).push(p);
      if(!byStem.has(s))byStem.set(s,[]);byStem.get(s).push(p);
    }return {byBase,byStem};
  }
  function wheelSizeFromName(ref){
    const m=FS.zip.basename(ref).match(/^(\\d{3})_(\\d{2})R(\\d{2})_(\\d)$/i);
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
    const best=ranked[0],next=ranked[1];
    if(best.score>0.85||(next&&next.score-best.score<0.18))return {status:'ambiguo',candidates:ranked.map(w=>w.path)};
    return {status:'corrigivel',path:best.path,reason:'Medidas do pneu compatíveis (raio e largura)',match:{requested:wanted,found:{radius:best.radius,width:best.width},score:Number(best.score.toFixed(3))}};
  }
  function findTarget(ref,from,paths,lower,idx,wheelFiles,isWheelRef){
    const raw=clean(ref);if(!raw||raw.startsWith('$')||raw.includes('://'))return {status:'externo'};
    const r=FS.scanner.resolve(paths,lower,raw,['',FS.zip.dirname(from)]);
    if(r.status==='ok')return {status:'ok',path:r.path};
    if(r.status==='caixa')return {status:'corrigivel',path:r.path,reason:'Maiúsculas/minúsculas'};
    if(r.status==='extensao')return {status:'corrigivel',path:r.path,reason:'Extensão diferente'};
    const base=FS.zip.basename(raw).toLowerCase(), exact=idx.byBase.get(base)||[];
    if(exact.length===1)return {status:'corrigivel',path:exact[0],reason:'Arquivo localizado em outra pasta'};
    if(exact.length>1)return {status:'ambiguo',candidates:exact};
    if(isWheelRef){
      const wheelMatch=matchWheelBySize(raw,wheelFiles);
      if(wheelMatch)return wheelMatch;
      if(wheelFiles.length)return {status:'ambiguo',candidates:wheelFiles.map(w=>w.path),reason:'Referência de roda sem medidas suficientes para escolher com segurança'};
    }
    if(/\\.(dds|png|jpe?g|ast)$/i.test(raw)){
      const stem=raw.replace(/\\.[^.]+$/,'').toLowerCase(), alts=idx.byStem.get(stem)||[];
      const compatible=alts.filter(p=>/\\.(dds|png|jpe?g|ast)$/i.test(p));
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
            if(n.text!==null&&REF.test(n.text.trim())&&!/[\\n<]/.test(n.text.trim()))refs.push({text:true,value:n.text.trim(),node:n});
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
  FS.directoryFixer={analyze,apply};
})(globalThis.FS=globalThis.FS||{});
