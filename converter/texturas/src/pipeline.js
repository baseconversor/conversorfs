/* pipeline.js — uma textura de entrada → arquivo(s) PNG ou AST. */
(function (G) {
'use strict';
const FS = G.FSConv || (G.FSConv = {});

const DEFAULTS = { format: 'png', block: 'auto', quality: 'normal', maxSize: 0, powerOfTwo: false, mipmaps: false, normalZ: 'auto', exposure: 1 };
const AUTO_BLOCK = { normal: '4x4', icon: '4x4', vmask: '4x4', alpha: '4x4', diffuse: '6x6', emissive: '6x6', specular: '6x6', height: '6x6', outro: '4x4' };

/* Tamanho de saída. Ícones de loja nunca são reduzidos pelo limite. */
function targetSize(w, h, type, o) {
  let tw = w, th = h;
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
  let info = null;
  if (!isPNG) { info = FS.parseDDS(bytes); warnings.push(...info.warnings); }
  const surfaces = info ? info.surfaces.length : 1, outputs = [];
  let first = null;
  for (let s = 0; s < surfaces; s++) {
    let img, tw, th;
    if (info) {
      [tw, th] = targetSize(info.width, info.height, type, o);
      // usa o mipmap original quando o tamanho pedido já existe no DDS
      const mip = Math.max(0, info.surfaces[s].findIndex(l => l.width === tw && l.height === th));
      img = FS.decodeDDS(bytes, info, mip, s, o);
    } else {
      img = await FS.decodePNG(bytes);
      [tw, th] = targetSize(img.width, img.height, type, o);
    }
    const twoChannel = info && /^BC5/.test(info.format);
    const rebuild = o.normalZ === 'always' ? type === 'normal' || twoChannel : o.normalZ === 'auto' && twoChannel && (type === 'normal' || type === 'outro');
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
    source: info ? `${info.header} ${info.format} ${info.width}x${info.height}, ${info.mipCount} mip(s)` : 'PNG',
    width: first.width, height: first.height, block: first.block
  };
}
Object.assign(FS, { convertTexture, DEFAULTS });
})(typeof self !== 'undefined' ? self : globalThis);