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
  const html = await file.text();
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
    const password = body?.password;
    const accessToken = body?.accessToken;

    if (password !== undefined && (typeof password !== "string" || password.length > 256)) {
      return response({ error: "Senha inválida." }, 400);
    }
    if (accessToken !== undefined && (typeof accessToken !== "string" || accessToken.length > 4096)) {
      return response({ error: "Sessão inválida." }, 400);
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
    if (accessToken) {
      const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
      if (!authError && authData?.user?.id) {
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
        if (ownerTag?.tag === "dono") {
          return await createProtectedPage(supabase);
        }
      }
    }

    // Usuários sem a tag "dono" precisam informar a senha.
    if (typeof password !== "string" || password.length < 1) {
      return response({ requiresPassword: true });
    }

    const expectedPassword = Deno.env.get("FS22_SHARED_PASSWORD");
    const rateSecret = Deno.env.get("FS22_RATE_LIMIT_SECRET");
    if (!expectedPassword || !rateSecret) {
      console.error("Configuração de senha/limite ausente.");
      return response({ error: "Serviço temporariamente indisponível." }, 500);
    }

    const ip =
      req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    const ipHash = await sha256(`${rateSecret}:${ip}`);

    const { data: allowed, error: limitError } = await supabase
      .schema("fs22_private")
      .rpc("check_attempt", { p_ip_hash: ipHash });

    if (limitError) {
      console.error("Erro no controle de tentativas:", limitError.message);
      return response({ error: "Não foi possível validar o acesso." }, 500);
    }
    if (allowed !== true) {
      return response({ error: "Muitas tentativas. Aguarde 15 minutos." }, 429);
    }

    const valid = await safeCompare(password, expectedPassword);
    const { error: logError } = await supabase
      .schema("fs22_private")
      .rpc("log_attempt", { p_ip_hash: ipHash, p_success: valid });

    if (logError) {
      console.error("Erro ao registrar tentativa:", logError.message);
      return response({ error: "Não foi possível concluir a validação." }, 500);
    }
    if (!valid) return response({ error: "Senha incorreta." }, 401);

    return await createProtectedPage(supabase);
  } catch (error) {
    console.error("Erro interno:", error);
    return response({ error: "Erro ao processar solicitação." }, 400);
  }
});
