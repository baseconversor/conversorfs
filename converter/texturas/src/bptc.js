/* bptc.js — decodificadores BC7 e BC6H. */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});

const P2 = [0xcccc,0x8888,0xeeee,0xecc8,0xc880,0xfeec,0xfec8,0xec80,0xc800,0xffec,0xfe80,0xe800,0xffe8,0xff00,0xfff0,0xf000,
0xf710,0x008e,0x7100,0x08ce,0x008c,0x7310,0x3100,0x8cce,0x088c,0x3110,0x6666,0x366c,0x17e8,0x0ff0,0x718e,0x399c,
0xaaaa,0xf0f0,0x5a5a,0x33cc,0x3c3c,0x55aa,0x9696,0xa55a,0x73ce,0x13c8,0x324c,0x3bdc,0x6996,0xc33c,0x9966,0x0660,
0x0272,0x04e4,0x4e40,0x2720,0xc936,0x936c,0x39c6,0x639c,0x9336,0x9cc6,0x817e,0xe718,0xccf0,0x0fcc,0x7744,0xee22];
const P3 = [0xaa685050,0x6a5a5040,0x5a5a4200,0x5450a0a8,0xa5a50000,0xa0a05050,0x5555a0a0,0x5a5a5050,
0xaa550000,0xaa555500,0xaaaa5500,0x90909090,0x94949494,0xa4a4a4a4,0xa9a59450,0x2a0a4250,
0xa5945040,0x0a425054,0xa5a5a500,0x55a0a0a0,0xa8a85454,0x6a6a4040,0xa4a45000,0x1a1a0500,
0x0050a4a4,0xaaa59090,0x14696914,0x69691400,0xa08585a0,0xaa821414,0x50a4a450,0x6a5a0200,
0xa9a58000,0x5090a0a8,0xa8a09050,0x24242424,0x00aa5500,0x24924924,0x24499224,0x50a50a50,
0x500aa550,0xaaaa4444,0x66660000,0xa5a0a5a0,0x50a050a0,0x69286928,0x44aaaa44,0x66666600,
0xaa444444,0x54a854a8,0x95809580,0x96969600,0xa85454a8,0x80959580,0xaa141414,0x96960000,
0xaaaa1414,0xa05050a0,0xa0a5a5a0,0x96000000,0x40804080,0xa9a8a9a8,0xaaaaaa44,0x2a4a5254];
const A2 = [15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,2,8,2,2,8,8,15,2,8,2,2,8,8,2,2,
15,15,6,8,2,8,15,15,2,8,2,2,2,15,15,6,6,2,6,8,15,15,2,2,15,15,15,15,15,2,2,15];
const A3b = [3,3,15,15,8,3,15,15,8,8,6,6,6,5,3,3,3,3,8,15,3,3,6,10,5,8,8,6,8,5,15,15,
8,15,3,5,6,10,8,15,15,3,15,5,15,15,15,15,3,15,5,5,5,8,5,10,5,10,8,13,15,12,3,3];
const A3c = [15,8,8,3,15,15,3,8,15,15,15,15,15,15,15,8,15,8,15,3,15,8,15,8,3,15,6,10,15,15,10,8,
15,3,15,10,10,8,9,10,6,15,8,15,3,6,6,8,15,3,15,15,15,15,15,15,15,15,15,15,3,15,15,8];
const W = [null, null, [0,21,43,64], [0,9,18,27,37,46,55,64], [0,4,9,13,17,21,26,30,34,38,43,47,51,55,60,64]];

let src, base, pos;
function get(n) { // lê n bits (LSB primeiro)
  let v = 0;
  for (let i = 0; i < n; i++, pos++) v |= (src[base + (pos >> 3)] >> (pos & 7) & 1) << i;
  return v;
}
const subsetOf = (ns, part, i) => ns === 1 ? 0 : ns === 2 ? P2[part] >> i & 1 : P3[part] >>> (i * 2) & 3;
const isAnchor = (ns, part, i) => i === 0 || (ns === 2 && i === A2[part]) || (ns === 3 && (i === A3b[part] || i === A3c[part]));

// ns, bits de partição, rotação, seletor, cor, alpha, p-bit por ponta, p-bit por subset, índice, índice2
const M7 = [[3,4,0,0,4,0,1,0,3,0],[2,6,0,0,6,0,0,1,3,0],[3,6,0,0,5,0,0,0,2,0],[2,6,0,0,7,0,1,0,2,0],
            [1,0,2,1,5,6,0,0,2,3],[1,0,2,0,7,8,0,0,2,2],[1,0,0,0,7,7,1,0,4,0],[2,6,0,0,5,5,1,0,2,0]];

function bc7Block(s, o, out) {
  src = s; base = o; pos = 0;
  let mode = 0;
  while (mode < 8 && !get(1)) mode++;
  if (mode === 8) { out.fill(0); return; }
  const [ns, pb, rb, isb, cb, ab, epb, spb, ib, ib2] = M7[mode];
  const part = get(pb), rot = get(rb), isel = get(isb);
  const n = ns * 2, ep = [];
  for (let i = 0; i < n; i++) ep.push([0, 0, 0, 255]);
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) ep[i][c] = get(cb);
  if (ab) for (let i = 0; i < n; i++) ep[i][3] = get(ab);
  const pbits = [];
  if (epb) for (let i = 0; i < n; i++) pbits[i] = get(1);
  if (spb) for (let i = 0; i < ns; i++) pbits[i * 2] = pbits[i * 2 + 1] = get(1);
  const hasP = epb || spb;
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) {
    let bits = c < 3 ? cb : ab;
    if (!bits) continue;
    let v = ep[i][c];
    if (hasP) { v = v << 1 | pbits[i]; bits++; }
    v <<= 8 - bits;
    ep[i][c] = v | v >> bits;
  }
  const idx = [], idx2 = [];
  for (let i = 0; i < 16; i++) idx[i] = get(isAnchor(ns, part, i) ? ib - 1 : ib);
  if (ib2) for (let i = 0; i < 16; i++) idx2[i] = get(i === 0 ? ib2 - 1 : ib2);
  for (let i = 0; i < 16; i++) {
    const sb = subsetOf(ns, part, i), e0 = ep[sb * 2], e1 = ep[sb * 2 + 1];
    let wc = W[ib][idx[i]], wa = wc;
    if (ib2) { const w2 = W[ib2][idx2[i]]; if (isel) wc = w2; else wa = w2; }
    const o4 = i * 4;
    for (let c = 0; c < 4; c++) { const w = c < 3 ? wc : wa; out[o4 + c] = (e0[c] * (64 - w) + e1[c] * w + 32) >> 6; }
    if (rot) { const t = out[o4 + 3], c = o4 + rot - 1; out[o4 + 3] = out[c]; out[c] = t; }
  }
}

/* BC6H: layout de bits de cada modo. Campos: r/g/b + ponta (0..3); d = partição. */
const L = {
 0:  [10,[5,5,5],1,'g2:4 b2:4 b3:4 r0:9-0 g0:9-0 b0:9-0 r1:4-0 g3:4 g2:3-0 g1:4-0 b3:0 g3:3-0 b1:4-0 b3:1 b2:3-0 r2:4-0 b3:2 r3:4-0 b3:3 d:4-0'],
 1:  [7,[6,6,6],1,'g2:5 g3:4 g3:5 r0:6-0 b3:0 b3:1 b2:4 g0:6-0 b2:5 b3:2 g2:4 b0:6-0 b3:3 b3:5 b3:4 r1:5-0 g2:3-0 g1:5-0 g3:3-0 b1:5-0 b2:3-0 r2:5-0 r3:5-0 d:4-0'],
 2:  [11,[5,4,4],1,'r0:9-0 g0:9-0 b0:9-0 r1:4-0 r0:10 g2:3-0 g1:3-0 g0:10 b3:0 g3:3-0 b1:3-0 b0:10 b3:1 b2:3-0 r2:4-0 b3:2 r3:4-0 b3:3 d:4-0'],
 6:  [11,[4,5,4],1,'r0:9-0 g0:9-0 b0:9-0 r1:3-0 r0:10 g3:4 g2:3-0 g1:4-0 g0:10 g3:3-0 b1:3-0 b0:10 b3:1 b2:3-0 r2:3-0 b3:0 b3:2 r3:3-0 g2:4 b3:3 d:4-0'],
 10: [11,[4,4,5],1,'r0:9-0 g0:9-0 b0:9-0 r1:3-0 r0:10 b2:4 g2:3-0 g1:3-0 g0:10 b3:0 g3:3-0 b1:4-0 b0:10 b2:3-0 r2:3-0 b3:1 b3:2 r3:3-0 b3:4 b3:3 d:4-0'],
 14: [9,[5,5,5],1,'r0:8-0 b2:4 g0:8-0 g2:4 b0:8-0 b3:4 r1:4-0 g3:4 g2:3-0 g1:4-0 b3:0 g3:3-0 b1:4-0 b3:1 b2:3-0 r2:4-0 b3:2 r3:4-0 b3:3 d:4-0'],
 18: [8,[6,5,5],1,'r0:7-0 g3:4 b2:4 g0:7-0 b3:2 g2:4 b0:7-0 b3:3 b3:4 r1:5-0 g2:3-0 g1:4-0 b3:0 g3:3-0 b1:4-0 b3:1 b2:3-0 r2:5-0 r3:5-0 d:4-0'],
 22: [8,[5,6,5],1,'r0:7-0 b3:0 b2:4 g0:7-0 g2:5 g2:4 b0:7-0 g3:5 b3:4 r1:4-0 g3:4 g2:3-0 g1:5-0 g3:3-0 b1:4-0 b3:1 b2:3-0 r2:4-0 b3:2 r3:4-0 b3:3 d:4-0'],
 26: [8,[5,5,6],1,'r0:7-0 b3:1 b2:4 g0:7-0 b2:5 g2:4 b0:7-0 b3:5 b3:4 r1:4-0 g3:4 g2:3-0 g1:4-0 b3:0 g3:3-0 b1:5-0 b2:3-0 r2:4-0 b3:2 r3:4-0 b3:3 d:4-0'],
 30: [6,[6,6,6],0,'r0:5-0 g3:4 b3:0 b3:1 b2:4 g0:5-0 g2:5 b2:5 b3:2 g2:4 b0:5-0 g3:5 b3:3 b3:5 b3:4 r1:5-0 g2:3-0 g1:5-0 g3:3-0 b1:5-0 b2:3-0 r2:5-0 r3:5-0 d:4-0'],
 3:  [10,[10,10,10],0,'r0:9-0 g0:9-0 b0:9-0 r1:9-0 g1:9-0 b1:9-0'],
 7:  [11,[9,9,9],1,'r0:9-0 g0:9-0 b0:9-0 r1:8-0 r0:10 g1:8-0 g0:10 b1:8-0 b0:10'],
 11: [12,[8,8,8],1,'r0:9-0 g0:9-0 b0:9-0 r1:7-0 r0:10-11 g1:7-0 g0:10-11 b1:7-0 b0:10-11'],
 15: [16,[4,4,4],1,'r0:9-0 g0:9-0 b0:9-0 r1:3-0 r0:10-15 g1:3-0 g0:10-15 b1:3-0 b0:10-15']
};
const LAYOUT = {};
for (const k in L) {
  const [epbits, delta, tr, desc] = L[k], seq = [];
  for (const tok of desc.split(' ')) {
    const [f, r] = tok.split(':'), [a, b] = r.split('-').map(Number);
    const slot = f === 'd' ? 12 : 'rgb'.indexOf(f[0]) + 3 * +f[1];
    if (b === undefined) seq.push([slot, a]);
    else { const step = a > b ? 1 : -1; for (let i = b; ; i += step) { seq.push([slot, i]); if (i === a) break; } }
  }
  LAYOUT[k] = { epbits, delta, tr, seq };
}
const sext = (v, bits) => v << (32 - bits) >> (32 - bits);

function bc6hBlock(s, o, out, signed, halfToFloat) {
  src = s; base = o; pos = 0;
  let mode = get(2);
  if (mode > 1) mode |= get(3) << 2;
  const m = LAYOUT[mode];
  if (!m) { out.fill(0); return; }
  const f = new Array(13).fill(0);
  for (const [slot, bit] of m.seq) f[slot] |= get(1) << bit;
  const two = (mode & 3) !== 3, part = two ? f[12] : 0, eb = m.epbits, nEp = two ? 4 : 2;
  for (let e = 0; e < nEp; e++) for (let c = 0; c < 3; c++) {
    const i = e * 3 + c;
    if (e === 0) { if (signed) f[i] = sext(f[i], eb); }
    else {
      if (signed || m.tr) f[i] = sext(f[i], m.delta[c]);
      if (m.tr) { f[i] = (f[c] + f[i]) & ((1 << eb) - 1); if (signed) f[i] = sext(f[i], eb); }
    }
  }
  const unq = v => {
    if (!signed) return eb >= 15 ? v : v === 0 ? 0 : v === (1 << eb) - 1 ? 0xffff : ((v << 16) + 0x8000) >> eb;
    if (eb >= 16) return v;
    const neg = v < 0; if (neg) v = -v;
    const u = v === 0 ? 0 : v >= (1 << (eb - 1)) - 1 ? 0x7fff : ((v << 15) + 0x4000) >> (eb - 1);
    return neg ? -u : u;
  };
  for (let i = 0; i < nEp * 3; i++) f[i] = unq(f[i]);
  const ib = two ? 3 : 4;
  const ns = two ? 2 : 1;
  for (let i = 0; i < 16; i++) {
    const w = W[ib][get(isAnchor(ns, part, i) ? ib - 1 : ib)];
    const sb = subsetOf(ns, part, i) * 6;
    for (let c = 0; c < 3; c++) {
      let v = (f[sb + c] * (64 - w) + f[sb + 3 + c] * w + 32) >> 6;
      if (!signed) v = (v * 31) >> 6;
      else v = v < 0 ? (((-v) * 31) >> 5) | 0x8000 : (v * 31) >> 5;
      out[i * 3 + c] = halfToFloat(v);
    }
  }
}
Object.assign(FS, { bc7Block, bc6hBlock });
})(typeof self !== 'undefined' ? self : globalThis);