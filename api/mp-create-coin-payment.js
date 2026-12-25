import { randomUUID } from 'node:crypto';
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({success:false,error:'Método não permitido'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,token=process.env.MP_ACCESS_TOKEN,auth=req.headers.authorization;
 if(!url||!key||!token)return res.status(500).json({success:false,error:'Configuração do servidor incompleta'});
 if(!auth?.startsWith('Bearer '))return res.status(401).json({success:false,error:'Faça login novamente'});
 try{
  const coins=Number(req.body?.coins),requestId=typeof req.body?.request_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.body.request_id)?req.body.request_id:randomUUID();
  if(!Number.isSafeInteger(coins)||coins<1||coins>10000)return res.status(400).json({success:false,error:'Informe um valor inteiro entre 1 e 10.000 moedas FS'});
  const ur=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});if(!ur.ok)return res.status(401).json({success:false,error:'Sessão inválida'});const user=await ur.json(),h={apikey:key,Authorization:'Bearer '+key};
  const ex=new URL(url+'/rest/v1/conversor_coin_payments');ex.searchParams.set('select','id,coins,status,expires_at,checkout_url');ex.searchParams.set('user_id','eq.'+user.id);ex.searchParams.set('client_request_id','eq.'+requestId);ex.searchParams.set('limit','1');
  const er=await fetch(ex,{headers:h});if(!er.ok)throw new Error('Falha ao verificar recarga anterior');const old=(await er.json())[0];
  if(old?.checkout_url&&old.status==='pending'&&Date.parse(old.expires_at)>Date.now())return res.status(200).json({success:true,payment_id:old.id,coins:Number(old.coins),checkout_url:old.checkout_url,expires_at:old.expires_at,reused:true});
  const expires=new Date(Date.now()+30*60*1000),ir=await fetch(url+'/rest/v1/conversor_coin_payments',{method:'POST',headers:{...h,'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({user_id:user.id,client_request_id:requestId,amount_brl:coins,coins,status:'pending',expires_at:expires.toISOString()})});
  if(!ir.ok)throw new Error('Não foi possível registrar a recarga');const payment=(await ir.json())[0];if(!payment?.id)throw new Error('A recarga não retornou identificador');
  const site='https://conversorfs.com.br',pr=await fetch('https://api.mercadopago.com/checkout/preferences',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({
   expires:true,expiration_date_from:new Date(Date.now()-5000).toISOString(),expiration_date_to:expires.toISOString(),
   items:[{id:'moedas-fs',title:'Conversor FS - '+coins+' Moedas FS',description:'Crédito digital para comprar combos e assinaturas dentro do Conversor FS',quantity:1,currency_id:'BRL',unit_price:coins}],
   payer:user.email?{email:user.email}:undefined,external_reference:payment.id,metadata:{kind:'coin_topup',coin_payment_id:payment.id,user_id:user.id,coins},
   back_urls:{success:site+'/planos.html?payment=success&payment_id='+payment.id,failure:site+'/planos.html?payment=failure&payment_id='+payment.id,pending:site+'/planos.html?payment=pending&payment_id='+payment.id},
   auto_return:'approved',notification_url:site+'/api/mp-webhook'
  })});
  const pref=await pr.json();if(!pr.ok||!pref.id||!pref.init_point){await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+payment.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:'cancelled',cancellation_reason:'Falha ao criar checkout Mercado Pago'})});throw new Error(pref.message||'O Mercado Pago não conseguiu iniciar o checkout');}
  const save=await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+payment.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({mp_preference_id:pref.id,checkout_url:pref.init_point})});if(!save.ok)throw new Error('Não foi possível salvar o checkout');
  return res.status(200).json({success:true,payment_id:payment.id,coins,checkout_url:pref.init_point,expires_at:expires.toISOString()});
 }catch(e){console.error('Compra moedas FS:',e);return res.status(500).json({success:false,error:e.message||'Não foi possível iniciar a compra'});}
}