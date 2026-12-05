/* DEPENDENCY ENGINE: árvore XML → I3D → SHAPES/texturas. */
(function (FS) {
  const kindOf = p => { const e = FS.zip.ext(p); return e === 'shapes' ? 'SHAPES' : FS.pkg.TEX.test(p) || /jpe?g$/.test(e) ? 'textura' : e.toUpperCase(); };
  /* source: {paths:Set, read(path)} */
  async function tree(source, rootPath) {
    const out = [], seen = new Set();
    async function walk(path, depth, label, status) {
      const row = { path, label, depth, kind: kindOf(path || label), status, note: '' }; out.push(row);
      if (!path) return;
      if (seen.has(path)) { row.note = 'já listado'; return; }
      seen.add(path);
      const e = FS.zip.ext(path), dir = FS.zip.dirname(path);
      if (e === 'shapes') { row.note = 'binário: conteúdo não é lido'; return; }
      if (e !== 'xml' && e !== 'i3d') return;
      let deps;
      try {
        const src = FS.pkg.decodeText(await source.read(path));
        if (e === 'i3d') deps = FS.i3d.dependencies(FS.i3d.parse(src), path).map(d => ({ ref: d.ref, dirs: [dir] }));
        else deps = FS.xml.parse(src).nodes.flatMap(n => [...n.attrs.map(a => a.value), n.text || '']).filter(v => FS.pkg.REF.test(v.trim()) && !/[\n<]/.test(v.trim())).map(v => ({ ref: v.trim(), dirs: ['', dir] }));
      } catch (err) { row.status = 'ilegível'; row.note = err.message; return; }
      const done = new Set();
      for (const d of deps) {
        if (done.has(d.ref) || depth > 6) continue; done.add(d.ref);
        const r = FS.pkg.resolve(source.paths, d.ref, d.dirs);
        await walk(r.path || null, depth + 1, d.ref, r.status);
      }
    }
    await walk(rootPath, 0, rootPath, 'ok');
    return out;
  }
  const STATUS = { ok: '✔', game: 'jogo', faltando: '✖ falta', caixa: '✖ maiúsc./minúsc.', extensao: '⚠ outra extensão', 'ilegível': '✖ ilegível', externo: 'externo' };
  const format = rows => rows.map(r => `${'  '.repeat(r.depth)}[${STATUS[r.status] || r.status}] ${r.kind} ${r.label}${r.path && r.path !== r.label ? ' → ' + r.path : ''}${r.note ? ' (' + r.note + ')' : ''}`).join('\n');
  FS.deps = { tree, format };
})(globalThis.FS = globalThis.FS || {});
