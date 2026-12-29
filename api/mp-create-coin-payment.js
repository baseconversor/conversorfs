import { randomUUID } from 'node:crypto';

export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({success:false,error:'Método não permitido'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,token=process.env.MP_ACCESS_TOKEN,auth=req.headers.authorization;
 if(!url||!key||!token)return res.status(500).json({success:false,error:'Configuração do servidor incompleta'});
 if(!auth?.startsWith('Bearer '))return res.status(401).json({success:false,error:'Faça login novamente'});
 try{
  const coins=Number(req.body?.coins),requestId=typeof req.body?.request_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.body.request_id)?req.body.request_id:randomUUID();
  if(!Number.isSafeInteger(coins)||coins<1||coins>10000)return res.status(400).json({success:false,error:'Informe um valor inteiro entre 1 e 10.000 moedas FS'});
  const ur=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});if(!ur.ok)return res.status(401).json({success:false,error:'Sessão inválida'});
  const user=await ur.json(),h={apikey:key,Authorization:'Bearer '+key};
  if(!user.email)return res.status(400).json({success:false,error:'Sua conta precisa ter um e-mail confirmado para gerar o Pix'});
  const ex=new URL(url+'/rest/v1/conversor_coin_payments');ex.searchParams.set('select','id,coins,status,expires_at,mp_payment_id,ticket_url,qr_code,qr_code_base64');ex.searchParams.set('user_id','eq.'+user.id);ex.searchParams.set('client_request_id','eq.'+requestId);ex.searchParams.set('limit','1');
  const er=await fetch(ex,{headers:h});if(!er.ok)throw new Error('Falha ao verificar recarga anterior');const old=(await er.json())[0];
  if(old?.status==='pending'&&Date.parse(old.expires_at)>Date.now()&&old.mp_payment_id&&old.qr_code&&old.ticket_url)return res.status(200).json({success:true,payment_id:old.id,coins:Number(old.coins),ticket_url:old.ticket_url,qr_code:old.qr_code,qr_code_base64:old.qr_code_base64,expires_at:old.expires_at,reused:true});
  const startedAt=Date.now(),mpExpires=new Date(startedAt+30*60*1000+15000);
  const ir=await fetch(url+'/rest/v1/conversor_coin_payments',{method:'POST',headers:{...h,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({user_id:user.id,client_request_id:requestId,amount_brl:coins,coins,status:'pending',expires_at:new Date(Date.now()+31*60*1000).toISOString()})});
  if(!ir.ok)throw new Error('Não foi possível registrar a recarga');const payment=(await ir.json())[0];if(!payment?.id)throw new Error('A recarga não retornou identificador');
  const mp=await fetch('https://api.mercadopago.com/v1/payments',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Idempotency-Key':payment.id},body:JSON.stringify({
   transaction_amount:coins,
   description:'Conversor FS - '+coins+' Moedas FS',
   payment_method_id:'pix',
   payer:{email:user.email},
   external_reference:payment.id,
   notification_url:'https://conversorfs.com.br/api/mp-webhook',
   date_of_expiration:mpExpires.toISOString(),
   metadata:{kind:'coin_topup',coin_payment_id:payment.id,user_id:user.id,coins}
  })});
  const data=await mp.json();const tx=data.point_of_interaction?.transaction_data||{};
  if(!mp.ok||!data.id||!tx.qr_code||!tx.qr_code_base64||!tx.ticket_url){
   await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+payment.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:'cancelled',cancellation_reason:'Falha ao gerar cobrança Pix no Mercado Pago'})});
   throw new Error(data.message||data.cause?.[0]?.description||'O Mercado Pago não conseguiu gerar o Pix');
  }
  const save=await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+payment.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({mp_payment_id:String(data.id),ticket_url:tx.ticket_url,checkout_url:tx.ticket_url,qr_code:tx.qr_code,qr_code_base64:tx.qr_code_base64,expires_at:mpExpires.toISOString()})});
  const saved=save.ok?await save.json():[];
  if(!save.ok||!saved?.[0]?.mp_payment_id||!saved?.[0]?.qr_code)throw new Error('O Pix foi gerado, mas ainda não foi confirmado no banco. Tente novamente em instantes.');
  return res.status(200).json({success:true,payment_id:payment.id,mp_payment_id:String(data.id),coins,ticket_url:tx.ticket_url,qr_code:tx.qr_code,qr_code_base64:tx.qr_code_base64,expires_at:mpExpires.toISOString()});
 }catch(e){console.error('Pix moedas FS:',e);return res.status(500).json({success:false,error:'Não foi possível gerar o Pix. Tente novamente em instantes.'});}
}