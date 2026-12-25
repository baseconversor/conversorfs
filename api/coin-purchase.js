export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({success:false,error:'Método não permitido'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,auth=req.headers.authorization;
 if(!url||!key)return res.status(500).json({success:false,error:'Configuração do servidor incompleta'});
 if(!auth?.startsWith('Bearer '))return res.status(401).json({success:false,error:'Faça login novamente'});
 try{
  const {product_key,duration_days,auto_renew,request_id}=req.body||{},allowed=['zip','apk','fs22','combo1','combo2','combo3','combo4'];
  if(!allowed.includes(product_key))return res.status(400).json({success:false,error:'Produto inválido'});
  if(![15,30].includes(Number(duration_days))||(product_key.startsWith('combo')&&Number(duration_days)!==15))return res.status(400).json({success:false,error:'Período inválido'});
  if(typeof request_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request_id))return res.status(400).json({success:false,error:'Identificador da compra inválido'});
  const ur=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});if(!ur.ok)return res.status(401).json({success:false,error:'Sessão inválida'});const user=await ur.json();
  const rpc=await fetch(url+'/rest/v1/rpc/conversor_comprar_produto_moedas',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_user_id:user.id,p_product_key:product_key,p_duration_days:Number(duration_days),p_auto_renew:Boolean(auto_renew),p_request_id:request_id})});
  const raw=await rpc.text();let result={};try{result=raw?JSON.parse(raw):{};}catch(_){}
  if(!rpc.ok){const msg=String(result.message||result.details||raw);if(msg.includes('INSUFFICIENT_COINS'))return res.status(409).json({success:false,error:'Saldo insuficiente'});if(/INVALID_PRODUCT|INVALID_DURATION|COMBO_ONLY_15_DAYS/.test(msg))return res.status(400).json({success:false,error:'Produto ou período inválido'});throw new Error('Não foi possível concluir a compra');}
  return res.status(200).json(result);
 }catch(e){console.error('Compra por moedas FS:',e);return res.status(500).json({success:false,error:e.message||'Não foi possível concluir a compra'});}
}