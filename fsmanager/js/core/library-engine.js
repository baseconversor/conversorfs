/* LIBRARY ENGINE: organiza a biblioteca a partir dos nomes reais dos arquivos. */
(function (FS) {
  /* "600_70R30.xml" → "600/70 R30"; nomes fora do padrão ficam sem medida. */
  function sizeFromName(name) {
    const m = /^(\d+)(?:x(\d+(?:_\d)?))?(?:_(\d+))?_?R(\d+(?:_\d)?)\.xml$/i.exec(name);
    if (!m) return null;
    const dec = s => s.replace('_', '.');
    const first = m[2] ? `${m[1]}x${dec(m[2])}` : m[3] ? `${m[1]}/${m[3]}` : m[1];
    return { label: `${first} R${dec(m[4])}`, rim: dec(m[4]) };
  }
  function describe(root, path, size) {
    const rel = path.slice(root.length + 1).split('/'), name = rel[rel.length - 1];
    const s = sizeFromName(name);
    const rimI3d = /^R(\d+(?:_\d)?)_.*\.i3d$/i.exec(name);
    return { path, name, size, brand: rel.length > 1 ? rel[0] : '', model: rel.slice(0, -1).join('/'), kind: FS.zip.ext(name), measure: s ? s.label : null, rim: s ? s.rim : rimI3d ? rimI3d[1].replace('_', '.') : null };
  }
  function filter(items, f) {
    const words = (f.text || '').toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(i => (!f.brand || i.brand === f.brand) && (!f.rim || i.rim === f.rim) && (!f.kind || i.kind === f.kind)
      && (!f.category || f.tags?.[i.model] === f.category) && (!f.favorites || f.favs?.includes(i.path))
      && words.every(w => (i.path + ' ' + (i.measure || '')).toLowerCase().includes(w)));
  }
  FS.library = { sizeFromName, describe, filter };
})(globalThis.FS = globalThis.FS || {});
