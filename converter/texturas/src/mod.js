/* mod.js — ZIP do mod inteiro e atualização de referências em .i3d/.xml/.lua. */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});
const utf8 = new TextDecoder('utf-8', { fatal: true });
const LIMIT = 1024 * 1024 * 1024; // proteção contra ZIP malicioso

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
    else if (method === 8) data = await FS.inflate(comp, 'deflate-raw');
    else throw new Error('Compressão ZIP ' + method + ' não suportada: ' + name);
    if (data.length !== usize || FS.crc32(data) !== crc) throw new Error('Arquivo corrompido no ZIP: ' + name);
    files.push({ name, data });
  }
  return files;
}

async function writeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  if (files.length > 65534) throw new Error('Arquivos demais para um ZIP');
  for (const f of files) {
    const name = enc.encode(f.name), crc = FS.crc32(f.data);
    let body = f.data, method = 0;
    if (!/\.(png|ogg|jpg|zip)$/i.test(f.name)) { const c = await FS.deflate(f.data, 'deflate-raw'); if (c.length < f.data.length) { body = c; method = 8; } }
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

function normalize(p) {
  const out = [];
  for (const s of p.split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s);
  return out.join('/').toLowerCase();
}

/* map: caminho antigo em minúsculas → nova extensão. Só troca a extensão do que foi convertido. */
function rewriteReferences(bytes, filePath, modRoot, map) {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return { data: bytes, count: 0, utf16: true };
  // latin1: cada byte vira um caractere, então o restante do arquivo fica idêntico
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  const dir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/') + 1) : '';
  let count = 0;
  const result = text.replace(/(["'>])([^"'<>\r\n]*?\.(?:dds|png|ast|astc|jpe?g|webp|bmp|tga))(?=["'<])/gi, (all, open, ref) => {
    const rel = decodeName(Uint8Array.from(ref, c => c.charCodeAt(0))).trim().replace(/\\/g, '/').replace(/^\$moddir\$\/?/i, '');
    // Recursos do jogo base ($data/vehicles/...) permanecem intactos.
    // Recursos gerados pelo APK em $data/ConversorFS/ pertencem ao próprio ZIP
    // e precisam acompanhar a extensão realmente produzida pelo motor central.
    const apkPrefix = /^\$data\/ConversorFS\//i;
    const lookupRel = apkPrefix.test(rel) ? rel.replace(/^\$data\//i, '') : rel;
    if (rel.startsWith('$') && !apkPrefix.test(rel)) return all;
    for (const base of (apkPrefix.test(rel) ? [''] : [dir, modRoot])) {
      const ext = map.get(normalize(base + lookupRel));
      if (ext) {
        const next = ref.replace(/\.(dds|png|astc?|jpe?g|webp|bmp|tga)(\s*)$/i, ext + '$2');
        if (next !== ref) count++;
        return open + next;
      }
    }
    return all;
  });
  if (!count) return { data: bytes, count };
  return { data: Uint8Array.from(result, c => c.charCodeAt(0)), count };
}

/*
 * files: [{name, data}]. options.convert(data, name, options) permite rodar em Web Workers.
 * options.references: 'auto' (aponta para a extensão gerada) | 'png' | 'ast' | 'keep'
 */
async function convertMod(files, options) {
  const o = Object.assign({ references: 'auto', convertPNG: true, parallel: 1 }, FS.DEFAULTS, options);
  const convert = o.convert || FS.convertTexture;
  const ext = o.format === 'ast' ? '.ast' : '.png';
  const hasDDS = new Set(files.filter(f => /\.(dds|ast|astc)$/i.test(f.name)).map(f => f.name.toLowerCase().replace(/\.(dds|astc?)$/i, '')));
  const report = { textures: [], errors: [], warnings: [], references: 0 };
  const jobs = [], out = new Map(), map = new Map();
  for (const f of files) {
    const low = f.name.toLowerCase();
    if (/\.(dds|ast|astc)$/i.test(low)) jobs.push(f);
    else if (low.endsWith('.png')) {
      if (hasDDS.has(low.slice(0, -4))) report.warnings.push(f.name + ': existe uma textura DDS/AST com o mesmo nome; ela foi priorizada');
      else jobs.push(f);
    } else if (/\.(jpe?g|webp|bmp|tga)$/i.test(low) && o.convertPNG) {
      if (hasDDS.has(low.slice(0, -4))) report.warnings.push(f.name + ': existe uma textura DDS/AST com o mesmo nome; ela foi priorizada');
      else jobs.push(f);
    }
  }
  const realPNG = new Set(files.filter(f => /\.png$/i.test(f.name)).map(f => f.name.toLowerCase()));
  let next = 0, done = 0;
  const run = async () => {
    while (next < jobs.length) {
      const f = jobs[next++], low = f.name.toLowerCase();
      try {
        const r = await convert(f.data, f.name, o);
        r.name = f.name;
        for (const x of r.outputs) out.set(x.name.toLowerCase(), x);
        report.textures.push(r);
        for (const w of r.warnings) report.warnings.push(f.name + ': ' + w);
        // cubemaps/arrays viram vários arquivos: não há um único destino para a referência
        if (!r.outputs.some(x => x.name.replace(/\.[^.\/\\]*$/, '').toLowerCase() === f.name.replace(/\.[^.\/\\]*$/, '').toLowerCase())) report.warnings.push(f.name + ': gerou faces/camadas separadas; original mantido e referências não alteradas');
        else {
          map.set(normalize(f.name), ext);
          // convenção GIANTS: o .i3d cita .png mesmo quando o arquivo é .dds
          const png = low.slice(0, -4) + '.png';
          if (low.endsWith('.dds') && !realPNG.has(png)) map.set(normalize(png), ext);
        }
      } catch (e) {
        report.errors.push({ name: f.name, message: e.message });
      }
      if (o.onProgress) o.onProgress(++done, jobs.length, f.name);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, o.parallel) }, run));

  const converted = new Set(report.textures.filter(r => map.has(normalize(r.name))).map(r => r.name));
  const refExt = o.references === 'auto' ? ext : o.references === 'keep' ? null : '.' + o.references;
  if (refExt) for (const k of map.keys()) map.set(k, refExt);
  const desc = files.find(f => /(^|\/)moddesc\.xml$/i.test(f.name));
  const root = desc ? desc.name.slice(0, desc.name.lastIndexOf('/') + 1) : '';
  const result = new Map();
  for (const f of files) {
    if (converted.has(f.name)) continue;                 // substituído pela saída
    let data = f.data;
    if (refExt && /\.(i3d|xml|lua)$/i.test(f.name)) {
      const r = rewriteReferences(data, f.name, root, map);
      data = r.data; report.references += r.count;
      if (r.utf16) report.warnings.push(f.name + ': UTF-16, referências não alteradas');
    }
    result.set(f.name.toLowerCase(), { name: f.name, data });
  }
  for (const [k, v] of out) {
    if (result.has(k)) report.warnings.push(v.name + ': já existia no mod e foi substituído pela versão convertida');
    result.set(k, v);
  }
  report.textures.sort((a, b) => a.name.localeCompare(b.name));
  return { files: [...result.values()], report };
}
Object.assign(FS, { readZip, writeZip, rewriteReferences, convertMod });
})(typeof self !== 'undefined' ? self : globalThis);) && !apkPrefix.test(rel)) return all;
    for (const base of (apkPrefix.test(rel) ? [''] : [dir, modRoot])) {
      const ext = map.get(normalize(base + lookupRel));
      if (ext) {
        const next = ref.replace(/\.(dds|png|astc?|jpe?g|webp|bmp|tga)(\s*)$/i, ext + '$2');
        if (next !== ref) count++;
        return open + next;
      }
    }
    return all;
  });
  if (!count) return { data: bytes, count };
  return { data: Uint8Array.from(result, c => c.charCodeAt(0)), count };
}

/*
 * files: [{name, data}]. options.convert(data, name, options) permite rodar em Web Workers.
 * options.references: 'auto' (aponta para a extensão gerada) | 'png' | 'ast' | 'keep'
 */
async function convertMod(files, options) {
  const o = Object.assign({ references: 'auto', convertPNG: true, parallel: 1 }, FS.DEFAULTS, options);
  const convert = o.convert || FS.convertTexture;
  const ext = o.format === 'ast' ? '.ast' : '.png';
  const hasDDS = new Set(files.filter(f => /\.(dds|ast|astc)$/i.test(f.name)).map(f => f.name.toLowerCase().replace(/\.(dds|astc?)$/i, '')));
  const report = { textures: [], errors: [], warnings: [], references: 0 };
  const jobs = [], out = new Map(), map = new Map();
  for (const f of files) {
    const low = f.name.toLowerCase();
    if (/\.(dds|ast|astc)$/i.test(low)) jobs.push(f);
    else if (low.endsWith('.png')) {
      if (hasDDS.has(low.slice(0, -4))) report.warnings.push(f.name + ': existe uma textura DDS/AST com o mesmo nome; ela foi priorizada');
      else jobs.push(f);
    } else if (/\.(jpe?g|webp|bmp|tga)$/i.test(low) && o.convertPNG) {
      if (hasDDS.has(low.slice(0, -4))) report.warnings.push(f.name + ': existe uma textura DDS/AST com o mesmo nome; ela foi priorizada');
      else jobs.push(f);
    }
  }
  const realPNG = new Set(files.filter(f => /\.png$/i.test(f.name)).map(f => f.name.toLowerCase()));
  let next = 0, done = 0;
  const run = async () => {
    while (next < jobs.length) {
      const f = jobs[next++], low = f.name.toLowerCase();
      try {
        const r = await convert(f.data, f.name, o);
        r.name = f.name;
        for (const x of r.outputs) out.set(x.name.toLowerCase(), x);
        report.textures.push(r);
        for (const w of r.warnings) report.warnings.push(f.name + ': ' + w);
        // cubemaps/arrays viram vários arquivos: não há um único destino para a referência
        if (!r.outputs.some(x => x.name.replace(/\.[^.\/\\]*$/, '').toLowerCase() === f.name.replace(/\.[^.\/\\]*$/, '').toLowerCase())) report.warnings.push(f.name + ': gerou faces/camadas separadas; original mantido e referências não alteradas');
        else {
          map.set(normalize(f.name), ext);
          // convenção GIANTS: o .i3d cita .png mesmo quando o arquivo é .dds
          const png = low.slice(0, -4) + '.png';
          if (low.endsWith('.dds') && !realPNG.has(png)) map.set(normalize(png), ext);
        }
      } catch (e) {
        report.errors.push({ name: f.name, message: e.message });
      }
      if (o.onProgress) o.onProgress(++done, jobs.length, f.name);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, o.parallel) }, run));

  const converted = new Set(report.textures.filter(r => map.has(normalize(r.name))).map(r => r.name));
  const refExt = o.references === 'auto' ? ext : o.references === 'keep' ? null : '.' + o.references;
  if (refExt) for (const k of map.keys()) map.set(k, refExt);
  const desc = files.find(f => /(^|\/)moddesc\.xml$/i.test(f.name));
  const root = desc ? desc.name.slice(0, desc.name.lastIndexOf('/') + 1) : '';
  const result = new Map();
  for (const f of files) {
    if (converted.has(f.name)) continue;                 // substituído pela saída
    let data = f.data;
    if (refExt && /\.(i3d|xml|lua)$/i.test(f.name)) {
      const r = rewriteReferences(data, f.name, root, map);
      data = r.data; report.references += r.count;
      if (r.utf16) report.warnings.push(f.name + ': UTF-16, referências não alteradas');
    }
    result.set(f.name.toLowerCase(), { name: f.name, data });
  }
  for (const [k, v] of out) {
    if (result.has(k)) report.warnings.push(v.name + ': já existia no mod e foi substituído pela versão convertida');
    result.set(k, v);
  }
  report.textures.sort((a, b) => a.name.localeCompare(b.name));
  return { files: [...result.values()], report };
}
Object.assign(FS, { readZip, writeZip, rewriteReferences, convertMod });
})(typeof self !== 'undefined' ? self : globalThis);