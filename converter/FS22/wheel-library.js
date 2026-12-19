/* Biblioteca automática de rodas do Conversor FS22. */
(function () {
  'use strict';
  const BUCKET='biblioteca-rodas', ROOT='wheels', DEST='rodaconversorfs';
  const WHEEL_REF=/\$data[s]?\/[^"'<> \t\r\n]*wheels?\/[^"'<> \t\r\n]+?\.xml/gi;
  let cachedIndex=null;
  const norm=p=>String(p||'').replace(/\\/g,'/').replace(/\/+/g,'/').replace(/^\/+/,'');
  const base=p=>norm(p).split('/').pop().toLowerCase();
  const dir=p=>{const n=norm(p),i=n.lastIndexOf('/');return i<0?'':n.slice(0,i);};
  const join=(a,b)=>{const s=[];for(const q of (norm(a)+'/'+norm(b)).split('/')){if(!q||q==='.')continue;if(q==='..'){if(!s.length)return null;s.pop();}else s.push(q);}return s.join('/');};
  function relative(from,to){const a=norm(from).split('/').filter(Boolean),b=norm(to).split('/').filter(Boolean);while(a.length&&b.length&&a[0].toLowerCase()===b[0].toLowerCase()){a.shift();b.shift();}return [...a.map(()=> '..'),...b].join('/')||'.';}
  async function listLibrary(client){
    if(cachedIndex)return cachedIndex;
    const files=[],storage=client.storage.from(BUCKET);
    async function walk(folder){
      let offset=0;
      while(true){
        const {data,error}=await storage.list(folder,{limit:1000,offset,sortBy:{column:'name',order:'asc'}});
        if(error)throw new Error('Não foi possível consultar a biblioteca de rodas: '+error.message);
        if(!data||!data.length)break;
        for(const item of data){if(item.id===null)await walk(folder+'/'+item.name);else files.push(norm(folder+'/'+item.name));}
        if(data.length<1000)break;offset+=data.length;
      }
    }
    await walk(ROOT);
    cachedIndex={files,byLower:new Map(),byBase:new Map()};
    for(const p of files){cachedIndex.byLower.set(p.toLowerCase(),p);const k=base(p),a=cachedIndex.byBase.get(k)||[];a.push(p);cachedIndex.byBase.set(k,a);}
    return cachedIndex;
  }
  function choose(raw,index){
    const clean=norm(String(raw||'').replace(/^\$data[s]?\//i,''));
    const direct=index.byLower.get(clean.toLowerCase())||index.byLower.get((ROOT+'/'+clean).toLowerCase());
    if(direct)return direct;
    const candidates=index.byBase.get(base(clean))||[];
    if(candidates.length===1)return candidates[0];
    if(!candidates.length)return null;
    const tokens=clean.toLowerCase().split('/').filter(x=>x&&x!=='$data'&&x!=='shared'&&x!=='wheels');
    const scores=candidates.map(path=>({path,score:tokens.reduce((n,t)=>n+(t.length>2&&path.toLowerCase().includes(t)?1:0),0)})).sort((a,b)=>b.score-a.score);
    return scores.length===1||scores[0].score>scores[1].score?scores[0].path:null;
  }
  function refs(text){
    const out=new Set(),re=/(?:\$data[s]?\/|\.\.?\/)?[^"'<> \s=]+?\.(?:dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|i3d|xml|gdm|gls|anim|cache)/gi;
    for(const m of String(text).matchAll(re))out.add(m[0]);return [...out];
  }
  async function apply(zip,report,client){
    const rep=Array.isArray(report)?report:[],add=(level,msg)=>rep.push([level,msg]);
    if(!client||!client.storage){add('warn','Biblioteca de rodas: sessão indisponível; rodas $data mantidas sem substituição.');return {found:0,missing:0};}
    const index=await listLibrary(client),names=Object.keys(zip.files).filter(n=>!zip.files[n].dir),xmls=names.filter(n=>/\.(?:xml|i3d)$/i.test(n)),requests=[];
    for(const name of xmls){const t=await zip.file(name).async('string');for(const m of t.matchAll(WHEEL_REF))requests.push({from:name,raw:m[0]});}
    const unique=new Map();for(const r of requests)if(!unique.has(r.raw.toLowerCase()))unique.set(r.raw.toLowerCase(),r);
    if(!unique.size)return {found:0,missing:0};
    const roots=[],missing=[];
    for(const r of unique.values()){const p=choose(r.raw,index);if(p)roots.push({source:p,request:r.raw});else missing.push(r.raw);}
    if(!roots.length){add('warn','Biblioteca de rodas: '+missing.length+' referência(s) $data sem correspondência; conversão continuou sem substituir essas rodas.');return {found:0,missing:missing.length};}
    const copied=new Map(),queue=roots.map(x=>x.source),rootMap=new Map(roots.map(x=>[x.request.toLowerCase(),x.source])),storage=client.storage.from(BUCKET);
    while(queue.length){
      const source=queue.shift();if(copied.has(source.toLowerCase()))continue;
      const {data,error}=await storage.download(source);
      if(error||!data){add('warn','Biblioteca: falha ao baixar '+source+': '+(error?.message||'arquivo vazio'));continue;}
      const ext=source.split('.').pop().toLowerCase();let text=null;
      if(ext==='xml'||ext==='i3d'){
        text=await data.text();
        for(const ref of refs(text)){if(/^[a-z]+:\/\//i.test(ref))continue;let dep=null;if(/^\$data[s]?\//i.test(ref)&&/wheels?\//i.test(ref))dep=choose(ref,index);else{const direct=join(dir(source),ref);dep=direct&&index.byLower.get(direct.toLowerCase());if(!dep)dep=choose(ref,index);}if(dep&&!copied.has(dep.toLowerCase()))queue.push(dep);}
      }
      copied.set(source.toLowerCase(),{source,blob:data,text});
    }
    const sourceToDest=new Map();for(const item of copied.values())sourceToDest.set(item.source.toLowerCase(),DEST+'/'+item.source.slice(ROOT.length).replace(/^\/+/,''));
    const resolve=(raw,source)=>{let target=null;if(/^\$data[s]?\//i.test(raw)&&/wheels?\//i.test(raw)){const found=choose(raw,index);target=found&&sourceToDest.get(found.toLowerCase());}else{const direct=join(dir(source),raw);target=direct&&sourceToDest.get((index.byLower.get(direct.toLowerCase())||'').toLowerCase());if(!target){const found=choose(raw,index);target=found&&sourceToDest.get(found.toLowerCase());}}return target||null;};
    for(const item of copied.values()){
      const destination=sourceToDest.get(item.source.toLowerCase());let payload=item.blob;
      if(item.text!==null)payload=item.text.replace(/(?:\$data[s]?\/|\.\.?\/)?[^"'<> \s=]+?\.(?:dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|i3d|xml|gdm|gls|anim|cache)/gi,(raw)=>{if(/^[a-z]+:\/\//i.test(raw))return raw;const target=resolve(raw,item.source);return target?relative(dir(destination),target):raw;});
      zip.file(destination,payload);
    }
    for(const name of xmls){
      let text=await zip.file(name).async('string');
      text=text.replace(WHEEL_REF,raw=>{const source=rootMap.get(raw.toLowerCase()),destination=source&&sourceToDest.get(source.toLowerCase());return destination?relative(dir(name),destination):raw;});
      zip.file(name,text);
    }
    add('ok','Biblioteca de rodas: '+roots.length+' roda(s) localizada(s); '+copied.size+' arquivo(s), incluindo dependências e texturas, copiados para '+DEST+'/.');
    if(missing.length)add('warn','Biblioteca de rodas: '+missing.length+' referência(s) sem correspondência segura foram mantidas.');
    return {found:roots.length,missing:missing.length,copied:copied.size};
  }
  window.FS22WheelLibrary={apply:apply};
})();