/* astc.js — codificador ASTC LDR (blocos 4x4, 5x5, 6x6, 8x8) e contêiner .astc/.ast. */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});

/* Faixas de quantização: [níveis, bits, tem trit, tem quint] */
const RANGES = [[2,1,0,0],[3,0,1,0],[4,2,0,0],[5,0,0,1],[6,1,1,0],[8,3,0,0],[10,1,0,1],[12,2,1,0],[16,4,0,0],[20,2,0,1],
  [24,3,1,0],[32,5,0,0],[40,3,0,1],[48,4,1,0],[64,6,0,0],[80,4,0,1],[96,5,1,0],[128,7,0,0],[160,5,0,1],[192,6,1,0],[256,8,0,0]];
const iseBits = (n, r) => n * r[1] + (r[2] ? Math.ceil(8 * n / 5) : 0) + (r[3] ? Math.ceil(7 * n / 3) : 0);

/* Tabelas inversas de trits/quints, construídas a partir da própria regra de decodificação. */
const TRIT_ENC = new Uint8Array(243), QUINT_ENC = new Uint8Array(125);
for (let T = 255; T >= 0; T--) {
  const bit = i => T >> i & 1;
  let C, t4, t3, t2, t1, t0;
  if ((T >> 2 & 7) === 7) { C = (T >> 5 & 7) << 2 | (T & 3); t4 = t3 = 2; }
  else { C = T & 31; if ((T >> 5 & 3) === 3) { t4 = 2; t3 = bit(7); } else { t4 = bit(7); t3 = T >> 5 & 3; } }
  const c = i => C >> i & 1;
  if ((C & 3) === 3) { t2 = 2; t1 = c(4); t0 = c(3) << 1 | (c(2) & (c(3) ^ 1)); }
  else if ((C >> 2 & 3) === 3) { t2 = 2; t1 = 2; t0 = C & 3; }
  else { t2 = c(4); t1 = C >> 2 & 3; t0 = c(1) << 1 | (c(0) & (c(1) ^ 1)); }
  TRIT_ENC[t0 + 3 * t1 + 9 * t2 + 27 * t3 + 81 * t4] = T;
}
for (let Q = 127; Q >= 0; Q--) {
  const bit = i => Q >> i & 1;
  let q0, q1, q2;
  if ((Q >> 1 & 3) === 3 && (Q >> 5 & 3) === 0) { q2 = bit(0) << 2 | (bit(4) & (bit(0) ^ 1)) << 1 | (bit(3) & (bit(0) ^ 1)); q1 = q0 = 4; }
  else {
    let C;
    if ((Q >> 1 & 3) === 3) { q2 = 4; C = (Q >> 3 & 3) << 3 | (~(Q >> 5) & 3) << 1 | bit(0); }
    else { q2 = Q >> 5 & 3; C = Q & 31; }
    if ((C & 7) === 5) { q1 = 4; q0 = C >> 3 & 3; } else { q1 = C >> 3 & 3; q0 = C & 7; }
  }
  QUINT_ENC[q0 + 5 * q1 + 25 * q2] = Q;
}

/* Desquantização das cores (0..255) para cada faixa. */
function unquantColor(q, r) {
  const [, bits, trit, quint] = r;
  if (!trit && !quint) { let v = 0; for (let s = 8 - bits; s > -bits; s -= bits) v |= s >= 0 ? q << s : q >> -s; return v & 255; }
  const m = q & ((1 << bits) - 1), D = q >> bits, b = i => m >> i & 1;
  const A = b(0) ? 0x1ff : 0, x = b(1), y = b(2), z = b(3), w = b(4), v = b(5);
  let B = 0, C;
  if (trit) switch (bits) {
    case 1: C = 204; break;
    case 2: C = 93; B = x * 0b100010110; break;
    case 3: C = 44; B = y * 0b100001010 | x * 0b010000101; break;
    case 4: C = 22; B = z * 0b100000100 | y * 0b010000010 | x * 0b001000001; break;
    case 5: C = 11; B = w << 8 | z << 7 | y << 6 | x << 5 | w << 1 | z; break;
    default: C = 5; B = v << 8 | w << 7 | z << 6 | y << 5 | x << 4 | v;
  } else switch (bits) {
    case 1: C = 113; break;
    case 2: C = 54; B = x * 0b100001100; break;
    case 3: C = 26; B = y * 0b100000101 | x * 0b010000010; break;
    case 4: C = 13; B = z << 8 | y << 7 | x << 6 | z << 1 | y; break;
    default: C = 6; B = w << 8 | z << 7 | y << 6 | x << 5 | w;
  }
  const T = (D * C + B) ^ A;
  return (A & 0x80) | (T >> 2);
}
const colorCache = new Map();
function colorTables(ri) {
  let t = colorCache.get(ri);
  if (t) return t;
  const r = RANGES[ri], unq = new Uint8Array(r[0]), near = new Uint8Array(256);
  for (let q = 0; q < r[0]; q++) unq[q] = unquantColor(q, r);
  for (let v = 0; v < 256; v++) { let best = 0, bd = 999; for (let q = 0; q < r[0]; q++) { const d = Math.abs(unq[q] - v); if (d < bd) { bd = d; best = q; } } near[v] = best; }
  colorCache.set(ri, t = { unq, near });
  return t;
}

/* Escrita de bits (LSB primeiro) em um bloco de 16 bytes. */
function putBits(buf, pos, val, n) { for (let i = 0; i < n; i++) if (val >> i & 1) buf[(pos + i) >> 3] |= 1 << ((pos + i) & 7); }
function writeISE(buf, start, vals, n, r) {
  const [, bits, trit, quint] = r, end = start + iseBits(n, r);
  let pos = start;
  const put = (v, k) => { putBits(buf, pos, v, Math.max(0, Math.min(k, end - pos))); pos += k; };
  if (!trit && !quint) { for (let i = 0; i < n; i++) put(vals[i], bits); return; }
  const size = trit ? 5 : 3, split = trit ? [2, 2, 1, 2, 1] : [3, 2, 2];
  for (let i = 0; i < n; i += size) {
    let idx = 0, mul = 1;
    for (let k = 0; k < size; k++) { idx += ((i + k < n ? vals[i + k] : 0) >> bits) * mul; mul *= trit ? 3 : 5; }
    let packed = trit ? TRIT_ENC[idx] : QUINT_ENC[idx];
    for (let k = 0; k < size; k++) {
      if (i + k >= n) break;
      put(vals[i + k] & ((1 << bits) - 1), bits);
      put(packed & ((1 << split[k]) - 1), split[k]);
      packed >>= split[k];
    }
  }
}

/* Modo de bloco (11 bits) para grade NxN e peso com 2^wb níveis (wb = 1..3). */
function blockMode(n, wb) {
  const R = wb === 1 ? 2 : wb === 2 ? 4 : 7, r0 = R & 1, r21 = R >> 1;
  if (n === 4) return r21 | r0 << 4 | 2 << 5;                      // W = B+4, H = A+2
  if (n === 5) return r21 | r0 << 4 | 3 << 5 | 1 << 7;
  const A = n - 6, B = n - 6;                                      // W = A+6, H = B+6
  return r21 << 2 | r0 << 4 | A << 5 | 2 << 7 | B << 9;
}
function weightUnq(q, wb) { let v = wb === 1 ? q * 63 : wb === 2 ? q * 21 : q << 3 | q; if (v > 32) v++; return v; }

/* Configurações candidatas por tamanho de bloco (pré-calculadas). */
const cfgCache = new Map();
function buildConfigs(bw, bh, quality) {
  const key = bw + 'x' + bh + quality;
  let c = cfgCache.get(key);
  if (c) return c;
  const grids = bw === 4 ? [[4, 2], [4, 3], [4, 1]] : bw === 5 ? [[4, 2], [4, 3], [5, 2]] : bw === 6 ? [[4, 2], [4, 3], [5, 2], [6, 2]] : [[4, 3], [5, 2], [6, 2], [8, 1]];
  c = { rgb: { single: [], dual: [] }, rgba: { single: [], dual: [] } };
  for (const [n, wb] of grids) for (const dual of [false, true]) for (const alpha of [false, true]) {
    if (n > bw || n > bh) continue;
    const planes = dual ? 2 : 1, wbits = n * n * planes * wb;
    if (n * n * planes > 64 || wbits < 24 || wbits > 96) continue;
    const nv = alpha ? 8 : 6, free = 128 - 17 - wbits - (dual ? 2 : 0);
    let ri = RANGES.length - 1;
    while (ri >= 0 && iseBits(nv, RANGES[ri]) > free) ri--;
    if (ri < 4) continue;
    c[alpha ? 'rgba' : 'rgb'][dual ? 'dual' : 'single'].push({ n, wb, dual, nv, ri, wbits, mode: blockMode(n, wb) | (dual ? 1024 : 0), grid: infill(bw, bh, n) });
  }
  cfgCache.set(key, c);
  return c;
}
function infill(bw, bh, n) {
  const idx = new Uint8Array(bw * bh * 4), w = new Uint8Array(bw * bh * 4);
  const ds = Math.floor((1024 + (bw >> 1)) / (bw - 1)), dt = Math.floor((1024 + (bh >> 1)) / (bh - 1));
  for (let t = 0; t < bh; t++) for (let s = 0; s < bw; s++) {
    const gs = (ds * s * (n - 1) + 32) >> 6, gt = (dt * t * (n - 1) + 32) >> 6;
    const js = gs >> 4, fs = gs & 15, jt = gt >> 4, ft = gt & 15;
    const w11 = (fs * ft + 8) >> 4, ws = [16 - fs - ft + w11, fs - w11, ft - w11, w11];
    const v0 = js + jt * n, ids = [v0, v0 + 1, v0 + n, v0 + n + 1], o = (t * bw + s) * 4;
    for (let k = 0; k < 4; k++) { w[o + k] = ws[k]; idx[o + k] = ws[k] ? ids[k] : 0; }
  }
  return { idx, w };
}

/* Área de trabalho reutilizada entre blocos. */
const MAXT = 64;
const ideal = [new Float64Array(MAXT), new Float64Array(MAXT)];
const texW = [new Int32Array(MAXT), new Int32Array(MAXT)];
const gridQ = [new Uint8Array(64), new Uint8Array(64)];
const acc = new Float64Array(64), den = new Float64Array(64), gv = new Float64Array(64);

/* Pesos ideais por texel (0..1) para o segmento e0→e1 nos canais indicados. */
function projectWeights(px, nt, e0, e1, chans, out) {
  let len = 0;
  for (const c of chans) len += (e1[c] - e0[c]) ** 2;
  for (let i = 0; i < nt; i++) {
    let d = 0;
    for (const c of chans) d += (px[i * 4 + c] - e0[c]) * (e1[c] - e0[c]);
    out[i] = len > 0 ? Math.min(1, Math.max(0, d / len)) : 0;
  }
}
/* Ajusta os pesos da grade aos pesos ideais, quantiza e devolve os pesos efetivos por texel. */
function fitGrid(cfg, nt, target, q, eff) {
  const { idx, w } = cfg.grid, ng = cfg.n * cfg.n, max = (1 << cfg.wb) - 1;
  acc.fill(0, 0, ng); den.fill(0, 0, ng);
  for (let i = 0; i < nt; i++) for (let k = 0; k < 4; k++) { const f = w[i * 4 + k]; if (f) { acc[idx[i * 4 + k]] += f * target[i]; den[idx[i * 4 + k]] += f; } }
  for (let g = 0; g < ng; g++) gv[g] = den[g] ? acc[g] / den[g] : 0;
  if (ng < nt) for (let it = 0; it < 2; it++) {
    acc.fill(0, 0, ng);
    for (let i = 0; i < nt; i++) {
      let v = 0; for (let k = 0; k < 4; k++) v += w[i * 4 + k] * gv[idx[i * 4 + k]];
      const err = target[i] - v / 16;
      for (let k = 0; k < 4; k++) if (w[i * 4 + k]) acc[idx[i * 4 + k]] += w[i * 4 + k] * err;
    }
    for (let g = 0; g < ng; g++) if (den[g]) gv[g] += acc[g] / den[g];
  }
  for (let g = 0; g < ng; g++) q[g] = Math.round(Math.min(1, Math.max(0, gv[g])) * max);
  for (let i = 0; i < nt; i++) {
    let v = 8;
    for (let k = 0; k < 4; k++) v += w[i * 4 + k] * weightUnq(q[idx[i * 4 + k]], cfg.wb);
    eff[i] = v >> 4;
  }
}
/* Mínimos quadrados: melhores extremos de um canal dados os pesos efetivos. */
function solveChannel(px, nt, c, w, e0, e1) {
  let aa = 0, ab = 0, bb = 0, ax = 0, bx = 0;
  for (let i = 0; i < nt; i++) {
    const b = w[i] / 64, a = 1 - b, v = px[i * 4 + c];
    aa += a * a; ab += a * b; bb += b * b; ax += a * v; bx += b * v;
  }
  const det = aa * bb - ab * ab;
  if (det < 1e-6) return;
  e0[c] = Math.min(255, Math.max(0, (ax * bb - bx * ab) / det));
  e1[c] = Math.min(255, Math.max(0, (bx * aa - ax * ab) / det));
}
/* Eixo principal (iteração de potência) e extremos iniciais. */
function initEndpoints(px, nt, chans, e0, e1) {
  const mean = [0, 0, 0, 0], mn = [255, 255, 255, 255], mx = [0, 0, 0, 0];
  for (let i = 0; i < nt; i++) for (const c of chans) { const v = px[i * 4 + c]; mean[c] += v / nt; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; }
  const cov = new Float64Array(16);
  for (let i = 0; i < nt; i++) for (const a of chans) for (const b of chans) cov[a * 4 + b] += (px[i * 4 + a] - mean[a]) * (px[i * 4 + b] - mean[b]);
  // começa pela linha do canal de maior variância (evita eixo ortogonal ao principal)
  let lead = chans[0];
  for (const c of chans) if (cov[c * 5] > cov[lead * 5]) lead = c;
  let axis = [0, 0, 0, 0];
  for (const c of chans) axis[c] = cov[lead * 4 + c];
  for (let it = 0; it < 6; it++) {
    const nx = [0, 0, 0, 0];
    let norm = 0;
    for (const a of chans) { for (const b of chans) nx[a] += cov[a * 4 + b] * axis[b]; norm = Math.max(norm, Math.abs(nx[a])); }
    if (!norm) break;
    for (const c of chans) axis[c] = nx[c] / norm;
  }
  let len = 0;
  for (const c of chans) len += axis[c] * axis[c];
  if (!len) { for (const c of chans) e0[c] = e1[c] = mean[c]; return; }
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < nt; i++) {
    let t = 0; for (const c of chans) t += (px[i * 4 + c] - mean[c]) * axis[c];
    t /= len; if (t < lo) lo = t; if (t > hi) hi = t;
  }
  for (const c of chans) { e0[c] = Math.min(255, Math.max(0, mean[c] + axis[c] * lo)); e1[c] = Math.min(255, Math.max(0, mean[c] + axis[c] * hi)); }
}

function tryConfig(px, nt, cfg, ccs, alpha, weights) {
  const all = alpha ? [0, 1, 2, 3] : [0, 1, 2];
  const chans0 = cfg.dual ? all.filter(c => c !== ccs) : all, chans1 = [ccs];
  const e0 = [0, 0, 0, 255], e1 = [255, 255, 255, 255];
  initEndpoints(px, nt, chans0, e0, e1);
  if (cfg.dual) initEndpoints(px, nt, chans1, e0, e1);
  const passes = 2;
  for (let p = 0; p < passes; p++) {
    projectWeights(px, nt, e0, e1, chans0, ideal[0]);
    fitGrid(cfg, nt, ideal[0], gridQ[0], texW[0]);
    if (cfg.dual) { projectWeights(px, nt, e0, e1, chans1, ideal[1]); fitGrid(cfg, nt, ideal[1], gridQ[1], texW[1]); }
    for (const c of all) solveChannel(px, nt, c, texW[cfg.dual && c === ccs ? 1 : 0], e0, e1);
  }
  const { unq, near } = colorTables(cfg.ri);
  const q0 = [0, 0, 0, 0], q1 = [0, 0, 0, 0], u0 = [255, 255, 255, 255], u1 = [255, 255, 255, 255];
  for (const c of all) { q0[c] = near[Math.round(e0[c])]; q1[c] = near[Math.round(e1[c])]; u0[c] = unq[q0[c]]; u1[c] = unq[q1[c]]; }
  // pesos recalculados contra os extremos já quantizados
  projectWeights(px, nt, u0, u1, chans0, ideal[0]);
  fitGrid(cfg, nt, ideal[0], gridQ[0], texW[0]);
  if (cfg.dual) { projectWeights(px, nt, u0, u1, chans1, ideal[1]); fitGrid(cfg, nt, ideal[1], gridQ[1], texW[1]); }
  let err = 0;
  for (let i = 0; i < nt; i++) for (let c = 0; c < 4; c++) {
    const w = texW[cfg.dual && c === ccs ? 1 : 0][i];
    const v = ((u0[c] * 257 * (64 - w) + u1[c] * 257 * w + 32) >> 6) / 257;
    const d = px[i * 4 + c] - v;
    err += d * d * weights[c];
  }
  return { err, q0, q1, u0, u1, cfg, ccs, alpha, g0: gridQ[0].slice(0, cfg.n * cfg.n), g1: cfg.dual ? gridQ[1].slice(0, cfg.n * cfg.n) : null };
}

function packBlock(r, out, o) {
  const { cfg, ccs, alpha } = r;
  let { q0, q1, u0, u1, g0, g1 } = r;
  // Regra do formato: se soma(e1) < soma(e0) o decodificador aplica "blue contraction".
  if (u1[0] + u1[1] + u1[2] < u0[0] + u0[1] + u0[2]) {
    const max = (1 << cfg.wb) - 1;
    [q0, q1] = [q1, q0];
    g0 = g0.map(v => max - v);
    if (g1) g1 = g1.map(v => max - v);
  }
  const buf = out.subarray(o, o + 16);
  buf.fill(0);
  putBits(buf, 0, cfg.mode, 11);
  putBits(buf, 13, alpha ? 12 : 8, 4);
  const vals = [q0[0], q1[0], q0[1], q1[1], q0[2], q1[2], q0[3], q1[3]];
  writeISE(buf, 17, vals, cfg.nv, RANGES[cfg.ri]);
  // pesos: gravados de trás para frente a partir do bit 127
  let k = 0;
  const putW = v => { for (let b = 0; b < cfg.wb; b++, k++) if (v >> b & 1) { const p = 127 - k; buf[p >> 3] |= 1 << (p & 7); } };
  for (let i = 0; i < g0.length; i++) { putW(g0[i]); if (g1) putW(g1[i]); }
  if (cfg.dual) putBits(buf, 128 - cfg.wbits - 2, ccs, 2);
}

/* Canal que pior se explica junto com os outros: candidato ao segundo plano de pesos. */
function pickCCS(px, nt, alpha) {
  const n = alpha ? 4 : 3, mean = [0, 0, 0, 0], cov = new Float64Array(16);
  for (let i = 0; i < nt; i++) for (let c = 0; c < n; c++) mean[c] += px[i * 4 + c] / nt;
  for (let i = 0; i < nt; i++) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) cov[a * 4 + b] += (px[i * 4 + a] - mean[a]) * (px[i * 4 + b] - mean[b]);
  let best = 0, score = -1;
  for (let a = 0; a < n; a++) {
    if (!cov[a * 5]) continue;
    let s = 0;
    for (let b = 0; b < n; b++) if (b !== a && cov[b * 5]) s += cov[a * 4 + b] ** 2 / (cov[a * 5] * cov[b * 5]) * cov[b * 5];
    let tot = 0; for (let b = 0; b < n; b++) if (b !== a) tot += cov[b * 5];
    const independent = cov[a * 5] * (1 - (tot ? s / tot : 0));
    if (independent > score) { score = independent; best = a; }
  }
  return best;
}

function encodeBlock(px, nt, cfgs, out, o, weights, quality) {
  let flat = true, opaque = true;
  for (let i = 0; i < nt; i++) {
    for (let c = 0; c < 4; c++) if (px[i * 4 + c] !== px[c]) flat = false;
    if (px[i * 4 + 3] !== 255) opaque = false;
  }
  if (flat) { // bloco de cor única (void-extent): sem perda
    out.set([0xfc, 0xfd, 255, 255, 255, 255, 255, 255, px[0], px[0], px[1], px[1], px[2], px[2], px[3], px[3]], o);
    return;
  }
  const alpha = !opaque, set = alpha ? cfgs.rgba : cfgs.rgb;
  let best = null;
  for (const cfg of set.single) {
    const r = tryConfig(px, nt, cfg, -1, alpha, weights);
    if (!best || r.err < best.err) best = r;
  }
  // segundo plano só quando o erro justifica o custo
  const limit = nt * (quality === 'high' ? 1 : quality === 'fast' ? 40 : 8);
  if (best.err > limit && set.dual.length) {
    const picked = pickCCS(px, nt, alpha);
    const tries = quality === 'high' ? (alpha ? [0, 1, 2, 3] : [0, 1, 2]) : [picked];
    for (const ccs of tries) for (const cfg of set.dual) {
      const r = tryConfig(px, nt, cfg, ccs, alpha, weights);
      if (r.err < best.err) best = r;
    }
  }
  packBlock(best, out, o);
}

const BLOCKS = ['4x4', '5x5', '6x6', '8x8'];
/* img {width,height,data RGBA} → { blocks: Uint8Array, bw, bh } */
function encodeASTC(img, opts) {
  opts = opts || {};
  const name = opts.block || '4x4', quality = opts.quality || 'normal';
  if (!BLOCKS.includes(name)) throw new Error('Bloco ASTC não suportado: ' + name);
  const [bw, bh] = name.split('x').map(Number), { width, height, data } = img;
  const nx = Math.ceil(width / bw), ny = Math.ceil(height / bh), out = new Uint8Array(nx * ny * 16);
  const cfgs = buildConfigs(bw, bh, ''), px = new Uint8Array(bw * bh * 4), weights = opts.weights || [1, 1, 1, 1];
  for (let by = 0; by < ny; by++) {
    for (let bx = 0; bx < nx; bx++) {
      for (let y = 0; y < bh; y++) {
        const sy = Math.min(height - 1, by * bh + y);
        for (let x = 0; x < bw; x++) {
          const s = (sy * width + Math.min(width - 1, bx * bw + x)) * 4, d = (y * bw + x) * 4;
          px[d] = data[s]; px[d + 1] = data[s + 1]; px[d + 2] = data[s + 2]; px[d + 3] = data[s + 3];
        }
      }
      encodeBlock(px, bw * bh, cfgs, out, (by * nx + bx) * 16, weights, quality);
    }
    if (opts.onProgress && (by & 15) === 15) opts.onProgress((by + 1) / ny);
  }
  return { blocks: out, bw, bh, width, height };
}

/* Contêiner padrão ASTC (16 bytes de cabeçalho) usado nos arquivos .astc / .ast */
function astcFile(enc) {
  const f = new Uint8Array(16 + enc.blocks.length);
  f.set([0x13, 0xab, 0xa1, 0x5c, enc.bw, enc.bh, 1]);
  const w24 = (o, v) => { f[o] = v & 255; f[o + 1] = v >> 8 & 255; f[o + 2] = v >> 16 & 255; };
  w24(7, enc.width); w24(10, enc.height); w24(13, 1);
  f.set(enc.blocks, 16);
  return f;
}
Object.assign(FS, { encodeASTC, astcFile, ASTC_BLOCKS: BLOCKS });
})(typeof self !== 'undefined' ? self : globalThis);