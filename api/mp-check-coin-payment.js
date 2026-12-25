export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({success:false,error:'Método não permitido'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,token=process.env.MP_ACCESS_TOKEN,auth=req.headers.authorization;
 if(!url||!key||!token)return res.status(500).json({success:false,error:'Configuração do servidor incompleta'});
 if(!auth?.startsWith('Bearer '))return res.status(401).json({success:false,error:'Faça login novamente'});
 try{
  const pid=String(req.body?.payment_id||'');if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pid))return res.status(400).json({success:false,error:'Identificador da cobrança inválido'});
  const who=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});if(!who.ok)return res.status(401).json({success:false,error:'Sessão inválida'});const user=await who.json(),h={apikey:key,Authorization:'Bearer '+key};
  const q=new URL(url+'/rest/v1/conversor_coin_payments');q.searchParams.set('select','id,user_id,coins,amount_brl,status,expires_at,mp_payment_id');q.searchParams.set('id','eq.'+pid);q.searchParams.set('user_id','eq.'+user.id);q.searchParams.set('limit','1');
  const found=await fetch(q,{headers:h});if(!found.ok)throw new Error('Falha ao consultar cobrança');const order=(await found.json())[0];if(!order)return res.status(404).json({success:false,error:'Cobrança não encontrada'});
  if(order.status==='approved')return res.status(200).json({success:true,status:'approved',already_processed:true});
  if(!order.mp_payment_id)return res.status(409).json({success:false,error:'A cobrança Pix ainda não foi gerada'});
  const mp=await fetch('https://api.mercadopago.com/v1/payments/'+encodeURIComponent(order.mp_payment_id),{headers:{Authorization:'Bearer '+token}});if(!mp.ok)throw new Error('Não foi possível consultar o Mercado Pago');const p=await mp.json();
  const meta=p.metadata||{},approvedAt=p.date_approved?Date.parse(p.date_approved):NaN,expiresAt=Date.parse(order.expires_at);
  if(String(p.id)!==String(order.mp_payment_id)||String(p.external_reference)!==String(order.id)||p.payment_method_id!=='pix'||p.currency_id!=='BRL'||Number(p.transaction_amount)!==Number(order.amount_brl)||Number(order.coins)!==Number(order.amount_brl)||meta.kind!=='coin_topup'||String(meta.coin_payment_id)!==String(order.id)||String(meta.user_id)!==String(user.id)||Number(meta.coins)!==Number(order.coins))return res.status(400).json({success:false,error:'Os dados do Pix não conferem com a cobrança'});
  if(p.status==='approved'){
   if(!Number.isFinite(approvedAt)||approvedAt>expiresAt){await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+order.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:'cancelled',cancellation_reason:'Pagamento aprovado após o vencimento do Pix'})});return res.status(200).json({success:true,status:'expired'});}
   const credit=await fetch(url+'/rest/v1/rpc/conversor_confirmar_recarga_mp',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({p_payment_id:order.id,p_mp_payment_id:String(p.id),p_amount:Number(p.transaction_amount),p_paid_at:p.date_approved})});
   if(!credit.ok){console.error('Falha ao creditar recarga Pix:',await credit.text());throw new Error('Pagamento aprovado, mas não foi possível creditar as moedas');}
   return res.status(200).json({success:true,status:'approved',result:await credit.json()});
  }
  if(Date.now()>=expiresAt&&['pending','in_process','authorized'].includes(p.status)){await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+order.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:'cancelled',cancellation_reason:'Prazo Pix de 30 minutos encerrado'})});return res.status(200).json({success:true,status:'expired'});}
  if(['rejected','cancelled','refunded'].includes(p.status)){await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+order.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:p.status})});return res.status(200).json({success:true,status:p.status});}\n  return res.status(200).json({success:true,status:p.status||'pending'});
 }catch(e){console.error('Verificação Pix moedas FS:',e);return res.status(500).json({success:false,error:e.message||'Não foi possível verificar o Pix'});}
}