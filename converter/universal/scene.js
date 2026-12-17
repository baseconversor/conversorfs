/* scene.js — lê a hierarquia <Scene> do .i3d e calcula a matriz de mundo de cada nó.
 * Matrizes 4x4 por linhas; vetores coluna. Rotação em graus, aplicada X, depois Y, depois Z. */
(function (G) {
'use strict';
const S = G.Shapes10to7 || (G.Shapes10to7 = {});

function mul(a, b) {
  const r = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += a[i * 4 + k] * b[k * 4 + j];
  return r;
}
function compose(t, rot, s) {
  const [x, y, z] = rot.map(v => v * Math.PI / 180);
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return [
    cz * cy * s[0], (cz * sy * sx - sz * cx) * s[1], (cz * sy * cx + sz * sx) * s[2], t[0],
    sz * cy * s[0], (sz * sy * sx + cz * cx) * s[1], (sz * sy * cx - cz * sx) * s[2], t[1],
    -sy * s[0], cy * sx * s[1], cy * cx * s[2], t[2],
    0, 0, 0, 1];
}
/* inversa de uma matriz afim */
function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-12) throw new Error('Nó com escala zero: matriz sem inversa');
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det,
             (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det,
             (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
  const t = [m[3], m[7], m[11]];
  return [r[0], r[1], r[2], -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]),
          r[3], r[4], r[5], -(r[3] * t[0] + r[4] * t[1] + r[5] * t[2]),
          r[6], r[7], r[8], -(r[6] * t[0] + r[7] * t[1] + r[8] * t[2]), 0, 0, 0, 1];
}

const unescapeXml = v => v.replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]);

/* Devolve { nodes: Map(nodeId → {name, world, attrs}), shapes: Map(shapeId → [nós]) } */
function parseScene(xml) {
  const nodes = new Map(), shapes = new Map(), stack = [];
  let inScene = false;
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  for (let m; (m = re.exec(xml));) {
    const [, close, tag, rawAttrs, self] = m;
    if (!tag) continue;
    if (tag === 'Scene') { inScene = !close && !self; continue; }
    if (!inScene) continue;
    if (close) { stack.pop(); continue; }
    const attrs = {};
    for (const a of rawAttrs.matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unescapeXml(a[2] !== undefined ? a[2] : a[3]);
    const vec = (s, d) => s ? s.trim().split(/\s+/).map(Number) : d;
    const local = compose(vec(attrs.translation, [0, 0, 0]), vec(attrs.rotation, [0, 0, 0]), vec(attrs.scale, [1, 1, 1]));
    const parent = stack.length ? stack[stack.length - 1] : null;
    const node = { tag, name: attrs.name, attrs, world: parent ? mul(parent.world, local) : local };
    if (attrs.nodeId !== undefined) nodes.set(attrs.nodeId, node);
    if (tag === 'Shape' && attrs.shapeId !== undefined) {
      const id = Number(attrs.shapeId);
      if (!shapes.has(id)) shapes.set(id, []);
      shapes.get(id).push(node);
    }
    if (!self) stack.push(node);
  }
  return { nodes, shapes };
}
Object.assign(S, { mul, compose, invert, parseScene });
})(typeof self !== 'undefined' ? self : globalThis);
