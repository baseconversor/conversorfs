importScripts('/converter/texturas/src/bptc.js','/converter/texturas/src/dds.js','/converter/texturas/src/astc.js','/converter/texturas/src/image.js','/converter/texturas/src/pipeline.js','/converter/texturas/src/mod.js');
(function(G){'use strict';const FS=G.FSConv||(G.FSConv={});
const norm=v=>String(v||'').replace(/\\/g,'/').replace(/^\/+/, '').split('/').reduce((a,p)=>{if(!p||p==='.')return a;if(p==='..')a.pop();else a.push(p);return a;},[]).join('/').toLowerCase();
async function keepModDescImagesPNG(sourceFiles,convertedFiles,report){
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8');
 const descriptors=sourceFiles.filter(f=>(/(^|\/)moddesc\.xml$/i).test(f.name));
 const done=new Set();
 for(const desc of descriptors){
  const root=desc.name.includes('/')?desc.name.slice(0,desc.name.lastIndexOf('/')+1):'';
  const target=convertedFiles.find(f=>norm(f.name)===norm(desc.name));
  if(!target)continue;
  let xml=decoder.decode(target.data);
  const pattern=/(<(?:iconFilename|image)\b[^>]*>\s*)([^<]+?)(\s*<\/(?:iconFilename|image)>)/gi;
  const refs=[...xml.matchAll(pattern)];
  for(const match of refs){
   const ref=match[2].trim();
   if(!ref||ref.startsWith('$')||/^https?:/i.test(ref))continue;
   const sourcePath=norm(root+ref);
   const source=sourceFiles.find(f=>norm(f.name)===sourcePath);
   if(!source){report.warnings.push('Imagem declarada no modDesc não encontrada: '+ref);continue;}
   const outputRef=ref.replace(/\.(?:dds|astc?|jpe?g|webp|bmp)$/i,'.png');
   const outputPath=source.name.replace(/\.[^.\/\\]*$/,'')+'.png';
   if(!done.has(norm(outputPath))){
    try{
     const converted=await FS.convertTexture(source.data,source.name,{format:'png',scale:1});
     const image=converted.outputs.find(x=>/\.png$/i.test(x.name));
     if(!image)throw new Error('PNG não foi gerado.');
     const ix=convertedFiles.findIndex(f=>norm(f.name)===norm(outputPath));
     if(ix>=0)convertedFiles.splice(ix,1);
     convertedFiles.push({name:image.name,data:image.data});
     done.add(norm(outputPath));
    }catch(error){
     report.warnings.push('Imagem do modDesc não pôde ser convertida para PNG ('+ref+'): '+error.message);
     continue;
    }
   }
   xml=xml.replace(match[0],match[1]+outputRef+match[3]);
   report.references++;
  }
  target.data=encoder.encode(xml);
 }
}
async function convertFiles(files,format,options){
 const kind=String(format||'png').toLowerCase()==='ast'?'ast':'png';
 const opts=Object.assign({format:kind,references:'auto',convertPNG:kind==='ast',parallel:1,scale:1},options||{});
 const result=await FS.convertMod(files,opts);
 if(opts.iconAsPng!==false)await keepModDescImagesPNG(files,result.files,result.report);
 return{files:result.files,report:result.report,converted:result.report.textures.length,failed:result.report.errors.length,refs:result.report.references,
 logs:[...result.report.warnings.map(x=>'AVISO: '+x),...result.report.errors.map(x=>'ERRO: '+x.name+' — '+x.message)]};
}
async function convertArchive(buffer,format,options){
 const files=await FS.readZip(buffer instanceof Uint8Array?buffer:new Uint8Array(buffer));
 const result=await convertFiles(files,format,options);result.zip=await FS.writeZip(result.files);return result;
}
Object.assign(FS,{convertFiles,convertArchive});
})(self);