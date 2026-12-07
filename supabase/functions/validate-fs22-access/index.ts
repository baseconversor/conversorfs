import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(data: object, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function safeCompare(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256(a), sha256(b)]);
  let difference = 0;
  for (let i = 0; i < hashA.length; i++) {
    difference |= hashA.charCodeAt(i) ^ hashB.charCodeAt(i);
  }
  return difference === 0;
}

async function createProtectedPage(supabase: ReturnType<typeof createClient>) {
  const { data: file, error } = await supabase.storage
    .from("fs22-protected")
    .download("fs22-to-fs19.html");

  if (error || !file) {
    console.error("Erro no arquivo protegido:", error?.message);
    return response({ error: "Arquivo protegido indisponível." }, 500);
  }

  // Entrega o conteúdo já autorizado como HTML real, evitando que o browser
  // mostre o código-fonte por causa do MIME type salvo no Storage.
  let html = await file.text();
  const sharedUi = `
<style id="conversorfs-protected-ui">
  html[data-theme="light"] button,html[data-theme="light"] .button,html[data-theme="light"] [role="button"]{color:#202124!important}
  html[data-theme="dark"] button,html[data-theme="dark"] .button,html[data-theme="dark"] [role="button"]{color:#fff!important}
  #fs22BackButton{display:inline-flex;align-items:center;justify-content:center;min-height:40px;margin:0 0 12px;padding:9px 14px;border:1px solid rgba(255,119,20,.48);border-radius:10px;background:rgba(255,119,20,.12);font:700 13px system-ui,sans-serif;cursor:pointer}
</style>
<script>
(function(){
  try{var saved=localStorage.getItem("conversorfs-theme");document.documentElement.setAttribute("data-theme",saved==="light"?"light":"dark");}
  catch(_){document.documentElement.setAttribute("data-theme","dark");}
  document.addEventListener("DOMContentLoaded",function(){
    if(document.getElementById("fs22BackButton"))return;
    var button=document.createElement("button");button.type="button";button.id="fs22BackButton";button.textContent="← Voltar";button.setAttribute("aria-label","Voltar à página anterior");
    button.addEventListener("click",function(){
      if(history.length>1){history.back();return;}
      try{var previous=document.referrer?new URL(document.referrer):null;if(previous&&previous.origin===location.origin&&previous.href!==location.href)location.assign(previous.href);}catch(_){}
    });
    var wrap=document.querySelector(".wrap")||document.body;wrap.insertBefore(button,wrap.firstChild);
  });
})();
</script>`;
  if(!html.includes('id="conversorfs-protected-ui"')){
    html=html.includes("</head>")?html.replace("</head>",sharedUi+"\\n</head>"):sharedUi+html;
  }
  return new Response(html, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const accessToken = body?.accessToken;
    const action = body?.action;

    if (typeof accessToken !== "string" || accessToken.length < 1 || accessToken.length > 4096) {
      return response({ error: "É necessário entrar em uma conta autorizada." }, 401);
    }
    if (action !== undefined && action !== "check") {
      return response({ error: "Ação inválida." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      console.error("Configuração Supabase ausente.");
      return response({ error: "Serviço temporariamente indisponível." }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // A tag "dono" é consultada no banco usando a identidade autenticada.
    // Não confiar em user_metadata nem em dados enviados pelo navegador.
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData?.user?.id) {
      return response({ error: "Sessão inválida. Entre novamente." }, 401);
    }

    const { data: ownerTag, error: tagError } = await supabase
      .from("user_tags")
      .select("tag")
      .eq("user_id", authData.user.id)
      .eq("tag", "dono")
      .maybeSingle();

    if (tagError) {
      console.error("Erro ao verificar tag de dono:", tagError.message);
      return response({ error: "Não foi possível verificar suas permissões." }, 500);
    }

    if (ownerTag?.tag !== "dono") {
      return response({ allowed: false, error: "Este modo é exclusivo para contas com a tag dono." }, 403);
    }

    if (action === "check") return response({ allowed: true });
    return await createProtectedPage(supabase);
  } catch (error) {
    console.error("Erro interno:", error);
    return response({ error: "Erro ao processar solicitação." }, 400);
  }
});
