/* image.js — tipos de textura, redimensionamento, normal map e PNG (leitura/escrita). */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});

function classify(path) {
  const n = path.replace(/^.*[\/\\]/, '').replace(/\.[^.]*$/, '').toLowerCase();
  if (/^(store|icon)([_-]|$)|[_-](store|icon)$/.test(n)) return 'icon';
  const m = n.match(/[_-](diffuse|normal|nrm|vmask|specular|spec|height|disp|emissive|alpha|mask)\d*$/);
  if (!m) return 'outro';
  return { nrm: 'normal', spec: 'specular', disp: 'height', mask: 'alpha' }[m[1]] || m[1];
}
const COLOR_TYPES = ['diffuse', 'icon', 'emissive', 'outro'];

/* Redução por média de área (separável). alphaWeight evita halo escuro em recortes. */
function resize(img, w, h, alphaWeight) {
  const { width: sw, height: sh, data } = img;
  if (w === sw && h === sh) return img;
  const spans = (src, dst) => {
    const s = src / dst, out = [];
    for (let i = 0; i < dst; i++) {
      const a = i * s, b = (i + 1) * s, list = [];
      for (let j = Math.floor(a); j < Math.ceil(b - 1e-9); j++) list.push([Math.min(j, src - 1), (Math.min(b, j + 1) - Math.max(a, j)) / s]);
      out.push(list);
    }
    return out;
  };
  const xs = spans(sw, w), ys = spans(sh, h), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, ra = 0, ga = 0, ba = 0;
    for (const [sy, fy] of ys[y]) for (const [sx, fx] of xs[x]) {
      const i = (sy * sw + sx) * 4, f = fx * fy, al = data[i + 3] * f;
      r += data[i] * f; g += data[i + 1] * f; b += data[i + 2] * f; a += al;
      ra += data[i] * al; ga += data[i + 1] * al; ba += data[i + 2] * al;
    }
    const o = (y * w + x) * 4;
    if (alphaWeight && a > 0) { out[o] = Math.round(ra / a); out[o + 1] = Math.round(ga / a); out[o + 2] = Math.round(ba / a); }
    else { out[o] = Math.round(r); out[o + 1] = Math.round(g); out[o + 2] = Math.round(b); }
    out[o + 3] = Math.round(a);
  }
  return { width: w, height: h, data: out };
}

/* Z = sqrt(1 - x² - y²) para normal maps de 2 canais (BC5). */
function reconstructZ(img) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = d[i] / 127.5 - 1, y = d[i + 1] / 127.5 - 1;
    d[i + 2] = Math.round((Math.sqrt(Math.max(0, 1 - x * x - y * y)) + 1) * 127.5);
  }
  return img;
}
function renormalize(img) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = d[i] / 127.5 - 1, y = d[i + 1] / 127.5 - 1, z = d[i + 2] / 127.5 - 1, l = Math.hypot(x, y, z) || 1;
    d[i] = Math.round((x / l + 1) * 127.5); d[i + 1] = Math.round((y / l + 1) * 127.5); d[i + 2] = Math.round((z / l + 1) * 127.5);
  }
  return img;
}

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

/* ---------- PNG ---------- */
function paeth(a, b, c) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }

async function encodePNG(img) {
  const { width, height, data } = img, stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height), lines = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride));
  for (let y = 0; y < height; y++) {
    const off = y * stride;
    let best = 0, bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      const line = lines[f];
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const v = data[off + x], a = x >= 4 ? data[off + x - 4] : 0, b = y ? data[off + x - stride] : 0, c = x >= 4 && y ? data[off + x - stride - 4] : 0;
        const d = (v - (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c))) & 255;
        line[x] = d; score += d < 128 ? d : 256 - d;
      }
      if (score < bestScore) { bestScore = score; best = f; }
    }
    raw[y * (stride + 1)] = best;
    raw.set(lines[best], y * (stride + 1) + 1);
  }
  const chunk = (type, body) => {
    const out = new Uint8Array(body.length + 12), dv = new DataView(out.buffer);
    dv.setUint32(0, body.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(body, 8);
    dv.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width); dv.setUint32(4, height); ihdr[8] = 8; ihdr[9] = 6;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/* Leitor próprio (o canvas do navegador altera o RGB de pixels transparentes). */
async function decodePNG(u8) {
  if (u8.length < 33 || u8[0] !== 137 || u8[1] !== 80) throw new Error('Não é PNG');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let width, height, depth, type, palette, trns;
  const idat = [];
  for (let o = 8; o + 12 <= u8.length;) {
    const len = dv.getUint32(o), name = String.fromCharCode(...u8.subarray(o + 4, o + 8)), body = u8.subarray(o + 8, o + 8 + len);
    if (name === 'IHDR') {
      width = dv.getUint32(o + 8); height = dv.getUint32(o + 12); depth = body[8]; type = body[9];
      if (body[12]) throw new Error('PNG entrelaçado não suportado');
      if (!width || !height || width > 16384 || height > 16384) throw new Error('Dimensões de PNG inválidas');
    } else if (name === 'PLTE') palette = body;
    else if (name === 'tRNS') trns = body;
    else if (name === 'IDAT') idat.push(body);
    else if (name === 'IEND') break;
    o += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!channels || !idat.length) throw new Error('PNG inválido');
  const raw = await inflate(new Uint8Array(await new Blob(idat).arrayBuffer()));
  const stride = Math.ceil(width * channels * depth / 8), bpp = Math.max(1, channels * depth >> 3);
  if (raw.length < (stride + 1) * height) throw new Error('PNG truncado');
  let prev = new Uint8Array(stride), line = new Uint8Array(stride);
  const out = new Uint8Array(width * height * 4);
  const key = trns && type !== 3 ? Array.from({ length: trns.length / 2 }, (_, i) => trns[2 * i] << 8 | trns[2 * i + 1]) : null;
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      line[x] = raw[src + x] + (f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? paeth(a, b, c) : 0);
    }
    for (let x = 0; x < width; x++) {
      const s = k => depth === 8 ? line[x * channels + k] : depth === 16 ? line[(x * channels + k) * 2] << 8 | line[(x * channels + k) * 2 + 1]
        : line[x * depth >> 3] >> (8 - depth - (x * depth & 7)) & ((1 << depth) - 1);
      const to8 = v => depth === 16 ? v >> 8 : depth === 8 ? v : v * 255 / ((1 << depth) - 1);
      const o = (y * width + x) * 4;
      if (type === 3) {
        const i = s(0);
        out[o] = palette[i * 3]; out[o + 1] = palette[i * 3 + 1]; out[o + 2] = palette[i * 3 + 2];
        out[o + 3] = trns && i < trns.length ? trns[i] : 255;
      } else if (type === 0 || type === 4) {
        const v = s(0);
        out[o] = out[o + 1] = out[o + 2] = to8(v);
        out[o + 3] = type === 4 ? to8(s(1)) : key && key[0] === v ? 0 : 255;
      } else {
        const r = s(0), g = s(1), b = s(2);
        out[o] = to8(r); out[o + 1] = to8(g); out[o + 2] = to8(b);
        out[o + 3] = type === 6 ? to8(s(3)) : key && key[0] === r && key[1] === g && key[2] === b ? 0 : 255;
      }
    }
    [prev, line] = [line, prev];
  }
  return { width, height, data: out };
}

async function decodeRaster(bytes) {
 if(typeof createImageBitmap!=='function'||typeof OffscreenCanvas!=='function')throw new Error('Este navegador não oferece decodificação raster no worker.');
 const bitmap=await createImageBitmap(new Blob([bytes]));
 try{const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('Canvas de imagem indisponível no worker.');ctx.drawImage(bitmap,0,0);const pixels=ctx.getImageData(0,0,bitmap.width,bitmap.height);return{width:bitmap.width,height:bitmap.height,data:new Uint8Array(pixels.data)};}finally{if(bitmap.close)bitmap.close();}
}

function decodeTGA(bytes) {
  if (bytes.length < 18) throw new Error('Cabeçalho TGA incompleto.');
  const idLength = bytes[0], colorMapType = bytes[1], imageType = bytes[2];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint16(12, true), height = view.getUint16(14, true);
  const depth = bytes[16], descriptor = bytes[17];
  if (colorMapType !== 0) throw new Error('TGA com mapa de cores não suportado.');
  if (![2, 3, 10, 11].includes(imageType)) throw new Error('Tipo de imagem TGA não suportado: ' + imageType);
  if (!width || !height || width > 16384 || height > 16384) throw new Error('Dimensões TGA inválidas.');
  const grayscale = imageType === 3 || imageType === 11;
  if (grayscale ? ![8, 16].includes(depth) : ![16, 24, 32].includes(depth)) throw new Error('Profundidade TGA não suportada: ' + depth);
  const pixelBytes = depth >> 3, total = width * height;
  if (!Number.isSafeInteger(total) || total > 67108864) throw new Error('TGA grande demais para processar.');
  const out = new Uint8Array(total * 4);
  let pos = 18 + idLength, written = 0;
  const topOrigin = !!(descriptor & 0x20), rightOrigin = !!(descriptor & 0x10);
  const readPixel = () => {
    if (pos + pixelBytes > bytes.length) throw new Error('TGA truncado.');
    let r, g, b, a = 255;
    if (grayscale) {
      r = g = b = bytes[pos++];
      if (depth === 16) a = bytes[pos++];
    } else if (depth === 16) {
      const value = bytes[pos] | (bytes[pos + 1] << 8); pos += 2;
      r = Math.round(((value >> 10) & 31) * 255 / 31);
      g = Math.round(((value >> 5) & 31) * 255 / 31);
      b = Math.round((value & 31) * 255 / 31);
      a = (descriptor & 15) ? ((value & 0x8000) ? 255 : 0) : 255;
    } else {
      b = bytes[pos++]; g = bytes[pos++]; r = bytes[pos++];
      if (depth === 32) a = bytes[pos++];
    }
    return [r, g, b, a];
  };
  const writePixel = (pixel) => {
    const fileX = written % width, fileY = Math.floor(written / width);
    const x = rightOrigin ? width - 1 - fileX : fileX;
    const y = topOrigin ? fileY : height - 1 - fileY;
    const offset = (y * width + x) * 4;
    out[offset] = pixel[0]; out[offset + 1] = pixel[1]; out[offset + 2] = pixel[2]; out[offset + 3] = pixel[3];
    written++;
  };
  const rle = imageType === 10 || imageType === 11;
  while (written < total) {
    if (!rle) { writePixel(readPixel()); continue; }
    if (pos >= bytes.length) throw new Error('Pacote RLE TGA truncado.');
    const packet = bytes[pos++], count = (packet & 127) + 1;
    if (written + count > total) throw new Error('Pacote RLE TGA excede as dimensões.');
    if (packet & 128) {
      const pixel = readPixel();
      for (let i = 0; i < count; i++) writePixel(pixel);
    } else {
      for (let i = 0; i < count; i++) writePixel(readPixel());
    }
  }
  return { width, height, data: out };
}

Object.assign(FS, { classify, COLOR_TYPES, resize, reconstructZ, renormalize, deflate, inflate, crc32, encodePNG, decodePNG, decodeRaster, decodeTGA });
})(typeof self !== 'undefined' ? self : globalThis);