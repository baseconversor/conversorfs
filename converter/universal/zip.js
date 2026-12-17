/* zip.js — leitura e gravação de ZIP (usa os streams de compressão do navegador / Node 18+). */
(function (G) {
'use strict';
const S = G.Shapes10to7 || (G.Shapes10to7 = {});
const utf8 = new TextDecoder('utf-8', { fatal: true });
const LIMIT = 1024 * 1024 * 1024; // proteção contra ZIP malicioso

/* ---------- streams zlib nativos (navegador e Node 18+) ---------- */
async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}
const deflate = (b, fmt) => pipe(b, new CompressionStream(fmt || 'deflate'));
const inflate = (b, fmt) => pipe(b, new DecompressionStream(fmt || 'deflate'));

const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function decodeName(raw) { try { return utf8.decode(raw); } catch (e) { return Array.from(raw, c => String.fromCharCode(c)).join(''); } }

async function readZip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('ZIP inválido (diretório central não encontrado)');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true), total = 0;
  if (count === 0xffff || p === 0xffffffff) throw new Error('ZIP64 não suportado');
  const files = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP corrompido');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
    const rawName = u8.slice(p + 46, p + 46 + nlen), name = decodeName(rawName).replace(/\\/g, '/');
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    if (flags & 1) throw new Error('ZIP com senha não suportado');
    if (/^\/|(^|\/)\.\.(\/|$)/.test(name)) throw new Error('Caminho inseguro no ZIP: ' + name);
    total += usize;
    if (total > LIMIT) throw new Error('Conteúdo do ZIP passa de 1 GB');
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const comp = u8.subarray(start, start + csize);
    let data;
    if (method === 0) data = comp.slice();
    else if (method === 8) data = await S.inflate(comp, 'deflate-raw');
    else throw new Error('Compressão ZIP ' + method + ' não suportada: ' + name);
    if (data.length !== usize || S.crc32(data) !== crc) throw new Error('Arquivo corrompido no ZIP: ' + name);
    files.push({ name, data });
  }
  return files;
}

async function writeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  if (files.length > 65534) throw new Error('Arquivos demais para um ZIP');
  for (const f of files) {
    const name = enc.encode(f.name), crc = S.crc32(f.data);
    let body = f.data, method = 0;
    if (!/\.(png|ogg|jpg|zip)$/i.test(f.name)) { const c = await S.deflate(f.data, 'deflate-raw'); if (c.length < f.data.length) { body = c; method = 8; } }
    const head = (sig, size) => {
      const h = new Uint8Array(size), dv = new DataView(h.buffer);
      let o = sig === 0x04034b50 ? 4 : 6;
      dv.setUint32(0, sig, true);
      if (o === 6) dv.setUint16(4, 20, true);
      dv.setUint16(o, 20, true); dv.setUint16(o + 2, 0x800, true); dv.setUint16(o + 4, method, true); dv.setUint16(o + 8, 0x21, true);
      dv.setUint32(o + 10, crc, true); dv.setUint32(o + 14, body.length, true); dv.setUint32(o + 18, f.data.length, true); dv.setUint16(o + 22, name.length, true);
      return h;
    };
    const local = head(0x04034b50, 30), cd = head(0x02014b50, 46);
    new DataView(cd.buffer).setUint32(42, offset, true);
    parts.push(local, name, body); central.push(cd, name);
    offset += 30 + name.length + body.length;
  }
  const size = central.reduce((n, b) => n + b.length, 0), end = new Uint8Array(22), dv = new DataView(end.buffer);
  dv.setUint32(0, 0x06054b50, true); dv.setUint16(8, files.length, true); dv.setUint16(10, files.length, true);
  dv.setUint32(12, size, true); dv.setUint32(16, offset, true);
  return new Uint8Array(await new Blob([...parts, ...central, end]).arrayBuffer());
}

Object.assign(S, { readZip, writeZip, deflate, inflate, crc32 });
})(typeof self !== 'undefined' ? self : globalThis);
