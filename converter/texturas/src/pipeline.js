/* pipeline.js — uma textura de entrada → arquivo(s) PNG ou AST. */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});

const DEFAULTS = { format: 'png', block: 'auto', quality: 'normal', maxSize: 0, powerOfTwo: false, mipmaps: false, normalZ: 'auto', exposure: 1 };
const AUTO_BLOCK = { normal: '4x4', icon: '4x4', vmask: '4x4', alpha: '4x4', diffuse: '6x6', emissive: '6x6', specular: '6x6', height: '6x6', outro: '4x4' };

/* Tamanho de saída. Ícones de loja nunca são reduzidos pelo limite. */
function targetSize(w, h, type, o) {
  let tw = w, th = h;
  const scale = Number(o.scale);
  if (Number.isFinite(scale) && scale > 0 && scale < 1) { tw = Math.max(1, Math.round(tw * scale)); th = Math.max(1, Math.round(th * scale)); }
  if (o.maxSize && type !== 'icon' && Math.max(w, h) > o.maxSize) {
    const s = o.maxSize / Math.max(w, h);
    tw = Math.max(1, Math.round(w * s)); th = Math.max(1, Math.round(h * s));
  }
  if (o.powerOfTwo) { tw = 2 ** Math.floor(Math.log2(tw)); th = 2 ** Math.floor(Math.log2(th)); }
  return [tw, th];
}

async function convertTexture(bytes, path, options) {
  const o = Object.assign({}, DEFAULTS, options), type = FS.classify(path), warnings = [];
  const stem = path.replace(/\.[^.\/\\]*$/, '');
  const isPNG = bytes[0] === 137 && bytes[1] === 80;
  const isDDS = bytes[0] === 68 && bytes[1] === 68 && bytes[2] === 83 && bytes[3] === 32;
  const isTGA = String(path).toLowerCase().endsWith('.tga');
  const isAST = !isPNG && bytes.length >= 16 && bytes[0] === 0x13 && bytes[1] === 0xab && bytes[2] === 0xa1 && bytes[3] === 0x5c;
  let info = null, astInfo = null;
  if (isAST) {
    const u24 = o => bytes[o] | bytes[o + 1] << 8 | bytes[o + 2] << 16;
    astInfo = { blockWidth: bytes[4], blockHeight: bytes[5], width: u24(7), height: u24(10), depth: u24(13) };
    if (!astInfo.width || !astInfo.height || astInfo.depth !== 1 || astInfo.width > 16384 || astInfo.height > 16384)
      throw new Error('Cabeçalho AST/ASTC inválido ou textura 3D não suportada');
    if (astInfo.blockWidth < 4 || astInfo.blockWidth > 12 || astInfo.blockHeight < 4 || astInfo.blockHeight > 12)
      throw new Error('Tamanho de bloco ASTC inválido: ' + astInfo.blockWidth + 'x' + astInfo.blockHeight);
    const expected = Math.ceil(astInfo.width / astInfo.blockWidth) * Math.ceil(astInfo.height / astInfo.blockHeight) * 16;
    if (bytes.length - 16 < expected) throw new Error('AST truncado: faltam blocos ASTC');
  } else if (isDDS) { info = FS.parseDDS(bytes); warnings.push(...info.warnings); }
  const rasterInfo = isTGA ? FS.decodeTGA(bytes) : !isPNG && !isAST && !isDDS ? await FS.decodeRaster(bytes) : null;
  const surfaces = info ? info.surfaces.length : 1, outputs = [];
  let first = null;
  for (let s = 0; s < surfaces; s++) {
    let img, tw, th;
    if (info) {
      [tw, th] = targetSize(info.width, info.height, type, o);
      // usa o mipmap original quando o tamanho pedido já existe no DDS
      const mip = Math.max(0, info.surfaces[s].findIndex(l => l.width === tw && l.height === th));
      img = FS.decodeDDS(bytes, info, mip, s, o);
    } else if (astInfo) {
      [tw, th] = targetSize(astInfo.width, astInfo.height, type, o);
      if (typeof FS.decodeASTCBlocks !== 'function') throw new Error('Decodificador ASTC não inicializado. Verifique sua conexão e tente novamente.');
      const count = Math.ceil(astInfo.width / astInfo.blockWidth) * Math.ceil(astInfo.height / astInfo.blockHeight) * 16;
      const bgra = await FS.decodeASTCBlocks(bytes.subarray(16, 16 + count), astInfo.width, astInfo.height, astInfo.blockWidth, astInfo.blockHeight);
      if (!bgra || bgra.length !== astInfo.width * astInfo.height * 4) throw new Error('Não foi possível decodificar os blocos ASTC');
      const rgba = new Uint8Array(bgra.length);
      for (let i = 0; i < bgra.length; i += 4) { rgba[i] = bgra[i + 2]; rgba[i + 1] = bgra[i + 1]; rgba[i + 2] = bgra[i]; rgba[i + 3] = bgra[i + 3]; }
      img = { width: astInfo.width, height: astInfo.height, data: rgba };
    } else {
      img = isPNG ? await FS.decodePNG(bytes) : rasterInfo;
      [tw, th] = targetSize(img.width, img.height, type, o);
    }
    const twoChannel = info && /^BC5/.test(info.format);
    // BC5 armazena dois canais; reconstruir Z automaticamente só é seguro quando o nome identifica um normal map.\n    // Para outros tipos, preservar o canal azul original evita alterar diffuse/specular/height.\n    const rebuild = o.normalZ === 'always' ? (type === 'normal' && twoChannel) : o.normalZ === 'auto' && type === 'normal' && twoChannel;
    if (rebuild) FS.reconstructZ(img);
    const alphaWeight = FS.COLOR_TYPES.includes(type);
    if (img.width !== tw || img.height !== th) {
      img = FS.resize(img, tw, th, alphaWeight);
      if (type === 'normal') FS.renormalize(img);
    }
    const suffix = surfaces > 1 ? (info.faces === 6 ? '_face' : '_camada') + s : '';
    const block = o.block === 'auto' ? AUTO_BLOCK[type] : o.block;
    for (let level = 0; ; level++) {
      const name = stem + suffix + (level ? '_mip' + level : '') + (o.format === 'ast' ? '.ast' : '.png');
      const data = o.format === 'ast'
        ? FS.astcFile(FS.encodeASTC(img, { block, quality: o.quality }))
        : await FS.encodePNG(img);
      outputs.push({ name, data });
      if (!first) first = { width: img.width, height: img.height };
      if (!o.mipmaps || (img.width === 1 && img.height === 1)) break;
      img = FS.resize(img, Math.max(1, img.width >> 1), Math.max(1, img.height >> 1), alphaWeight);
      if (type === 'normal') FS.renormalize(img);
    }
    if (s === 0) first.block = o.format === 'ast' ? block : null;
  }
  return {
    outputs, type, warnings,
    source: info ? `${info.header} ${info.format} ${info.width}x${info.height}, ${info.mipCount} mip(s)` : astInfo ? `ASTC ${astInfo.blockWidth}x${astInfo.blockHeight}, ${astInfo.width}x${astInfo.height}` : 'PNG',
    width: first.width, height: first.height, block: first.block
  };
}
Object.assign(FS, { convertTexture, DEFAULTS });
})(typeof self !== 'undefined' ? self : globalThis);