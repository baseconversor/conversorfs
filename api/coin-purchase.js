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
  if(!result.already_processed){
   const catalog={
    zip:{title:'FS ZIP',benefits:['Operações ilimitadas','Até 50 mods por operação','MB ilimitados por operação','Acesso ao banco de texturas','Demais conversores continuam gratuitos']},
    apk:{title:'FS APK',benefits:['Operações ilimitadas','Até 30 mods por operação','MB ilimitados por operação','Escolher pasta de destino do mod','Acesso ao banco de texturas','Demais conversores continuam gratuitos']},
    fs22:{title:'FS22 PRO',benefits:['Operações ilimitadas','Até 10 mods por operação','MB ilimitados por operação','Acesso ao banco de texturas','Demais conversores continuam gratuitos']},
    combo1:{title:'Combo ZIP + APK',benefits:['Todos os benefícios FS ZIP','Todos os benefícios FS APK']},
    combo2:{title:'Combo ZIP + FS22 PRO',benefits:['Todos os benefícios FS ZIP','Todos os benefícios FS22 PRO']},
    combo3:{title:'Combo APK + FS22 PRO',benefits:['Todos os benefícios FS APK','Todos os benefícios FS22 PRO']},
    combo4:{title:'Combo completo ZIP + APK + FS22 PRO',benefits:['Todos os benefícios FS ZIP','Todos os benefícios FS APK','Todos os benefícios FS22 PRO']}
   };
   const product=catalog[product_key];
   const costs={zip:{15:11,30:19},apk:{15:13,30:23},fs22:{15:26,30:45},combo1:{15:24},combo2:{15:37},combo3:{15:39},combo4:{15:50}};
   const cost=costs[product_key]?.[Number(duration_days)]??0;
   const expires=result.expires_at?new Date(result.expires_at).toLocaleDateString('pt-BR'):'conforme seu perfil';
   const message='Obrigado por escolher o Conversor FS! Seu '+product.title+' foi ativado com sucesso.\\n\\nValor: '+cost+' Moedas FS (R$ '+cost.toFixed(2).replace('.',',')+').\\nValidade: '+Number(duration_days)+' dias (até '+expires+').\\n\\nBenefícios:\\n'+product.benefits.map(x=>'• '+x).join('\\n')+'\\n\\nVocê pode conferir seu plano, os benefícios e a validade no seu Perfil. Agradecemos pela confiança!';
   try{
    const notification=await fetch(url+'/rest/v1/conversor_notifications',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({user_id:user.id,title:'Obrigado! '+product.title+' ativado',message,is_read:false,category:'subscription',summary:'Seu '+product.title+' foi ativado. Confira os benefícios e a validade no Perfil.',full_details:message,action_label:'Ver meu perfil',action_url:'/perfil'})});
    if(!notification.ok)console.error('Falha ao criar notificação de compra:',await notification.text());
   }catch(notificationError){console.error('Falha ao criar notificação de compra:',notificationError);}
  }
  return res.status(200).json(result);
 }catch(e){console.error('Compra por moedas FS:',e);return res.status(500).json({success:false,error:e.message||'Não foi possível concluir a compra'});}
}