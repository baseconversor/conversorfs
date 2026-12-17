/* mod.js — converte todos os .shapes de um conjunto de arquivos (mod em pasta ou ZIP). */
(function (G) {
'use strict';
const S = G.Shapes10to7 || (G.Shapes10to7 = {});

function normalize(p) {
  const out = [];
  for (const s of p.replace(/\\/g, '/').split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s);
  return out.join('/').toLowerCase();
}

/* files: [{name, data}] → { files (cópia com os convertidos), results: [{name, i3d, ...convertShapes}] } */
function convertMod(files, onProgress) {
  const byName = new Map(files.map(f => [normalize(f.name), f]));
  const text = f => new TextDecoder().decode(f.data);
  const scenes = new Map(); // .shapes → cenas que o declaram
  for (const f of files) {
    if (!/\.i3d$/i.test(f.name)) continue;
    const m = text(f).match(/externalShapesFile\s*=\s*"([^"]+)"/);
    if (!m) continue;
    const dir = f.name.includes('/') ? f.name.slice(0, f.name.lastIndexOf('/') + 1) : '';
    const key = normalize(dir + m[1]);
    if (!scenes.has(key)) scenes.set(key, []);
    scenes.get(key).push(f);
  }
  const targets = files.filter(f => /\.shapes$/i.test(f.name)), results = [], replaced = new Map(), extra = [];
  targets.forEach((f, n) => {
    if (onProgress) onProgress(n, targets.length, f.name);
    const same = byName.get(normalize(f.name.replace(/\.shapes$/i, '')));
    const candidates = same ? [same] : scenes.get(normalize(f.name)) || [];
    // um .shapes e um .i3d escolhidos à mão podem não ter nomes combinando
    const loose = files.filter(x => /\.i3d$/i.test(x.name));
    const i3d = candidates[0] || (targets.length === 1 && loose.length === 1 ? loose[0] : null);
    const r = S.convertShapes(f.data, { i3d: i3d ? text(i3d) : undefined });
    results.push(Object.assign({ name: f.name, i3d: i3d && i3d.name }, r));
    if (!r.ok) return;
    replaced.set(f.name, r.data);
    if (Object.keys(r.sidecar.materialSlotNames).length)
      extra.push({ name: f.name + '.slots.json', data: new TextEncoder().encode(JSON.stringify(r.sidecar, null, 2)) });
  });
  return { files: files.map(f => replaced.has(f.name) ? { name: f.name, data: replaced.get(f.name) } : f).concat(extra), results };
}
Object.assign(S, { convertMod });
})(typeof self !== 'undefined' ? self : globalThis);
