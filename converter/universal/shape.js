/* shape.js — interpreta e regrava o conteúdo de uma entidade Shape (versões 7 e 10).
 * O layout v7 segue Donkie/I3DShapesTool (MIT). Os dois campos extras da v10 foram descritos por leitores
 * públicos de FS25 e conferidos aqui: o modelo consome todos os bytes das amostras reais (docs/FORMATO.md). */
(function (G) {
'use strict';
const S = G.Shapes10to7 || (G.Shapes10to7 = {});

const OPT = { NORMALS: 1, UV1: 2, UV2: 4, UV3: 8, UV4: 16, COLOR: 32, SKIN: 64, TANGENTS: 128, SINGLE_WEIGHT: 256, GENERIC: 512, KNOWN: 1023 };

function parseShape(data, version) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let p = 0;
  const need = n => { if (n < 0 || p + n > data.length) throw new Error('Entidade truncada na posição ' + p); };
  const take = n => { need(n); const r = data.slice(p, p + n); p += n; return r; };
  const u16 = () => { need(2); const v = dv.getUint16(p, true); p += 2; return v; };
  const u32 = () => { need(4); const v = dv.getUint32(p, true); p += 4; return v; };
  // o preenchimento é guardado para que a regravação seja fiel mesmo se não for zero
  const pads = [];
  const align = n => { pads.push(take((n - p % n) % n)); };

  const s = { pads };
  s.name = take(u32()); align(4); s.id = u32();
  s.bounds = take(16);
  const corners = u32(), nsub = u32(), nv = u32();
  s.options = u32();
  s.vertexCount = nv;
  if (version >= 10) s.vtxCompression = take(4);
  if (corners % 3 || nsub > 65535 || corners > data.length || nv > data.length) throw new Error('Contagens inválidas');
  const o = s.options, nuv = [OPT.UV1, OPT.UV2, OPT.UV3, OPT.UV4].filter(b => o & b).length;
  s.subsets = [];
  for (let i = 0; i < nsub; i++) s.subsets.push({ range: [u32(), u32(), u32(), u32()], density: take(4 * nuv) });
  if (version >= 10) {
    s.slotNames = [];
    for (let i = 0; i < nsub; i++) { s.slotNames.push(take(u16())); align(2); }
    align(4);
  }
  s.indexSize = nv > 65536 ? 4 : 2;
  s.indices = take(corners * s.indexSize); align(4);
  s.positions = take(nv * 12);
  if (o & OPT.NORMALS) s.normals = take(nv * 12);
  if (o & OPT.TANGENTS) s.tangents = take(nv * 16);
  s.uvs = [OPT.UV1, OPT.UV2, OPT.UV3, OPT.UV4].map(b => o & b ? take(nv * 8) : null);
  if (o & OPT.COLOR) s.colors = take(nv * 16);
  if (o & OPT.SKIN) {
    if (!(o & OPT.SINGLE_WEIGHT)) s.blendWeights = take(nv * 16);
    s.blendIndices = take(nv * (o & OPT.SINGLE_WEIGHT ? 1 : 4));
  }
  if (o & OPT.GENERIC) s.generic = take(nv * 4);
  const na = u32();
  if (na > data.length) throw new Error('Quantidade de anexos inválida');
  s.attachments = [];
  for (let i = 0; i < na; i++) {
    const flags = u32(), position = flags & 4 ? take(12) : null;
    s.attachments.push({ flags, position, data: take(u32()) });
  }
  if (p !== data.length) throw new Error((data.length - p) + ' bytes não reconhecidos no fim da entidade');
  return s;
}

function buildShape(s, version) {
  const parts = [];
  let size = 0;
  const put = b => { parts.push(b); size += b.length; };
  const u32 = (...v) => { const b = new Uint8Array(4 * v.length), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(4 * i, x >>> 0, true)); put(b); };
  const align = n => { const k = (n - size % n) % n; if (k) put(new Uint8Array(k)); };

  u32(s.name.length); put(s.name); align(4); u32(s.id);
  put(s.bounds);
  u32(s.indices.length / s.indexSize, s.subsets.length, s.vertexCount, s.options);
  if (version >= 10) put(s.vtxCompression || new Uint8Array(4));
  for (const sub of s.subsets) { u32(...sub.range); put(sub.density); }
  if (version >= 10) {
    for (let i = 0; i < s.subsets.length; i++) {
      const n = (s.slotNames && s.slotNames[i]) || new Uint8Array(0);
      put(Uint8Array.of(n.length & 255, n.length >> 8)); put(n); align(2);
    }
    align(4);
  }
  put(s.indices); align(4);
  for (const k of ['positions', 'normals', 'tangents']) if (s[k]) put(s[k]);
  for (const uv of s.uvs) if (uv) put(uv);
  for (const k of ['colors', 'blendWeights', 'blendIndices', 'generic']) if (s[k]) put(s[k]);
  u32(s.attachments.length);
  for (const a of s.attachments) { u32(a.flags); if (a.position) put(a.position); u32(a.data.length); put(a.data); }

  const out = new Uint8Array(size);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

/* Spline: v7 = flags, n, pontos; a v10 acrescenta um uint32 no fim (atributos por ponto). */
function parseSpline(data, version) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let p = 0;
  const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; };
  const nameLength = u32(), name = data.slice(p, p + nameLength);
  p = Math.ceil((p + nameLength) / 4) * 4;
  const id = u32(), flags = u32(), count = u32();
  if (p + count * 12 > data.length) throw new Error('Spline truncada');
  const points = data.slice(p, p + count * 12); p += count * 12;
  const attributes = version >= 10 ? u32() : 0;
  if (p !== data.length) throw new Error((data.length - p) + ' bytes não reconhecidos no fim da spline');
  return { name, id, flags, points, attributes };
}
function buildSpline(s, version) {
  const head = Math.ceil((4 + s.name.length) / 4) * 4;
  const out = new Uint8Array(head + 12 + s.points.length + (version >= 10 ? 4 : 0)), d = new DataView(out.buffer);
  d.setUint32(0, s.name.length, true); out.set(s.name, 4);
  d.setUint32(head, s.id, true); d.setUint32(head + 4, s.flags, true); d.setUint32(head + 8, s.points.length / 12, true);
  out.set(s.points, head + 12);
  if (version >= 10) d.setUint32(head + 12 + s.points.length, s.attributes, true);
  return out;
}
Object.assign(S, { OPT, parseShape, buildShape, parseSpline, buildSpline });
})(typeof self !== 'undefined' ? self : globalThis);
