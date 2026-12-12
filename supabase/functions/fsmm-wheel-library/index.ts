import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// A biblioteca de rodas foi desativada. Esta função permanece como bloqueio
// explícito para impedir que versões antigas do FS MOD MANAGER acessem o bucket.
Deno.serve((_req: Request) => new Response(JSON.stringify({
  error: "A biblioteca de rodas foi desativada pelo administrador."
}), {
  status: 410,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  }
}));
