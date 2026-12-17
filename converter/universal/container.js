/* container.js — cabeçalho, cifra e lista de entidades do .i3d.shapes (versões 7 e 10).
 * Cifra portada de Donkie/I3DShapesTool (MIT). */
(function (G) {
'use strict';
const S = G.Shapes10to7 || (G.Shapes10to7 = {});

/* Cada chamada é uma "leitura" própria: começa em um bloco de 64 bytes novo do fluxo de chave. */
function cipher(data, seed, block) {
  const key = S.KEY_TABLE.slice(seed * 16, seed * 16 + 16);
  const out = new Uint8Array(data.length), k = new Uint32Array(16), t = new Uint32Array(16);
  const rol = (v, n) => (v << n | v >>> (32 - n)) >>> 0;
  const a = (i1, i2, i3, i4) => {
    t[i3] ^= rol(t[i2] + t[i1] >>> 0, 7); t[i4] ^= rol(t[i3] + t[i1] >>> 0, 9);
    t[i2] ^= rol(t[i3] + t[i4] >>> 0, 13); t[i1] ^= rol(t[i2] + t[i4] >>> 0, 18);
  };
  const b = (i1, i2, i3, i4) => {
    t[i3] ^= rol(t[i2] + t[i1] >>> 0, 7); t[i4] ^= rol(t[i2] + t[i3] >>> 0, 9);
    t[i1] ^= rol(t[i3] + t[i4] >>> 0, 13); t[i2] ^= rol(t[i4] + t[i1] >>> 0, 18);
  };
  for (let o = 0; o < data.length; o += 64, block++) {
    k.set(key); k[8] = block >>> 0; k[9] = Math.floor(block / 4294967296) >>> 0;
    t.set(k);
    for (let r = 0; r < 10; r++) {
      a(0, 12, 4, 8); a(5, 1, 9, 13); a(10, 6, 14, 2); a(15, 11, 3, 7);
      b(3, 0, 1, 2); b(4, 5, 6, 7); a(10, 9, 11, 8); b(14, 15, 12, 13);
    }
    for (let j = 0; j < 16; j++) k[j] = k[j] + t[j] >>> 0;
    for (let i = 0, n = Math.min(64, data.length - o); i < n; i++) out[o + i] = data[o + i] ^ (k[i >> 2] >>> ((i & 3) * 8));
  }
  return out;
}

function readContainer(u8) {
  if (u8.length < 8) throw new Error('Arquivo curto demais para ser .i3d.shapes');
  const version = u8[0], seed = u8[2];
  if (version < 4 || u8[1] !== 0 || u8[3] !== 0) throw new Error('Cabeçalho .i3d.shapes não reconhecido');
  let pos = 4, block = 0;
  const read = n => {
    if (n < 0 || pos + n > u8.length) throw new Error('Arquivo truncado na posição ' + pos);
    const d = cipher(u8.subarray(pos, pos + n), seed, block);
    pos += n; block += Math.ceil(n / 64);
    return d;
  };
  const i32 = () => new DataView(read(4).buffer).getInt32(0, true);
  const count = i32();
  if (count < 0 || count > 1e6) throw new Error('Contagem de entidades inválida (cifra ou versão diferente)');
  const entities = [];
  for (let i = 0; i < count; i++) {
    const type = i32(), size = i32();
    entities.push({ type, data: read(size) });
  }
  if (pos !== u8.length) throw new Error((u8.length - pos) + ' bytes sobrando depois da última entidade');
  return { version, seed, entities };
}

function writeContainer({ version, seed, entities }) {
  const total = 8 + entities.reduce((n, e) => n + 8 + e.data.length, 0);
  const out = new Uint8Array(total);
  out.set([version, 0, seed, 0]);
  let pos = 4, block = 0;
  const write = d => { out.set(cipher(d, seed, block), pos); pos += d.length; block += Math.ceil(d.length / 64); };
  const i32 = v => { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v, true); write(b); };
  i32(entities.length);
  for (const e of entities) { i32(e.type); i32(e.data.length); write(e.data); }
  return out;
}
Object.assign(S, { cipher, readContainer, writeContainer });
})(typeof self !== 'undefined' ? self : globalThis);
