importScripts('/converter/shared/texture-engine.js');
self.onmessage=async event=>{
 const m=event.data||{};if(m.type!=='convert')return;
 try{
  const result=await self.FSConv.convertArchive(m.buffer,m.format,{
   scale:Number.isFinite(Number(m.scale))?Number(m.scale):1,iconAsPng:true,
   onProgress:(done,total,name)=>self.postMessage({type:'progress',value:total?done/total:1,label:'Convertendo textura '+done+' de '+total+': '+name})
  });
  self.postMessage({type:'done',result:{zip:result.zip,sourceFormat:'mixed',targetFormat:String(m.format||'png').toLowerCase(),fileResults:result.fileResults,converted:result.converted,failed:result.failed,refs:result.refs,logs:result.logs,errors:result.report.errors}},[result.zip.buffer]);
 }catch(error){self.postMessage({type:'error',message:error&&error.message?error.message:String(error)});}
};