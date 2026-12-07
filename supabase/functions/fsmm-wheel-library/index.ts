import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const BUCKET = "biblioteca-rodas";
const ROOT = "data/shared/wheels";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}
function validLibraryPath(value: unknown, allowFolder: boolean): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim().replace(/^\/+|\/+$/g, "");
  if (!path || path.includes("\\") || path.includes("%") || path.includes("\0")) return null;
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) return null;
  if (path !== ROOT && !path.startsWith(ROOT + "/")) return null;
  if (!allowFolder && path === ROOT) return null;
  return path;
}
function attrs(source: string) {
  const out: Record<string, string> = {};
  for (const m of source.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)) out[m[1]] = m[2];
  return out;
}
function tagBlock(source: string, tag: string): string | null {
  const match = new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)<\\/" + tag + ">", "i").exec(source);
  return match?.[1] ?? null;
}
function tagAttrs(source: string, tag: string): Record<string, string> | null {
  const match = new RegExp("<" + tag + "\\b([^>]*)\\/?\\s*>", "i").exec(source);
  return match ? attrs(match[1]) : null;
}
function parseWheel(path: string, source: string) {
  // Não depende de pasta/nome do arquivo: confirma a raiz XML e lê o bloco default.
  const clean = source.replace(/^\uFEFF/, "").replace(/<!--[\\s\\S]*?-->/g, "");
  const root = /<wheel(?:\\s|>)/i.exec(clean);
  if (!root) return null;
  const wheelXml = clean.slice(root.index);
  const def = tagBlock(wheelXml, "default");
  if (!def) return null;
  const physics = tagAttrs(def, "physics");
  const tire = tagAttrs(def, "tire");
  if (!physics || !tire) return null;
  const radius = Number(String(physics.radius ?? "").replace(",", "."));
  const width = Number(String(physics.width ?? "").replace(",", "."));
  if (!(radius > 0 && radius < 5 && width > 0 && width < 3)) return null;
  const group = /\\/crawlers\\//i.test(path) ? "crawler" : "wheel";
  return {
    path, wheel_group: group, radius, width,
    tire_type: physics.tireType || tire.tireType || tire.type || null,
    tire_filename: tire.filename || null,
    i3d_path: tire.filename || null
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  const token = (req.headers.get("Authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "Faça login para acessar a biblioteca." }, 401);
  const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Serviço temporariamente indisponível." }, 500);
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Sessão inválida ou expirada. Entre novamente." }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Requisição inválida." }, 400); }
  const action = body.action;
  const storage = admin.storage.from(BUCKET);

  if (action === "catalog") {
    const { data: state } = await admin.from("fs22_wheel_catalog_state").select("*").eq("id", "current").maybeSingle();
    if (state?.completed_at && body.refresh !== true) {
      const { data, error } = await admin.from("fs22_wheel_catalog").select("path,wheel_group,radius,width,tire_type,tire_filename,i3d_path,scanned_at").order("path");
      if (error) return json({ error: "Não foi possível consultar o catálogo de rodas." }, 500);
      // Um índice concluído sem nenhuma roda válida não pode ficar preso no cache vazio.
      if ((data?.length ?? 0) > 0) {
        return json({ ok: true, cached: true, done: true, total: data.length, items: data });
      }
      const { error: resetError } = await admin.from("fs22_wheel_catalog_state").update({
        next_offset: 0, completed_at: null, updated_at: new Date().toISOString()
      }).eq("id", "current");
      if (resetError) return json({ error: "Não foi possível reiniciar a indexação vazia." }, 500);
    }

    // Storage.list é usado em vez de consultar storage.objects diretamente:
    // isso funciona mesmo quando o schema storage não está exposto na Data API.
    const folders = [ROOT], visited = new Set<string>(), paths: string[] = [];
    while (folders.length) {
      const folder = folders.shift()!;
      if (visited.has(folder)) continue;
      visited.add(folder);
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await storage.list(folder, {
          limit: 100, offset, sortBy: { column: "name", order: "asc" }
        });
        if (error) return json({ error: "Falha ao percorrer a biblioteca de rodas." }, 500);
        for (const item of data ?? []) {
          const child = folder + "/" + item.name;
          const isFolder = item.id === null && !item.metadata;
          if (isFolder) {
            if (!/\/hubs$/i.test(child)) folders.push(child);
          } else if (/\.xml$/i.test(item.name) && !/\/hubs\//i.test(child)) {
            paths.push(child);
          }
        }
        if (!data || data.length < 100) break;
      }
    }
    paths.sort();

    let current = state;
    if (!current) {
      const { data: created, error: createError } = await admin.from("fs22_wheel_catalog_state")
        .insert({ id: "current", next_offset: 0, source_total: paths.length }).select("*").single();
      if (createError) {
        const { data: existing } = await admin.from("fs22_wheel_catalog_state").select("*").eq("id", "current").maybeSingle();
        if (!existing) return json({ error: "Não foi possível iniciar a indexação da biblioteca." }, 500);
        current = existing;
      } else current = created;
    } else if (Number(current.source_total) !== paths.length) {
      const { data: reset, error } = await admin.from("fs22_wheel_catalog_state")
        .update({ next_offset: 0, source_total: paths.length, completed_at: null, updated_at: new Date().toISOString() })
        .eq("id", "current").select("*").single();
      if (error) return json({ error: "Não foi possível atualizar o índice da biblioteca." }, 500);
      current = reset;
    }

    const offset = Number(current.next_offset) || 0;
    const batchPaths = paths.slice(offset, offset + 40);
    const found: Record<string, unknown>[] = [];
    for (let i = 0; i < batchPaths.length; i += 8) {
      const batch = batchPaths.slice(i, i + 8);
      const parsed = await Promise.all(batch.map(async (path) => {
        const { data: blob, error } = await storage.download(path);
        if (error || !blob) return null;
        try { return parseWheel(path, await blob.text()); } catch { return null; }
      }));
      for (const item of parsed) if (item) found.push(item);
    }
    if (found.length) {
      const { error } = await admin.from("fs22_wheel_catalog").upsert(found, { onConflict: "path" });
      if (error) return json({ error: "Não foi possível salvar o índice da biblioteca." }, 500);
    }
    const nextOffset = offset + batchPaths.length;
    const done = nextOffset >= paths.length;
    const { error: stateError } = await admin.from("fs22_wheel_catalog_state").update({
      next_offset: nextOffset, completed_at: done ? new Date().toISOString() : null, updated_at: new Date().toISOString()
    }).eq("id", "current");
    if (stateError) return json({ error: "Não foi possível atualizar o progresso do catálogo." }, 500);
    let responseItems = found;
    if (done) {
      const { data: allItems, error: catalogError } = await admin.from("fs22_wheel_catalog")
        .select("path,wheel_group,radius,width,tire_type,tire_filename,i3d_path,scanned_at").order("path");
      if (catalogError) return json({ error: "Não foi possível finalizar a leitura do catálogo." }, 500);
      responseItems = allItems ?? found;
    }
    return json({ ok: true, cached: false, done, processed: nextOffset, sourceTotal: paths.length, added: found.length, items: responseItems });
  }

  if (action === "list") {
    const folder = validLibraryPath(body.folder ?? ROOT, true);
    if (!folder) return json({ error: "Pasta não permitida." }, 400);
    const limit = Math.min(Math.max(Number(body.limit) || 100, 1), 100);
    const offset = Math.max(Number(body.offset) || 0, 0);
    const search = typeof body.search === "string" ? body.search.trim().slice(0, 100) : undefined;
    const { data, error } = await storage.list(folder, {
      limit, offset, sortBy: { column: "name", order: "asc" }, ...(search ? { search } : {})
    });
    if (error) return json({ error: "Não foi possível carregar esta pasta." }, 500);
    return json({ ok: true, userId: authData.user.id, folder, items: (data ?? []).map((item) => ({
      name: item.name, id: item.id ?? null, metadata: item.metadata ?? null,
      created_at: item.created_at ?? null, updated_at: item.updated_at ?? null, last_accessed_at: item.last_accessed_at ?? null
    })), limit, offset });
  }
  if (action === "signed-url") {
    const path = validLibraryPath(body.path, false);
    if (!path || path === ROOT || path.endsWith("/")) return json({ error: "Arquivo não permitido." }, 400);
    const { data, error } = await storage.createSignedUrl(path, 60);
    if (error || !data?.signedUrl) return json({ error: "Não foi possível preparar o download deste arquivo." }, 404);
    return json({ ok: true, path, signedUrl: data.signedUrl, expiresIn: 60 });
  }
  return json({ error: "Ação desconhecida." }, 400);
});