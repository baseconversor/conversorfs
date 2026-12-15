/* dds.js — leitura de DDS (cabeçalho clássico e DX10) e decodificação para RGBA8. */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});

const DXGI = {
  2: 'RGBA32F', 10: 'RGBA16F', 28: 'RGBA8', 29: 'RGBA8', 87: 'BGRA8', 91: 'BGRA8', 88: 'BGRX8', 93: 'BGRX8', 61: 'R8',
  70: 'BC1', 71: 'BC1', 72: 'BC1', 73: 'BC2', 74: 'BC2', 75: 'BC2', 76: 'BC3', 77: 'BC3', 78: 'BC3',
  79: 'BC4', 80: 'BC4', 81: 'BC4S', 82: 'BC5', 83: 'BC5', 84: 'BC5S', 94: 'BC6H', 95: 'BC6H', 96: 'BC6HS',
  97: 'BC7', 98: 'BC7', 99: 'BC7'
};
const FOURCC = { DXT1: 'BC1', DXT2: 'BC2', DXT3: 'BC2', DXT4: 'BC3', DXT5: 'BC3', ATI1: 'BC4', BC4U: 'BC4',
  BC4S: 'BC4S', ATI2: 'BC5', BC5U: 'BC5', BC5S: 'BC5S' };
const BLOCK_BYTES = { BC1: 8, BC2: 16, BC3: 16, BC4: 8, BC4S: 8, BC5: 16, BC5S: 16, BC6H: 16, BC6HS: 16, BC7: 16 };
const PIXEL_BYTES = { RGBA8: 4, BGRA8: 4, BGRX8: 4, R8: 1, RGBA16F: 8, RGBA32F: 16 };

function levelSize(info, w, h) {
  if (BLOCK_BYTES[info.format]) return Math.max(1, (w + 3) >> 2) * Math.max(1, (h + 3) >> 2) * BLOCK_BYTES[info.format];
  return w * h * info.bytesPerPixel;
}

function parseDDS(u8) {
  if (u8.length < 128) throw new Error('Arquivo menor que o cabeçalho DDS (128 bytes)');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const u32 = o => dv.getUint32(o, true);
  if (u32(0) !== 0x20534444) throw new Error('Não é DDS (magic "DDS " ausente)');
  if (u32(4) !== 124) throw new Error('Cabeçalho DDS inválido (dwSize != 124)');
  const info = { height: u32(12), width: u32(16), depth: 1, faces: 1, arraySize: 1, dataOffset: 128,
    premultiplied: false, dxgiFormat: null, warnings: [] };
  const flags = u32(8), caps2 = u32(112), pfFlags = u32(80);
  let mips = u32(28) || 1;
  if (!info.width || !info.height || info.width > 16384 || info.height > 16384)
    throw new Error('Dimensões inválidas: ' + info.width + 'x' + info.height);
  if (caps2 & 0x200000 || flags & 0x800000) info.depth = Math.max(1, u32(24));
  if (caps2 & 0x200) info.faces = [0x400, 0x800, 0x1000, 0x2000, 0x4000, 0x8000].filter(b => caps2 & b).length || 6;
  const fourCC = String.fromCharCode(u8[84], u8[85], u8[86], u8[87]);
  if (pfFlags & 4 && fourCC === 'DX10') {
    if (u8.length < 148) throw new Error('Cabeçalho DX10 truncado');
    const dxgi = u32(128);
    info.dxgiFormat = dxgi;
    info.format = DXGI[dxgi];
    if (!info.format) throw new Error('DXGI_FORMAT ' + dxgi + ' não suportado');
    info.faces = (u32(136) & 4) ? 6 : 1;
    info.arraySize = u32(140) || 1;
    info.premultiplied = (u32(144) & 7) === 2;
    info.dataOffset = 148;
    info.header = 'DX10';
  } else if (pfFlags & 4) {
    const code = u32(84);
    info.format = FOURCC[fourCC] || (code === 113 ? 'RGBA16F' : code === 116 ? 'RGBA32F' : null);
    if (!info.format) throw new Error('FourCC não suportado: "' + fourCC.replace(/\0/g, '') + '" (' + code + ')');
    info.premultiplied = fourCC === 'DXT2' || fourCC === 'DXT4';
    info.header = fourCC;
  } else {
    const bits = u32(88);
    if (![8, 16, 24, 32].includes(bits)) throw new Error('DDS descomprimido com ' + bits + ' bits não suportado');
    info.format = 'MASK';
    info.header = 'RAW';
    info.masks = [u32(92), u32(96), u32(100), (pfFlags & 3) ? u32(104) : 0];
    info.luminance = !!(pfFlags & 0x20000);
    if (pfFlags & 2 && !(pfFlags & 0x40)) info.masks = [0, 0, 0, u32(104)];
    info.bytesPerPixel = bits >> 3;
  }
  if (PIXEL_BYTES[info.format]) info.bytesPerPixel = PIXEL_BYTES[info.format];

  // Tabela de superfícies: para cada item (face/camada), a cadeia de mips.
  const items = info.faces * info.arraySize;
  if (items > 2048) throw new Error('Array de texturas grande demais (' + items + ')');
  mips = Math.min(mips, 1 + Math.floor(Math.log2(Math.max(info.width, info.height, info.depth))));
  info.surfaces = [];
  let off = info.dataOffset;
  for (let i = 0; i < items; i++) {
    const chain = [];
    for (let m = 0; m < mips; m++) {
      const w = Math.max(1, info.width >> m), h = Math.max(1, info.height >> m), d = Math.max(1, info.depth >> m);
      const size = levelSize(info, w, h);
      if (off + size * d > u8.length) {
        if (i === 0 && m === 0) throw new Error('DDS truncado: faltam dados do nível 0');
        if (off + size > u8.length) break;
      }
      chain.push({ width: w, height: h, offset: off, size });
      off += size * d;
    }
    if (!chain.length) { info.warnings.push('Arquivo truncado: só ' + i + ' de ' + items + ' faces/camadas'); break; }
    if (chain.length < mips) info.warnings.push('Cadeia de mipmaps incompleta (' + chain.length + '/' + mips + ')');
    info.surfaces.push(chain);
  }
  info.mipCount = info.surfaces[0].length;
  if (info.depth > 1) info.warnings.push('Textura de volume: apenas a primeira fatia é convertida');
  return info;
}

/* ---------- BC1..BC5 ---------- */
function colorBlock(s, o, out, punchThrough) {
  const c0 = s[o] | s[o + 1] << 8, c1 = s[o + 2] | s[o + 3] << 8;
  const p = [0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255];
  const ex = (c, i) => { const r = c >> 11, g = c >> 5 & 63, b = c & 31;
    p[i] = r << 3 | r >> 2; p[i + 1] = g << 2 | g >> 4; p[i + 2] = b << 3 | b >> 2; };
  ex(c0, 0); ex(c1, 4);
  const four = !punchThrough || c0 > c1;
  for (let k = 0; k < 3; k++) {
    const a = p[k], b = p[4 + k];
    p[8 + k] = four ? ((2 * a + b) / 3) | 0 : (a + b) >> 1;
    p[12 + k] = four ? ((a + 2 * b) / 3) | 0 : 0;
  }
  if (!four) p[15] = 0;
  for (let i = 0; i < 16; i++) {
    const j = (s[o + 4 + (i >> 2)] >> ((i & 3) * 2) & 3) * 4;
    out[i * 4] = p[j]; out[i * 4 + 1] = p[j + 1]; out[i * 4 + 2] = p[j + 2]; out[i * 4 + 3] = p[j + 3];
  }
}
function scalarBlock(s, o, out, ch, signed) {
  let a = s[o], b = s[o + 1];
  if (signed) { a = Math.max(-127, a << 24 >> 24); b = Math.max(-127, b << 24 >> 24); }
  const p = [a, b];
  if (a > b) for (let i = 1; i < 7; i++) p.push(((7 - i) * a + i * b) / 7);
  else { for (let i = 1; i < 5; i++) p.push(((5 - i) * a + i * b) / 5); p.push(signed ? -127 : 0, signed ? 127 : 255); }
  const lo = s[o + 2] | s[o + 3] << 8 | s[o + 4] << 16, hi = s[o + 5] | s[o + 6] << 8 | s[o + 7] << 16;
  for (let i = 0; i < 16; i++) {
    const v = p[(i < 8 ? lo >> (i * 3) : hi >> ((i - 8) * 3)) & 7];
    out[i * 4 + ch] = signed ? Math.round((v + 127) * 255 / 254) : v | 0;
  }
}
const BLOCK = {
  BC1: (s, o, out) => colorBlock(s, o, out, true),
  BC2: (s, o, out) => {
    colorBlock(s, o + 8, out, false);
    for (let i = 0; i < 16; i++) out[i * 4 + 3] = (s[o + (i >> 1)] >> ((i & 1) * 4) & 15) * 17;
  },
  BC3: (s, o, out) => { colorBlock(s, o + 8, out, false); scalarBlock(s, o, out, 3, false); },
  BC4: (s, o, out) => gray(s, o, out, false),
  BC4S: (s, o, out) => gray(s, o, out, true),
  BC5: (s, o, out) => twoChannel(s, o, out, false),
  BC5S: (s, o, out) => twoChannel(s, o, out, true)
};
function gray(s, o, out, signed) {
  scalarBlock(s, o, out, 0, signed);
  for (let i = 0; i < 64; i += 4) { out[i + 1] = out[i + 2] = out[i]; out[i + 3] = 255; }
}
function twoChannel(s, o, out, signed) {
  scalarBlock(s, o, out, 0, signed); scalarBlock(s, o + 8, out, 1, signed);
  for (let i = 0; i < 64; i += 4) { out[i + 2] = 0; out[i + 3] = 255; }
}

/* ---------- descomprimidos ---------- */
function halfToFloat(h) {
  const e = h >> 10 & 31, m = h & 1023, sign = h & 0x8000 ? -1 : 1;
  if (e === 0) return sign * m * Math.pow(2, -24);
  if (e === 31) return m ? 0 : sign * 65504;
  return sign * (1024 + m) * Math.pow(2, e - 25);
}
function linearToSrgb8(v, exposure) {
  v *= exposure;
  if (!(v > 0)) return 0;
  if (v >= 1) return 255;
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
}
function decodeRaw(u8, info, lv, rgba, exposure) {
  const n = lv.width * lv.height, f = info.format;
  let o = lv.offset;
  if (f === 'RGBA8') rgba.set(u8.subarray(o, o + n * 4));
  else if (f === 'BGRA8' || f === 'BGRX8') {
    for (let i = 0; i < n * 4; i += 4, o += 4) {
      rgba[i] = u8[o + 2]; rgba[i + 1] = u8[o + 1]; rgba[i + 2] = u8[o]; rgba[i + 3] = f === 'BGRX8' ? 255 : u8[o + 3];
    }
  } else if (f === 'R8') {
    for (let i = 0; i < n; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = u8[o + i]; rgba[i * 4 + 3] = 255; }
  } else if (f === 'RGBA16F' || f === 'RGBA32F') {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), half = f === 'RGBA16F', st = half ? 2 : 4;
    for (let i = 0; i < n * 4; i++, o += st) {
      const v = half ? halfToFloat(dv.getUint16(o, true)) : dv.getFloat32(o, true);
      rgba[i] = (i & 3) === 3 ? Math.round(Math.min(1, Math.max(0, v)) * 255) : linearToSrgb8(v, exposure);
    }
  } else { // bitmasks
    const bpp = info.bytesPerPixel;
    const ch = info.masks.map(m => {
      if (!m) return null;
      let shift = 0; while (!(m >>> shift & 1)) shift++;
      return { m: m >>> 0, shift, max: (m >>> 0) / 2 ** shift };
    });
    for (let i = 0; i < n; i++, o += bpp) {
      let px = 0; for (let k = bpp - 1; k >= 0; k--) px = px * 256 + u8[o + k];
      for (let c = 0; c < 4; c++) {
        const k = ch[c];
        rgba[i * 4 + c] = k ? Math.round(((px & k.m) >>> k.shift) * 255 / k.max) : (c === 3 ? 255 : 0);
      }
      if (info.luminance) rgba[i * 4 + 1] = rgba[i * 4 + 2] = rgba[i * 4];
    }
  }
}

/* Decodifica um nível (mip) de uma face/camada para RGBA8. */
function decodeDDS(u8, info, mip, item, opts) {
  info = info || parseDDS(u8);
  const lv = info.surfaces[item || 0][mip || 0];
  const { width, height } = lv;
  const rgba = new Uint8Array(width * height * 4);
  const exposure = (opts && opts.exposure) || 1;
  if (!BLOCK_BYTES[info.format]) decodeRaw(u8, info, lv, rgba, exposure);
  else {
    const hdr = info.format === 'BC6H' || info.format === 'BC6HS';
    const fn = info.format === 'BC7' ? FS.bc7Block : hdr ? null : BLOCK[info.format];
    const bytes = BLOCK_BYTES[info.format];
    const tmp = new Uint8Array(64), tmpF = hdr ? new Float32Array(48) : null;
    let o = lv.offset;
    for (let by = 0; by < height; by += 4) for (let bx = 0; bx < width; bx += 4, o += bytes) {
      if (hdr) {
        FS.bc6hBlock(u8, o, tmpF, info.format === 'BC6HS', halfToFloat);
        for (let i = 0; i < 16; i++) {
          for (let c = 0; c < 3; c++) tmp[i * 4 + c] = linearToSrgb8(tmpF[i * 3 + c], exposure);
          tmp[i * 4 + 3] = 255;
        }
      } else fn(u8, o, tmp);
      const cw = Math.min(4, width - bx) * 4;
      for (let y = 0; y < 4 && by + y < height; y++)
        rgba.set(tmp.subarray(y * 16, y * 16 + cw), ((by + y) * width + bx) * 4);
    }
  }
  if (info.premultiplied) for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a) for (let c = 0; c < 3; c++) rgba[i + c] = Math.min(255, Math.round(rgba[i + c] * 255 / a));
  }
  return { width, height, data: rgba };
}

Object.assign(FS, { parseDDS, decodeDDS });
})(typeof self !== 'undefined' ? self : globalThis);