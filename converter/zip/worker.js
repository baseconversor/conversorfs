/* Conversor ZIP FS19→FS20; texturas delegadas ao motor central. */
importScripts('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js','/converter/shared/texture-engine.js');
const enc=new TextEncoder(),dec=new TextDecoder('utf-8');let log=[];
const say=m=>log.push(String(m));
const progress=(label,value)=>self.postMessage({type:'progress',label,value});
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
async function processZip(buffer,name,format){
 let zip=await JSZip.loadAsync(buffer,{createFolders:false});const files=new Map(),original=[];
 zip.forEach((p,f)=>{if(!f.dir&&!/^__MACOSX\//.test(p)&&!/\.(DS_Store|swatch|psd|tmp)$/i.test(p)&&!/Thumbs\.db$/i.test(p))original.push(p)});
 let top=''; if(!original.includes('modDesc.xml')){const roots=new Set(original.map(p=>p.split('/')[0]));if(roots.size===1&&original.every(p=>p.includes('/')))top=[...roots][0]+'/';}

 for(let i=0;i<original.length;i++){const p=original[i],f=zip.file(p);if(f)files.set(p,await f.async('uint8array'));if(i%4===3)await new Promise(r=>setTimeout(r,0));}
 zip=null;await new Promise(r=>setTimeout(r,0));const originalHashes=new Map();for(const [p,d] of files){let h=2166136261;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619);originalHashes.set(p,h>>>0);}
 // Localiza o modDesc original para a análise da lista de itens da loja.
 const modDescPath=files.has('modDesc.xml')?'modDesc.xml':(top?top+'modDesc.xml':null);
 const modRoot=modDescPath&&modDescPath.includes('/')?modDescPath.slice(0,modDescPath.lastIndexOf('/')+1):'';
 const changed=new Set();let removedFiles=[];let wav=0,xmlFix=0,textureResult=null;
 progress('Analisando arquivos ZIP…',.08);
 for(const [p,d] of files){if(!/\.xml$/i.test(p))continue;let s=dec.decode(d),old=s;
  s=s.replace(/(\bfile=")([^"$][^"]*)\.wav"/g,(m,a,b)=>files.has(b+'.ogg')?(wav++,a+b+'.ogg"'):m);
  const m=s.match(/(<\/([A-Za-z0-9_]+)>)\s*<\/\2>\s*$/);if(m){const q=m[2],op=(s.match(new RegExp('<'+q+'[\\s>/]','g'))||[]).length,cl=(s.match(new RegExp('</'+q+'>','g'))||[]).length;if(cl===op+1){s=s.replace(/(<\/([A-Za-z0-9_]+)>)\s*<\/\2>\s*$/,'$1');xmlFix++;}}
  if(s!==old){files.set(p,enc.encode(s));changed.add(p);}}
 if(wav)say('• '+wav+' referência(s) WAV ajustadas para OGG');if(xmlFix)say('• '+xmlFix+' XML(s) com fechamento duplicado corrigido');

 if(format==='png'||format==='ast'){
  progress(format==='png'?'Convertendo texturas pelo motor compartilhado para PNG…':'Convertendo texturas pelo motor compartilhado para AST…',.18);
  textureResult=await FSConv.convertFiles([...files].map(([name,data])=>({name,data})),format,{
   scale:format === 'ast' ? 0.5 : 1,iconAsPng:true,
   onProgress:(done,total,file)=>progress('Texturas: '+done+'/'+total+' — '+file,.18+(total?done/total*.42:0))
  });
  if(textureResult.failed>0){
   const first=textureResult.report.errors[0];
   throw new Error('Conversão de texturas interrompida: '+textureResult.failed+' arquivo(s) falharam. '+(first?first.name+': '+first.message:'Verifique os arquivos de textura.')+' Nenhum ZIP será entregue com conversão incompleta.');
  }
  files.clear();for(const file of textureResult.files)files.set(file.name,file.data);
  changed.clear();
  for(const [path,data] of files){let hash=2166136261;for(let i=0;i<data.length;i++)hash=Math.imul(hash^data[i],16777619);if(!originalHashes.has(path)||originalHashes.get(path)!==(hash>>>0))changed.add(path);}
  removedFiles=original.filter(path=>!files.has(path));removedFiles.forEach(path=>changed.add(path));
  say('• Motor compartilhado '+format.toUpperCase()+': '+textureResult.converted+' textura(s) convertida(s), '+textureResult.failed+' falha(s), '+textureResult.refs+' referência(s) atualizada(s)');
  textureResult.logs.slice(0,100).forEach(say);
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 progress('Analisando veículos e loja…',.68);
 const mapFiles=original.filter(p=>/(^|\/)(map|map01|map02)\.(i3d|xml)$/i.test(p)||/(^|\/)maps?\//i.test(p)||/(^|\/)(defaultItems|farmlands|densityMap|mapUS|mapDE)\.xml$/i.test(p));
 const isMap=mapFiles.length>0;
 const vehicles=[...files].filter(([p,d])=>/\.xml$/i.test(p)&&!/^modDesc\.xml$/i.test(p)&&/<vehicle[\s>]/i.test(dec.decode(d))&&/<storeData>/i.test(dec.decode(d))).map(x=>x[0]).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 const implement=/trailer|plow|cultivator|sowingMachine|sprayer|spreader|mower|baler|tedder|windrower|forageWagon|mixerWagon|manure|fertilizer|cutter|header|frontloader|shovel|roller|weeder|augerWagon|bale|loader|implement/i;
 let type='Conteúdo não identificado';if(isMap&&vehicles.length)type='Pacote de mapa e veículos';else if(isMap)type='Mapa';else if(vehicles.length>1)type='Pacote de mods';else if(vehicles.length===1){const s=dec.decode(files.get(vehicles[0])),m=s.match(/<vehicle[^>]*\btype="([^"]+)"/);type=m&&implement.test(m[1])?'Implemento':'Veículo';}
 const nameRx=/(<storeData>\s*<(?:name|n)>\s*(?:<en>)?)([^<]+)/;const counts={};for(const p of vehicles){const m=dec.decode(files.get(p)).match(nameRx);if(m){const k=m[2].trim();counts[k]=(counts[k]||0)+1;}}
 let dup=0;for(const p of vehicles){const s=dec.decode(files.get(p)),m=s.match(nameRx);if(m&&counts[m[2].trim()]>1){dup++;files.set(p,enc.encode(s.replace(nameRx,(x,a,t)=>a+t.trim()+' ['+p.replace(/\.xml$/i,'')+']')));}}
 if(dup)say('• '+dup+' nomes repetidos ajustados para diferenciar itens da loja');
 let md=modDescPath&&files.has(modDescPath)?dec.decode(files.get(modDescPath)):null;
 if(md){
  const beforeDesc=md;
  if(/<modDesc\b[^>]*\bdescVersion\s*=\s*["'][^"']+["']/i.test(md))
   md=md.replace(/(<modDesc\b[^>]*\bdescVersion\s*=\s*["'])[^"']+(["'])/i,'$153$2');
  else md=md.replace(/<modDesc\b/i,'<modDesc descVersion="53"');
  if(md!==beforeDesc){files.set(modDescPath,enc.encode(md));changed.add(modDescPath);say('• modDesc.xml: descVersion ajustado para 53 (FS20)');}
 }
 const storeItems=vehicles.map(p=>'<storeItem xmlFilename="'+(p.startsWith(modRoot)?p.slice(modRoot.length):p)+'"/>').join('\n        ');
 if(md){const block='<storeItems>\n        '+storeItems+'\n    </storeItems>';if(/<storeItems>[\s\S]*?<\/storeItems>/i.test(md))md=md.replace(/<storeItems>[\s\S]*?<\/storeItems>/i,block);else if(!isMap){md=md.replace(/<\/modDesc>/i,'    '+block+'\n</modDesc>');}files.set(modDescPath,enc.encode(md));say('• modDesc.xml: lista de itens da loja sincronizada');}
 else if(vehicles.length&&!isMap){const base=name.replace(/\.zip$/i,'').replace(/^FS19_|^FS20_/i,'');const title=esc(base);md='<?xml version="1.0" encoding="utf-8"?>\n<modDesc descVersion="53">\n <author>Desconhecido</author>\n <version>1.0.0.0</version>\n <title><en>'+title+'</en></title>\n <description><en>'+title+'</en></description>\n <storeItems>\n        '+storeItems+'\n </storeItems>\n</modDesc>';files.set((top||'')+'modDesc.xml',enc.encode(md));say('• modDesc.xml criado com '+vehicles.length+' item(ns)');}
 if(md&&/extraSourceFiles|<specializations>|<vehicleTypes>/.test(md)||[...files.keys()].some(p=>/\.lua$/i.test(p)))say('⚠ O mod contém scripts Lua/especializações; pode exigir adaptação manual.');
  const remainingDDS=[...files.keys()].filter(p=>/\.dds$/i.test(p));if(remainingDDS.length){const sample=remainingDDS.slice(0,8).join(', ');throw new Error('A conversão foi interrompida: ainda existem '+remainingDDS.length+' arquivo(s) DDS no pacote ('+sample+'). Nenhum ZIP será entregue com imagens DDS pendentes.');}
 const missing=new Set();const exists=p=>files.has(p)||files.has(p.replace(/\.(png|dds)$/i,'.ast'))||files.has(p.replace(/\.ast$/i,'.png'))||files.has(p.replace(/\.wav$/i,'.ogg'));
 for(const [p,d] of files){if(!/\.(xml|i3d)$/i.test(p))continue;const s=dec.decode(d),dir=/\.i3d$/i.test(p)&&p.includes('/')?p.slice(0,p.lastIndexOf('/')+1):'';for(const m of s.matchAll(/(?:filename|Filename|xmlFilename|iconFilename|externalShapesFile|externalSoundFile|file)="([^"]+)"|<(?:filename|image)>([^<]+)</g)){const r=(m[1]||m[2]).trim();if(!r||r==='-'||r[0]==='$')continue;const st=[];for(const x of (dir+r).split('/')){if(x==='..')st.pop();else if(x!=='.')st.push(x);}if(!exists(st.join('/')))missing.add(r);}}
 if(missing.size)say('⚠ '+missing.size+' referência(s) de arquivo não encontradas (ex.: '+[...missing].slice(0,4).join(', ')+')');
 const extensions={};original.forEach(p=>{const e=(p.split('.').pop()||'sem extensão').toLowerCase();extensions[e]=(extensions[e]||0)+1;});
 progress('Compactando pacote final…',.88);
 let output=new JSZip();for(const [p,d] of files)output.file(p,d,{compression:/\.(png|ast|ogg|jpg|jpeg|webp|mp3|mp4|zip|gz|7z|rar)$/i.test(p)?'STORE':'DEFLATE'});
 const cleanBase=String(name||'MOD').replace(/\.zip$/i,'').replace(/(^|[-_\s])FS(?:19|20|22|25)(?:[-_\s]|$)/gi,'$1').replace(/^(?:ZIP|APK)_/i,'').replace(/_CONVERSORFS$/i,'').replace(/_FSCONVERT$/i,'').replace(/^[\s_-]+|[\s_-]+$/g,'');const mod=cleanBase.replace(/[^A-Za-z0-9_-]/g,'_')||'MOD';const outName='ZIP_'+mod+'_CONVERSORFS.zip';
 const data=await output.generateAsync({type:'uint8array',compression:'DEFLATE',streamFiles:true},meta=>{const pct=Number(meta&&meta.percent)||0;progress('Compactando pacote final… '+Math.round(pct)+'%',.88+(pct/100)*.11);});
  progress('Finalizando pacote convertido…',.995);
 output=null; files.clear(); await new Promise(r=>setTimeout(r,0));
 const warnings=log.filter(s=>s.startsWith('⚠')).map(s=>s.slice(1).trim());const analysis={type,totalFiles:original.length,totalVehicles:vehicles.length,totalMaps:mapFiles.length,changedFiles:[...changed],removedFiles,files:original,extensions,warnings,operations:log.filter(s=>!s.startsWith('⚠')),remainingDDS,textureResults:textureResult?.fileResults||[],textureTargetFormat:format};
 return {name:outName,data,log,analysis,engine:format};
}
self.onmessage=async event=>{const m=event.data||{};if(m.type!=='convert')return;log=[];try{const result=await processZip(m.buffer,m.name,m.format);self.postMessage({type:'done',result},[result.data.buffer]);}catch(error){self.postMessage({type:'error',message:error&&error.message?error.message:String(error)});}};
