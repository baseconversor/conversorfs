import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const OWNER_USER_ID = "fe3797a8-4754-4e51-abc3-113113afe207";
const ALLOWED = new Set(["https://conversorfs.com.br","https://www.conversorfs.com.br","https://conversorfs.vercel.app"]);
const isProjectPreview = (origin: string | null) => {
  try {
    const host = new URL(origin ?? "").hostname;
    return host.startsWith("conversorfs-") && host.endsWith(".vercel.app");
  } catch { return false; }
};
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOWED.has(origin) || isProjectPreview(origin)) ? origin : "https://conversorfs.com.br",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
});
const json = (data: unknown, status = 200, origin: string | null = null) => new Response(JSON.stringify(data), {status,headers:cors(origin)});
const auth = createClient(URL, ANON, {auth:{persistSession:false,autoRefreshToken:false}});
const admin = createClient(URL, SERVICE, {auth:{persistSession:false,autoRefreshToken:false}});

async function sha(value:string) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,"0")).join("");
}
function newCode(plan: string) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const raw = [...bytes].map(v => alphabet[v & 31]).join("");
  const prefix = plan === "unlimited" ? "UNL" : plan.toUpperCase();
  return prefix + "-" + raw.slice(0,5) + "-" + raw.slice(5);
}
async function requireOwner(token:string) {
  const {data,error}=await auth.auth.getUser(token);
  if(error||!data.user) throw new Error("Sessão inválida ou expirada.");
  if(data.user.id===OWNER_USER_ID) return data.user;
  const {data:tag,error:tagError}=await admin.from("user_tags").select("id").eq("user_id",data.user.id).eq("tag","dono").maybeSingle();
  if(tagError) throw tagError;
  if(!tag) throw new Error("Acesso permitido somente para contas com a tag dono.");
  return data.user;
}
async function allUsers() {
  const users:any[]=[];
  for(let page=1;page<=100;page++){
    const {data,error}=await admin.auth.admin.listUsers({page,perPage:1000});
    if(error) throw error;
    users.push(...data.users);
    if(data.users.length<1000) break;
  }
  const ids=users.map(u=>u.id);
  const profileMap=new Map<string,any>();
  for(let i=0;i<ids.length;i+=500){
    const {data,error}=await admin.from("profiles").select("id,username,display_name").in("id",ids.slice(i,i+500));
    if(error) throw error;
    for(const p of data??[]) profileMap.set(p.id,p);
  }
  const tagMap=new Set<string>();
  const publisherMap=new Set<string>();
  for(let i=0;i<ids.length;i+=500){
    const {data,error}=await admin.from("user_tags").select("user_id,tag").in("tag",["dono","publicador"]).in("user_id",ids.slice(i,i+500));
    if(error) throw error;
    for(const t of data??[]){ if(t.tag==="dono") tagMap.add(t.user_id); if(t.tag==="publicador") publisherMap.add(t.user_id); }
  }
  const now=Date.now();
  return users.map(u=>{
    const p=profileMap.get(u.id);
    const banned=Boolean(u.app_metadata?.conversorfs_banned) || Boolean(u.banned_until && new Date(u.banned_until).getTime()>now);
    return {id:u.id,email:u.email??"",username:p?.username??"",display_name:p?.display_name??"",created_at:u.created_at,banned,is_owner:tagMap.has(u.id),is_publisher:publisherMap.has(u.id),ban_reason:u.app_metadata?.conversorfs_ban_reason??""};
  }).sort((a,b)=>(a.display_name||a.username||a.email).localeCompare(b.display_name||b.username||b.email,"pt-BR"));
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin");
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors(origin)});
  if(req.method!=="POST") return json({error:"Método não permitido."},405,origin);
  try{
    const body=await req.json();
    const action=String(body.action??"");
    if(action==="update_notice_public"){
      const {data,error}=await admin.from("conversor_update_notices").select("version,title,subtitle,notes,active,updated_at").eq("id",1).maybeSingle();
      if(error) throw error;
      return json({notice:data??null},200,origin);
    }
    const token=(req.headers.get("authorization")??"").replace(/^Bearer\s+/i,"");
    if(!token) return json({error:"Faça login para continuar."},401,origin);
    const actor=await requireOwner(token);

    if(action==="verify_owner") return json({success:true,user_id:actor.id},200,origin);
    if(action==="update_notice_admin_get"){
      const {data,error}=await admin.from("conversor_update_notices").select("version,title,subtitle,notes,active,updated_at").eq("id",1).maybeSingle();
      if(error) throw error;
      return json({notice:data??null},200,origin);
    }
    if(action==="update_notice_admin_save"){
      const version=String(body.version??"").trim().slice(0,32), title=String(body.title??"").trim().slice(0,120), subtitle=String(body.subtitle??"").trim().slice(0,240);
      const notes=Array.isArray(body.notes)?body.notes.map((x:unknown)=>String(x??"").trim()).filter(Boolean):[];
      if(!version||!title||!notes.length) return json({error:"Informe versão, título e pelo menos uma novidade."},400,origin);
      if(notes.length>20||notes.some((x:string)=>x.length>300)) return json({error:"Use até 20 novidades, com no máximo 300 caracteres cada."},400,origin);
      const {data,error}=await admin.from("conversor_update_notices").upsert({id:1,version,title,subtitle,notes,active:body.active===true,updated_at:new Date().toISOString(),updated_by:actor.id},{onConflict:"id"}).select("version,title,subtitle,notes,active,updated_at").single();
      if(error) throw error;
      return json({success:true,notice:data},200,origin);
    }

    if(action==="set_publisher"){
      const username=String(body.username??"").trim().replace(/^@/,"").toLowerCase();
      const enabled=body.enabled===true;
      if(!/^[a-z0-9_]+$/.test(username)) return json({error:"Informe um username válido."},400,origin);
      const {data:profile,error:profileError}=await admin.from("profiles").select("id,username").eq("username",username).maybeSingle();
      if(profileError) throw profileError;
      if(!profile) return json({error:"Usuário não encontrado."},404,origin);
      if(enabled){
        const {error}=await admin.from("user_tags").upsert({user_id:profile.id,tag:"publicador",assigned_by:actor.id},{onConflict:"user_id,tag"});
        if(error) throw error;
      }else{
        const {error}=await admin.from("user_tags").delete().eq("user_id",profile.id).eq("tag","publicador");
        if(error) throw error;
      }
      return json({success:true,username,is_publisher:enabled},200,origin);
    }

    if(action==="users") return json({users:await allUsers()},200,origin);

    if(action==="subscriptions"){
      const {data,error}=await admin.from("conversor_subscriptions")
        .select("id,user_id,plan_id,status,renewal_type,renewal_group_id,starts_at,expires_at,created_at,updated_at")
        .eq("status","active").order("created_at",{ascending:false}).limit(500);
      if(error) throw error;
      const rows=data??[];
      const ids=[...new Set(rows.map(x=>x.user_id))];
      const subIds=rows.map(x=>x.id);
      let profiles:any[]=[];
      if(ids.length){
        const result=await admin.from("profiles").select("id,username,display_name").in("id",ids);
        if(result.error) throw result.error;
        profiles=result.data??[];
      }
      let paymentRows:any[]=[];
      if(subIds.length){
        const result=await admin.from("conversor_payments").select("subscription_id,status,amount,paid_at,mp_payment_id").in("subscription_id",subIds).limit(1000);
        if(result.error) throw result.error;
        paymentRows=result.data??[];
      }
      let redeemRows:any[]=[];
      if(ids.length){
        const result=await admin.from("conversor_redeem_codes").select("redeemed_by,plan_id,duration_days,redeemed_at").in("redeemed_by",ids).not("redeemed_at","is",null).order("redeemed_at",{ascending:false}).limit(1000);
        if(result.error) throw result.error;
        redeemRows=result.data??[];
      }
      const pmap=new Map(profiles.map(p=>[p.id,p]));
      const paymap=new Map<string,any[]>();
      for(const pay of paymentRows){const key=pay.subscription_id;if(!key)continue;const list=paymap.get(key)??[];list.push(pay);paymap.set(key,list);}
      const redeemMap=new Map<string,any[]>();
      for(const code of redeemRows){const key=code.redeemed_by;const list=redeemMap.get(key)??[];list.push(code);redeemMap.set(key,list);}
      const now=Date.now();
      return json({subscriptions:rows.filter(x=>!x.expires_at||new Date(x.expires_at).getTime()>now).map(x=>{
        const related=paymap.get(x.id)??[];
        const approved=related.filter(p=>p.status==="approved");
        const matchingCode=(redeemMap.get(x.user_id)??[]).find(code=>code.plan_id===x.plan_id&&code.redeemed_at&&x.starts_at&&Math.abs(new Date(code.redeemed_at).getTime()-new Date(x.starts_at).getTime())<=5*60*1000);
        const effective_status=x.status==="active"&&x.expires_at&&new Date(x.expires_at).getTime()<=now?"expired":x.status;
        return {...x,effective_status,username:pmap.get(x.user_id)?.username??"",display_name:pmap.get(x.user_id)?.display_name??"",
          approved_payments:approved.length,
          pending_payments:related.filter(p=>p.status==="pending").length,
          paid_total:approved.reduce((sum,p)=>sum+Number(p.amount||0),0),
          redeemed_code:Boolean(matchingCode),
          redeemed_code_days:matchingCode?.duration_days??null};
      })},200,origin);
    }

    if(action==="payments"){
      const {data,error}=await admin.from("conversor_payments")
        .select("id,user_id,subscription_id,plan_id,amount,status,payment_method,mp_payment_id,mp_preference_id,created_at,paid_at")
        .order("created_at",{ascending:false}).limit(500);
      if(error) throw error;
      const rows=data??[];
      const ids=[...new Set(rows.map(x=>x.user_id))];
      let profiles:any[]=[];
      if(ids.length){
        const result=await admin.from("profiles").select("id,username,display_name").in("id",ids);
        if(result.error) throw result.error;
        profiles=result.data??[];
      }
      const pmap=new Map(profiles.map(p=>[p.id,p]));
      const summary=rows.reduce((acc,x)=>{acc.total++;acc[x.status]=(acc[x.status]??0)+1;acc.amounts[x.status]=(acc.amounts[x.status]??0)+Number(x.amount||0);return acc;},{total:0,amounts:{} as Record<string,number>} as any);
      return json({payments:rows.map(x=>({...x,username:pmap.get(x.user_id)?.username??"",display_name:pmap.get(x.user_id)?.display_name??""})),summary},200,origin);
    }

    if(action==="grant_product"){
      const userId=String(body.user_id??"").trim();
      const productKey=String(body.product_key??"").trim().toLowerCase();
      const days=Number(body.duration_days);
      const products:Record<string,{ids:string[],title:string,cost:number,benefits:string[]}> = {
        zip:{ids:["zip"],title:"FS ZIP",cost:days===30?19:11,benefits:["Operações ilimitadas","Até 50 mods por operação","MB ilimitados por operação","Acesso ao banco de texturas","Demais conversores continuam gratuitos"]},
        apk:{ids:["apk"],title:"FS APK",cost:days===30?23:13,benefits:["Operações ilimitadas","Até 30 mods por operação","MB ilimitados por operação","Escolher pasta de destino do mod","Acesso ao banco de texturas","Demais conversores continuam gratuitos"]},
        fs22:{ids:["fs22"],title:"FS22 PRO",cost:days===30?45:26,benefits:["Operações ilimitadas","Até 10 mods por operação","MB ilimitados por operação","Acesso ao banco de texturas","Demais conversores continuam gratuitos"]},
        combo1:{ids:["zip","apk"],title:"Combo ZIP + APK",cost:24,benefits:["Todos os benefícios FS ZIP","Todos os benefícios FS APK","Acesso aos dois planos por 15 dias"]},
        combo2:{ids:["zip","fs22"],title:"Combo ZIP + FS22 PRO",cost:37,benefits:["Todos os benefícios FS ZIP","Todos os benefícios FS22 PRO","Acesso aos dois planos por 15 dias"]},
        combo3:{ids:["apk","fs22"],title:"Combo APK + FS22 PRO",cost:39,benefits:["Todos os benefícios FS APK","Todos os benefícios FS22 PRO","Acesso aos dois planos por 15 dias"]},
        combo4:{ids:["zip","apk","fs22"],title:"Combo completo ZIP + APK + FS22 PRO",cost:50,benefits:["Todos os benefícios FS ZIP","Todos os benefícios FS APK","Todos os benefícios FS22 PRO","Acesso aos três planos por 15 dias"]}
      };
      const product=products[productKey];
      if(!userId) return json({error:"Selecione uma conta."},400,origin);
      if(!product) return json({error:"Selecione um plano ou combo válido."},400,origin);
      if(!Number.isInteger(days)||![15,30].includes(days)||(productKey.startsWith("combo")&&days!==15)) return json({error:"Duração inválida. Combos estão disponíveis por 15 dias."},400,origin);
      const {data:target,error:targetError}=await admin.auth.admin.getUserById(userId);
      if(targetError||!target.user) return json({error:"Usuário não encontrado."},404,origin);
      const {data:plans,error:plansError}=await admin.from("conversor_plans").select("id,active").in("id",product.ids);
      if(plansError) throw plansError;
      if(product.ids.some(id=>!(plans??[]).some(p=>p.id===id&&p.active))) return json({error:"Um dos planos deste combo não está ativo."},409,origin);
      const startsAt=new Date();
      const expiresAt=new Date(startsAt.getTime()+days*24*60*60*1000);
      const groupId=crypto.randomUUID();
      const rows=product.ids.map(planId=>({user_id:userId,plan_id:planId,status:"active",renewal_type:"manual",renewal_group_id:groupId,starts_at:startsAt.toISOString(),expires_at:expiresAt.toISOString(),updated_at:startsAt.toISOString()}));
      const {data:created,error:insertError}=await admin.from("conversor_subscriptions").insert(rows).select("id,plan_id,status,starts_at,expires_at");
      if(insertError) throw insertError;
      const value="R$ "+product.cost.toFixed(2).replace(".",",")+" ("+product.cost+" Moedas FS)";
      const benefitText=product.benefits.map(x=>"• "+x).join("\n");
      const title="Você recebeu "+product.title+"!";
      const message="O benefício "+product.title+" foi enviado para sua conta pelo Conversor FS.\n\nValor de referência: "+value+".\nValidade: "+days+" dias (até "+expiresAt.toLocaleDateString("pt-BR") + ").\n\nBenefícios:\n"+benefitText+"\n\nVocê pode conferir seu plano, os benefícios e a validade no seu Perfil.";
      const {error:notificationError}=await admin.from("conversor_notifications").insert({user_id:userId,title,message,is_read:false,category:"subscription",summary:"Seu benefício "+product.title+" foi ativado por "+days+" dias. Confira no Perfil.",full_details:message,"action_label":null,"action_url":null});
      if(notificationError) console.error("grant_product notification:",notificationError);
      return json({success:true,product_key:productKey,title:product.title,cost:product.cost,duration_days:days,starts_at:startsAt.toISOString(),expires_at:expiresAt.toISOString(),subscriptions:created??[],notification_sent:!notificationError},200,origin);
    }

    if(action==="grant_subscription"){
      const userId=String(body.user_id??"").trim();
      const planId=String(body.plan_id??"").trim().toLowerCase();
      const days=Number(body.duration_days);
      if(!userId) return json({error:"Selecione uma conta."},400,origin);
      if(!["zip","apk","fs22","universal"].includes(planId)) return json({error:"Plano inválido. FS DONO não pode ser concedido por esta ação."},400,origin);
      if(!Number.isInteger(days)||![15,30].includes(days)) return json({error:"A duração deve ser de 15 ou 30 dias."},400,origin);
      const {data:target,error:targetError}=await admin.auth.admin.getUserById(userId);
      if(targetError||!target.user) return json({error:"Usuário não encontrado."},404,origin);
      const {data:plan,error:planError}=await admin.from("conversor_plans").select("id,active").eq("id",planId).eq("active",true).maybeSingle();
      if(planError) throw planError;
      if(!plan) return json({error:"Este plano não está ativo ou não existe."},404,origin);
      const startsAt=new Date();
      const expiresAt=new Date(startsAt.getTime()+days*24*60*60*1000);
      const {data:subscription,error}=await admin.from("conversor_subscriptions").insert({
        user_id:userId,plan_id:planId,status:"active",renewal_type:"manual",
        starts_at:startsAt.toISOString(),expires_at:expiresAt.toISOString(),updated_at:startsAt.toISOString()
      }).select("id,user_id,plan_id,status,starts_at,expires_at").single();
      if(error) throw error;
      return json({success:true,subscription},200,origin);
    }

    if(action==="cancel_subscription"){
      const id=String(body.id??"").trim();
      if(!id) return json({error:"Assinatura não informada."},400,origin);
      const {data:target,error:targetError}=await admin.from("conversor_subscriptions")
        .select("id,user_id,renewal_group_id").eq("id",id).eq("status","active").maybeSingle();
      if(targetError) throw targetError;
      if(!target) return json({error:"Esta assinatura já foi cancelada, expirou ou não existe."},409,origin);
      let update=admin.from("conversor_subscriptions")
        .update({status:"cancelled",updated_at:new Date().toISOString()})
        .eq("user_id",target.user_id).eq("status","active");
      if(target.renewal_group_id) update=update.eq("renewal_group_id",target.renewal_group_id);
      else update=update.eq("id",id);
      const {data,error}=await update.select("id,user_id,plan_id,status,expires_at");
      if(error) throw error;
      return json({success:true,subscription:data?.[0]??null,cancelled_count:data?.length??0},200,origin);
    }

    if(action==="create_codes"){
      const plan=String(body.plan_id??"");
      const days=Number(body.duration_days);
      const quantity=Number(body.quantity??1);
      if(!["zip","apk","universal","fs22","unlimited"].includes(plan)) return json({error:"Selecione FS ZIP, FS APK, FS Universal, FS22 ou FS DONO."},400,origin);
      if(!Number.isInteger(days)||days<1||days>3650) return json({error:"A duração deve ser de 1 a 3650 dias."},400,origin);
      if(!Number.isInteger(quantity)||quantity<1||quantity>100) return json({error:"Gere entre 1 e 100 códigos por vez."},400,origin);
      const generated=Array.from({length:quantity},()=>newCode(plan));
      const rows=await Promise.all(generated.map(async code=>({code_hash:await sha(code),plan_id:plan,duration_days:days,created_by:actor.id})));
      const {data,error}=await admin.from("conversor_redeem_codes").insert(rows).select("id,plan_id,duration_days,created_at");
      if(error) throw error;
      return json({success:true,codes:generated,records:data??[]},200,origin);
    }

    if(action==="codes"){
      const {data,error}=await admin.from("conversor_redeem_codes")
        .select("id,plan_id,duration_days,created_at,redeemed_by,redeemed_at,canceled_at")
        .order("created_at",{ascending:false}).limit(300);
      if(error) throw error;
      const rows=data??[];
      const ids=[...new Set(rows.map(x=>x.redeemed_by).filter(Boolean))] as string[];
      const {data:profiles,error:profileError}=ids.length?await admin.from("profiles").select("id,username").in("id",ids):{data:[],error:null};
      if(profileError) throw profileError;
      const map=new Map((profiles??[]).map(p=>[p.id,p.username]));
      return json({codes:rows.map(x=>({...x,redeemed_username:x.redeemed_by?map.get(x.redeemed_by)??"":""}))},200,origin);
    }

    if(action==="cancel_code"){
      const id=String(body.id??"");
      if(!id) return json({error:"Código não informado."},400,origin);
      const {data,error}=await admin.from("conversor_redeem_codes").update({canceled_at:new Date().toISOString()})
        .eq("id",id).is("redeemed_at",null).is("canceled_at",null).select("id").maybeSingle();
      if(error) throw error;
      if(!data) return json({error:"Este código já foi resgatado, cancelado ou não existe."},409,origin);
      return json({success:true},200,origin);
    }

    if(action==="ban"||action==="unban"){
      const userId=String(body.user_id??"");
      if(!userId||userId===actor.id) return json({error:"Não é permitido banir a própria conta."},400,origin);
      const {data:target,error:targetError}=await admin.auth.admin.getUserById(userId);
      if(targetError||!target.user) return json({error:"Usuário não encontrado."},404,origin);
      const {data:ownerTag,error:ownerTagError}=await admin.from("user_tags").select("id").eq("user_id",userId).eq("tag","dono").maybeSingle();
      if(ownerTagError) throw ownerTagError;
      if(ownerTag) return json({error:"Contas com a tag dono não podem ser banidas."},403,origin);
      if(action==="ban"){
        const reason=String(body.reason??"").trim().slice(0,500);
        const {error}=await admin.auth.admin.updateUserById(userId,{
          ban_duration:"876000h",
          app_metadata:{...(target.user.app_metadata??{}),conversorfs_banned:true,conversorfs_ban_reason:reason}
        });
        if(error) throw error;
      }else{
        const {error}=await admin.auth.admin.updateUserById(userId,{
          ban_duration:"none",
          app_metadata:{...(target.user.app_metadata??{}),conversorfs_banned:false,conversorfs_ban_reason:null}
        });
        if(error) throw error;
      }
      return json({success:true},200,origin);
    }

    return json({error:"Ação administrativa desconhecida."},400,origin);
  }catch(error){
    console.error("admin-dashboard:",error);
    const message=error instanceof Error?error.message:"Falha ao executar operação administrativa.";
    const status=message.includes("Acesso permitido")?403:message.includes("Sessão inválida")?401:500;
    return json({error:message},status,origin);
  }
});
