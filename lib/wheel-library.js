/* ======================================================================
   lib/wheel-library.js — integração com o Supabase (somente no servidor).

   • Biblioteca de rodas: bucket PRIVADO já existente "biblioteca-rodas". Nada daqui é entregue ao navegador:
     o acesso usa a SERVICE ROLE KEY, que só existe nas variáveis de ambiente da Vercel.
   • Armazenamento temporário do ZIP enviado e do ZIP convertido: pasta "_temp/" (links assinados e curtos).
     Por padrão fica dentro do próprio bucket "biblioteca-rodas" (nenhum bucket novo é criado). Se preferir
     separar, defina MOD_TEMP_BUCKET com o nome de um bucket que você mesmo criou.
   • Identificação das rodas citadas no mod ($data do jogo base). A substituição automática ainda NÃO é feita:
     esta etapa só identifica as referências e procura candidatos na biblioteca.

   Variáveis de ambiente:
     SUPABASE_URL                 (obrigatória)
     SUPABASE_SERVICE_ROLE_KEY    (obrigatória, nunca no navegador)
     WHEEL_LIBRARY_BUCKET         (opcional, padrão "biblioteca-rodas")
     WHEEL_LIBRARY_PREFIX         (opcional, pasta da biblioteca dentro do bucket; padrão: raiz)
     MOD_TEMP_BUCKET              (opcional, padrão = bucket da biblioteca)
   ====================================================================== */
import {createClient} from '@supabase/supabase-js';

export const LIBRARY_BUCKET = process.env.WHEEL_LIBRARY_BUCKET || 'biblioteca-rodas';
export const LIBRARY_PREFIX = (process.env.WHEEL_LIBRARY_PREFIX || '').replace(/^\/+|\/+$/g, '');
export const TEMP_BUCKET = process.env.MOD_TEMP_BUCKET || LIBRARY_BUCKET;
export const TEMP_ROOT = '_temp';
export const TEMP_IN = TEMP_ROOT + '/in';
export const TEMP_OUT = TEMP_ROOT + '/out';

let client = null;
export function getSupabase(){
  if (client) return client;
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase não configurado: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY na Vercel.');
  client = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}});
  return client;
}

/* ---------------------------------------------------------------------
   Armazenamento temporário (ZIP enviado / ZIP convertido)
   --------------------------------------------------------------------- */
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* só aceita caminhos de entrada gerados por /api/upload-url: impede ler a biblioteca ou outros arquivos */
export function isValidInputPath(p){
  const m = typeof p === 'string' && p.match(/^_temp\/in\/([^/]+)\.zip$/);
  return !!(m && ID_RE.test(m[1]));
}

export async function createUploadTarget(id){
  const path = TEMP_IN + '/' + id + '.zip';
  const {data, error} = await getSupabase().storage.from(TEMP_BUCKET).createSignedUploadUrl(path);
  if (error) throw new Error('não foi possível preparar o envio: ' + error.message);
  return {path, signedUrl: data.signedUrl};
}

export async function downloadTemp(path){
  const {data, error} = await getSupabase().storage.from(TEMP_BUCKET).download(path);
  if (error || !data) throw new Error('arquivo enviado não encontrado (envie o ZIP novamente): ' + (error ? error.message : ''));
  return Buffer.from(await data.arrayBuffer());
}

export async function saveOutput(id, buffer, downloadName){
  const sb = getSupabase(), path = TEMP_OUT + '/' + id + '.zip';
  const up = await sb.storage.from(TEMP_BUCKET).upload(path, buffer, {contentType: 'application/zip', upsert: true});
  if (up.error) throw new Error('não foi possível guardar o ZIP convertido: ' + up.error.message);
  const sig = await sb.storage.from(TEMP_BUCKET).createSignedUrl(path, 900, {download: downloadName});
  if (sig.error) throw new Error('não foi possível gerar o link de download: ' + sig.error.message);
  return {path, url: sig.data.signedUrl};
}

export async function removeTemp(paths){
  try { await getSupabase().storage.from(TEMP_BUCKET).remove(paths.filter(Boolean)); } catch (e) { /* limpeza é opcional */ }
}

/* apaga arquivos temporários com mais de maxAgeMs (chamado a cada novo envio) */
export async function cleanupTemp(maxAgeMs){
  try {
    const sb = getSupabase().storage.from(TEMP_BUCKET), old = [], now = Date.now();
    for (const dir of [TEMP_IN, TEMP_OUT]){
      const {data} = await sb.list(dir, {limit: 1000});
      for (const f of data || []){
        const t = Date.parse(f.created_at || f.updated_at || '');
        if (f.name && t && now - t > maxAgeMs) old.push(dir + '/' + f.name);
      }
    }
    if (old.length) await sb.remove(old);
  } catch (e) { /* limpeza é opcional */ }
}

/* ---------------------------------------------------------------------
   Identificação das rodas do mod
   --------------------------------------------------------------------- */
const WHEEL_WORDS = /wheel|tire|tyre|rim|hub/i;

/* Procura em todos os .xml/.i3d do ZIP as referências "$data/…" ligadas a rodas/pneus/aros.
   Devolve [{ref, files:[arquivos do mod que a citam]}]. Não altera nada no ZIP. */
export async function identifyWheelRefs(zip){
  const map = new Map();
  for (const n of Object.keys(zip.files)){
    if (zip.files[n].dir || !/\.(xml|i3d)$/i.test(n)) continue;
    const text = await zip.file(n).async('string');
    for (const m of text.matchAll(/\$data\/[^"'<>\s]+/g)){
      if (!WHEEL_WORDS.test(m[0])) continue;
      if (!map.has(m[0])) map.set(m[0], new Set());
      map.get(m[0]).add(n);
    }
  }
  return [...map].map(([ref, files]) => ({ref, files: [...files]}));
}

/* ---------------------------------------------------------------------
   Biblioteca privada
   --------------------------------------------------------------------- */
/* lista (recursivamente) os arquivos da biblioteca; ignora a pasta temporária */
export async function listLibraryFiles(){
  const sb = getSupabase().storage.from(LIBRARY_BUCKET), files = [], queue = [LIBRARY_PREFIX];
  while (queue.length){
    const dir = queue.shift();
    for (let offset = 0; ; offset += 1000){
      const {data, error} = await sb.list(dir, {limit: 1000, offset});
      if (error) throw new Error('não foi possível ler a biblioteca de rodas: ' + error.message);
      if (!data || !data.length) break;
      for (const it of data){
        const full = dir ? dir + '/' + it.name : it.name;
        if (full === TEMP_ROOT || full.startsWith(TEMP_ROOT + '/')) continue;
        if (it.id === null || it.id === undefined) queue.push(full);          // pasta
        else files.push({path: full, size: it.metadata && it.metadata.size});
      }
      if (data.length < 1000) break;
    }
  }
  return files;
}

const baseName = p => String(p).split('/').pop().toLowerCase();
const stem = p => baseName(p).replace(/\.[^.]+$/, '');

/* Para cada roda identificada, procura na biblioteca arquivos com o mesmo nome (ou o mesmo nome sem extensão).
   Devolve {available, wheels:[{ref, files, candidates:[caminhos na biblioteca]}], libraryCount}.
   Se a biblioteca não puder ser lida, available=false e o erro vem em "error" (a conversão continua). */
export async function matchWheels(refs){
  const out = {available: false, wheels: refs.map(r => ({ref: r.ref, files: r.files, candidates: []})), libraryCount: 0, error: null};
  if (!refs.length) { out.available = true; return out; }
  try {
    const lib = await listLibraryFiles();
    out.available = true; out.libraryCount = lib.length;
    const byBase = new Map(), byStem = new Map();
    for (const f of lib){
      (byBase.get(baseName(f.path)) || byBase.set(baseName(f.path), []).get(baseName(f.path))).push(f.path);
      (byStem.get(stem(f.path)) || byStem.set(stem(f.path), []).get(stem(f.path))).push(f.path);
    }
    for (const w of out.wheels){
      const exact = byBase.get(baseName(w.ref));
      w.candidates = (exact && exact.length ? exact : byStem.get(stem(w.ref)) || []).slice(0, 10);
    }
  } catch (e) { out.error = e.message; }
  return out;
}

/* Baixa UM arquivo da biblioteca, só dentro do servidor. Reservado para a futura substituição automática
   (ainda não é chamado pela conversão). */
export async function downloadLibraryFile(path){
  const {data, error} = await getSupabase().storage.from(LIBRARY_BUCKET).download(path);
  if (error || !data) throw new Error('arquivo da biblioteca não encontrado: ' + path);
  return new Uint8Array(await data.arrayBuffer());
}
