importScripts('/converter/texturas/src/bptc.js','/converter/texturas/src/dds.js','/converter/texturas/src/astc.js','/converter/texturas/src/image.js','/converter/texturas/src/pipeline.js','/converter/texturas/src/mod.js');
(function(G){'use strict';const FS=G.FSConv||(G.FSConv={});
const norm=v=>String(v||'').replace(/\\/g,'/').replace(/^\/+/, '').split('/').reduce((a,p)=>{if(!p||p==='.')return a;if(p==='..')a.pop();else a.push(p);return a;},[]).join('/').toLowerCase();
async function keepIconPNG(sourceFiles,convertedFiles,report){
 const desc=sourceFiles.find(f=>(/(^|\/)moddesc\.xml$/i).test(f.name));if(!desc)return;
 const xml=new TextDecoder('utf-8').decode(desc.data),m=xml.match(/(<iconFilename\b[^>]*>\s*)([^<]+?)(\s*<\/iconFilename>)/i);if(!m)return;
 const ref=m[2].trim();if(!ref||ref.startsWith('$')||/^https?:/i.test(ref))return;
 const root=desc.name.includes('/')?desc.name.slice(0,desc.name.lastIndexOf('/')+1):'';
 const source=sourceFiles.find(f=>norm(f.name)===norm(root+ref));if(!source){report.warnings.push('Ícone declarado no modDesc não encontrado: '+ref);return;}
 try{
  const result=await FS.convertTexture(source.data,source.name,{format:'png',scale:1});
  const icon=result.outputs.find(x=>/\.png$/i.test(x.name));if(!icon)throw new Error('PNG do ícone não foi gerado.');
  const ix=convertedFiles.findIndex(f=>norm(f.name)===norm(icon.name));if(ix>=0)convertedFiles.splice(ix,1);
  convertedFiles.push({name:icon.name,data:icon.data});
  const pngRef=ref.replace(/\.(?:dds|astc?|jpe?g|webp|bmp)$/i,'.png');
  const target=convertedFiles.find(f=>norm(f.name)===norm(desc.name));
  if(target){const text=new TextDecoder('utf-8').decode(target.data);target.data=new TextEncoder().encode(text.replace(/(<iconFilename\b[^>]*>\s*)[^<]+?(\s*<\/iconFilename>)/i,'$1'+pngRef+'$2'));}
  report.references++;
 }catch(error){report.warnings.push('Ícone não pôde ser convertido para PNG: '+error.message);}
}
async function convertFiles(files,format,options){
 const kind=String(format||'png').toLowerCase()==='ast'?'ast':'png';
 const opts=Object.assign({format:kind,references:'auto',convertPNG:kind==='ast',parallel:1,scale:1},options||{});
 const result=await FS.convertMod(files,opts);
 if(opts.iconAsPng!==false&&kind==='ast')await keepIconPNG(files,result.files,result.report);
 return{files:result.files,report:result.report,converted:result.report.textures.length,failed:result.report.errors.length,refs:result.report.references,
 logs:[...result.report.warnings.map(x=>'AVISO: '+x),...result.report.errors.map(x=>'ERRO: '+x.name+' — '+x.message)]};
}
async function convertArchive(buffer,format,options){
 const files=await FS.readZip(buffer instanceof Uint8Array?buffer:new Uint8Array(buffer));
 const result=await convertFiles(files,format,options);result.zip=await FS.writeZip(result.files);return result;
}
Object.assign(FS,{convertFiles,convertArchive});
})(self);