importScripts('/converter/texturas/src/bptc.js','/converter/texturas/src/dds.js','/converter/texturas/src/astc.js','/converter/texturas/src/image.js','/converter/texturas/src/pipeline.js','/converter/texturas/src/mod.js');
(function(G){'use strict';const FS=G.FSConv||(G.FSConv={});
const norm=v=>String(v||'').replace(/\\/g,'/').replace(/^\/+/, '').split('/').reduce((a,p)=>{if(!p||p==='.')return a;if(p==='..')a.pop();else a.push(p);return a;},[]).join('/').toLowerCase();
async function keepModDescImagesPNG(sourceFiles,convertedFiles,report){
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8'),done=new Set();
 const descriptors=sourceFiles.filter(f=>(/(^|\/)moddesc\.xml$/i).test(f.name));
 for(const desc of descriptors){
  const root=desc.name.includes('/')?desc.name.slice(0,desc.name.lastIndexOf('/')+1):'';
  const target=convertedFiles.find(f=>norm(f.name)===norm(desc.name));if(!target)continue;
  const originalXml=decoder.decode(desc.data),refs=[...originalXml.matchAll(/(<(iconFilename|image)\b[^>]*>\s*)([^<]+?)(\s*<\/\2>)/gi)];
  const replacements=new Map();
  for(const match of refs){
   const ref=match[3].trim();if(!ref||ref.startsWith('$')||/^https?:/i.test(ref))continue;
   const source=sourceFiles.find(f=>norm(f.name)===norm(root+ref));
   if(!source)throw new Error('Imagem declarada no modDesc não encontrada: '+ref);
   const outputRef=ref.replace(/\.(?:dds|astc?|jpe?g|webp|bmp|tga)$/i,'.png');
   const outputPath=source.name.replace(/\.[^.\/\\]*$/,'')+'.png';
   if(!done.has(norm(outputPath))){
    try{
     const converted=await FS.convertTexture(source.data,source.name,{format:'png',scale:1});
     const image=converted.outputs.find(x=>/\.png$/i.test(x.name));if(!image)throw new Error('PNG não foi gerado.');
     const ix=convertedFiles.findIndex(f=>norm(f.name)===norm(outputPath));if(ix>=0)convertedFiles.splice(ix,1);
     convertedFiles.push({name:image.name,data:image.data});done.add(norm(outputPath));
    }catch(error){throw new Error('Imagem do modDesc não pôde ser convertida para PNG ('+ref+'): '+error.message);}
   }
   replacements.set(norm(root+ref).replace(/\.[^.\/\\]*$/,''),outputRef);
   if(outputRef!==ref)report.references++;
  }
  const outputXml=decoder.decode(target.data).replace(/(<(iconFilename|image)\b[^>]*>\s*)([^<]+?)(\s*<\/\2>)/gi,(all,open,tag,value,close)=>{
   const key=norm(root+value.trim()).replace(/\.[^.\/\\]*$/,'');
   const replacement=replacements.get(key);return replacement?open+replacement+close:all;
  });
  target.data=encoder.encode(outputXml);
 }
}
async function convertFiles(files,format,options){
 const kind=String(format||'png').toLowerCase()==='ast'?'ast':'png';
 const opts=Object.assign({format:kind,references:'auto',convertPNG:true,parallel:1,scale:1},options||{});
 const result=await FS.convertMod(files,opts);
 if(result.report.errors.length){const first=result.report.errors[0];throw new Error('Falha ao converter '+result.report.errors.length+' textura(s). '+first.name+': '+first.message);}
 if(opts.iconAsPng!==false&&kind==='ast')await keepModDescImagesPNG(files,result.files,result.report);
 const failedByName=new Map(result.report.errors.map(x=>[norm(x.name),x]));
 const textureByName=new Map(result.report.textures.map(x=>[norm(x.name),x]));
 const fileResults=files.filter(f=>/\.(dds|ast|astc|png|jpe?g|webp|bmp|tga)$/i.test(f.name)).map(source=>{
  const key=norm(source.name),texture=textureByName.get(key),failure=failedByName.get(key);
  const outputs=(texture?.outputs||[]).map(output=>({path:output.name,format:(output.name.split('.').pop()||'').toLowerCase(),success:true,bytes:output.data?.byteLength??output.data?.length??null}));
  return{source:source.name,destination:outputs.length===1?outputs[0].path:null,sourceFormat:(source.name.split('.').pop()||'').toLowerCase(),targetFormat:kind,status:failure?'failed':texture?'success':'skipped',success:!!texture&&!failure,outputs,error:failure?.message||null};
 });
 return{files:result.files,report:result.report,fileResults,converted:result.report.textures.length,failed:result.report.errors.length,refs:result.report.references,
 logs:[...result.report.warnings.map(x=>'AVISO: '+x),...result.report.errors.map(x=>'ERRO: '+x.name+' — '+x.message)]};
}
async function convertArchive(buffer,format,options){
 const files=await FS.readZip(buffer instanceof Uint8Array?buffer:new Uint8Array(buffer));
 const result=await convertFiles(files,format,options);result.zip=await FS.writeZip(result.files);return result;
}
Object.assign(FS,{convertFiles,convertArchive});
})(self);