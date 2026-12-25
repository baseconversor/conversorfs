export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).json({success:false,error:'Método não permitido'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,auth=req.headers.authorization;
 if(!url||!key)return res.status(500).json({success:false,error:'Configuração do servidor incompleta'});
 if(!auth?.startsWith('Bearer '))return res.status(401).json({success:false,error:'Faça login novamente'});
 try{
  const who=await fetch(url+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});
  if(!who.ok)return res.status(401).json({success:false,error:'Sessão inválida'});
  const user=await who.json(),h={apikey:key,Authorization:'Bearer '+key};
  const w=new URL(url+'/rest/v1/conversor_coin_wallets');w.searchParams.set('select','balance');w.searchParams.set('user_id','eq.'+user.id);w.searchParams.set('limit','1');
  let wr=await fetch(w,{headers:h});if(!wr.ok)throw new Error('Falha ao consultar carteira');let rows=await wr.json();
  if(!rows.length){await fetch(url+'/rest/v1/conversor_coin_wallets',{method:'POST',headers:{...h,'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({user_id:user.id,balance:0})});wr=await fetch(w,{headers:h});if(!wr.ok)throw new Error('Falha ao inicializar carteira');rows=await wr.json();}
  const t=new URL(url+'/rest/v1/conversor_coin_transactions');t.searchParams.set('select','id,amount_delta,balance_after,event_type,description,created_at');t.searchParams.set('user_id','eq.'+user.id);t.searchParams.set('order','created_at.desc');t.searchParams.set('limit','25');
  const tr=await fetch(t,{headers:h});if(!tr.ok)throw new Error('Falha ao consultar histórico');
  let payment=null;const pid=typeof req.query?.payment_id==='string'?req.query.payment_id:null;
  if(pid&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pid)){
   const p=new URL(url+'/rest/v1/conversor_coin_payments');p.searchParams.set('select','id,coins,amount_brl,status,expires_at,checkout_url,ticket_url,qr_code,qr_code_base64,mp_payment_id');p.searchParams.set('id','eq.'+pid);p.searchParams.set('user_id','eq.'+user.id);p.searchParams.set('limit','1');
   const pr=await fetch(p,{headers:h});if(!pr.ok)throw new Error('Falha ao consultar pagamento');payment=(await pr.json())[0]||null;
   if(payment?.status==='pending'&&Date.parse(payment.expires_at)<=Date.now()){await fetch(url+'/rest/v1/conversor_coin_payments?id=eq.'+payment.id,{method:'PATCH',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({status:'cancelled',cancellation_reason:'Prazo Pix de 30 minutos encerrado'})});payment.status='expired';}
  }
  const pending=new URL(url+'/rest/v1/conversor_coin_payments');pending.searchParams.set('select','id,coins,amount_brl,status,expires_at,checkout_url,ticket_url,qr_code,qr_code_base64,mp_payment_id');pending.searchParams.set('user_id','eq.'+user.id);pending.searchParams.set('status','eq.pending');pending.searchParams.set('expires_at','gt.'+new Date().toISOString());pending.searchParams.set('order','created_at.desc');pending.searchParams.set('limit','1');
  const pnd=await fetch(pending,{headers:h});if(!pnd.ok)throw new Error('Falha ao consultar recargas pendentes');
  return res.status(200).json({success:true,balance:Number(rows[0]?.balance)||0,transactions:await tr.json(),payment,pending_payment:(await pnd.json())[0]||null});
 }catch(e){console.error('Carteira FS:',e);return res.status(500).json({success:false,error:'Não foi possível carregar sua carteira'});}
}