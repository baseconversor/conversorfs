/* WHEEL MANAGER: pacote de roda (ZIP ou URL), plano de troca e aplicação. */
(function (FS) {
  const Z = () => FS.zip;
  const isWheelXml = bytes => { try { return FS.xml.parse(FS.pkg.decodeText(bytes)).root.name === 'wheel'; } catch { return false; } };
  const describe = (name, files) => ({ name, files, i3ds: [...files.keys()].filter(p => Z().ext(p) === 'i3d'), wheelXmls: [...files.keys()].filter(p => Z().ext(p) === 'xml' && isWheelXml(files.get(p))) });
  async function packageFromZip(bytes, name) {
    const ws = await FS.zip.open(bytes, name), files = new Map();
    for (const p of ws.list()) files.set(p, await ws.read(p));
    return describe(name.replace(/\.zip$/i, ''), files);
  }
  /* Na biblioteca: baixa o arquivo escolhido (XML de roda ou I3D) e tudo que ele declara, em cadeia. */
  async function packageFromStorage(path, download, root = 'data/shared/wheels') {
    const key = p => p.replace(/^data\//, ''), files = new Map(), tried = new Map(), missing = [];
    const get = p => { if (!tried.has(p)) tried.set(p, download(p).then(b => { files.set(key(p), b); return true; }, e => { const status = Number(e.status || e.statusCode || e.code); if (status === 400 || status === 404) return false; throw e; })); return tried.get(p); };
    if (!await get(path)) throw new Error('Arquivo não encontrado na biblioteca (ou sem permissão): ' + path);
    const queue = [path], seen = new Set(queue);
    while (queue.length) {
      const cur = queue.shift(), e = Z().ext(cur);
      if (e !== 'i3d' && e !== 'xml') continue;
      let refs = [];
      try { const src = FS.pkg.decodeText(files.get(key(cur))); refs = e === 'i3d' ? FS.i3d.dependencies(FS.i3d.parse(src), cur).map(d => d.ref) : FS.wheelxml.refs({ doc: FS.xml.parse(src) }).map(r => r.value); }
      catch { continue; /* o validador informa o arquivo ilegível */ }
      for (const ref of refs) {
        const r = ref.trim().replace(/\\/g, '/');
        if (r.startsWith('
    }
    const pkg = describe(Z().basename(path).replace(/\.(i3d|xml)$/i, ''), files), entry = key(path);
    pkg.entry = entry;
    pkg.missing = missing;
    for (const list of [pkg.i3ds, pkg.wheelXmls]) if (list.includes(entry)) list.sort((a, b) => (b === entry) - (a === entry));
    if (Z().ext(path) === 'i3d') pkg.wheelXmls = [];
    return pkg;
  }
  /* Fecho de dependências do I3D escolhido dentro do pacote. */
  function analyze(pkg, i3dPath) {
    const paths = new Set(pkg.files.keys());
    const i3d = FS.i3d.parse(FS.pkg.decodeText(pkg.files.get(i3dPath)));
    const needed = new Set([i3dPath]), missing = [], game = [], inexact = [], substitutes = [], rewrites = [];
    for (const d of FS.i3d.dependencies(i3d, i3dPath)) {
      const r = FS.pkg.resolve(paths, d.ref, [Z().dirname(i3dPath)]);
      if (r.status === 'ok' || r.status === 'extensao') {
        needed.add(r.path);
        if (r.status === 'extensao') substitutes.push(`${d.ref} → existe apenas ${r.path}`);
        if (r.data) { /* $data atendido pelo pacote: o caminho precisa virar relativo na cópia */
          const f = i3d.files.find(f => f.filename === d.ref);
          if (f) rewrites.push({ id: f.nodeId, attr: 'filename', target: r.path, oldExt: r.status === 'extensao' ? d.ref : null });
          else missing.push(`${d.ref} (shapes referenciado por $data não é suportado)`);
        }
      } else if (r.status === 'game') game.push(d.ref);
      else if (r.status === 'caixa') inexact.push(`${d.ref} → no pacote existe ${r.path}`);
      else missing.push(d.ref);
    }
    return { i3d, needed: [...needed], missing, game, inexact, substitutes, rewrites };
  }
  /* Reescreve referências de um arquivo copiado. XML de roda usa caminho a partir da raiz do mod; I3D, relativo a ele. */
  function rewrite(bytes, path, list, folder) {
    const src = FS.pkg.decodeText(bytes), doc = FS.xml.parse(src), changes = [];
    for (const r of list) {
      let value = r.modRoot ? folder + '/' + r.target : FS.pkg.relative(Z().dirname(path), r.target);
      /* textura substituta aceita: mantém a extensão declarada, como no arquivo original */
      const declared = doc.nodes[r.id].attrs.find(a => a.name === r.attr).value;
      if (FS.pkg.TEX.test(declared) && FS.pkg.TEX.test(r.target)) value = value.replace(/\w+$/, declared.match(/\w+$/)[0]);
      changes.push({ id: r.id, attr: r.attr, value });
      if (!r.modRoot && FS.xml.attr(doc.nodes[r.id], 'relativePath') !== null) changes.push({ id: r.id, attr: 'relativePath', value: 'true' });
    }
    return new TextEncoder().encode(FS.xml.apply(src, changes));
  }
  const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'roda';
  const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

  /* req: {targets:[wheel do scanner], pkg, i3dPath, nodeMap:{indiceAntigo:indiceNovo}, radius, width} */
  async function plan(ws, scan, req) {
    const report = FS.compat.check(scan, req);
    if (report.errors.length) return { ...report, ok: false };
    let folder = 'fsmm_wheels/' + slug(req.pkg.name), n = 1;
    const content = p => p === req.i3dPath && report.analysis.rewrites.length ? rewrite(req.pkg.files.get(p), p, report.analysis.rewrites, '') : req.pkg.files.get(p);
    const clashes = async f => { for (const p of report.analysis.needed) if (ws.has(f + '/' + p) && !sameBytes(await ws.read(f + '/' + p), content(p))) return true; return false; };
    while (await clashes(folder)) folder = `fsmm_wheels/${slug(req.pkg.name)}_${++n}`;
    const newRef = folder + '/' + req.i3dPath, changes = new Map(), summary = [];
    const add = (file, c, text) => { if (!changes.has(file)) changes.set(file, []); const l = changes.get(file); if (!l.some(x => x.id === c.id && x.attr === c.attr && x.text === c.text)) { l.push(c); summary.push(text); } };
    for (const t of req.targets) {
      add(t.from, t.attr ? { id: t.nodeId, attr: t.attr, value: newRef } : { id: t.nodeId, text: true, value: newRef }, `${t.from}: ${t.ref} → ${newRef}`);
      if (t.nodeAttr) { const v = req.nodeMap[t.nodeValue]; if (v !== t.nodeValue) add(t.from, { id: t.nodeId, attr: t.nodeAttr, value: v }, `${t.from}: ${t.nodeAttr} ${t.nodeValue} → ${v}`); }
      for (const p of report.physics.filter(p => p.target === t)) for (const key of ['radius', 'width']) if (req[key]) add(t.from, { id: p.id, attr: key, value: String(req[key]) }, `${t.from}: <${p.name}> ${key} ${p[key] ?? '—'} → ${req[key]}`);
    }
    return { ...report, ok: true, folder, newRef, changes, summary, copies: report.analysis.needed.map(p => [p, folder + '/' + p, content(p)]) };
  }
  /* Tudo é calculado antes de gravar: se algo falhar, o mod fica como estava. */
  async function apply(ws, pl, req) {
    if (!pl.ok) throw new Error('Plano com erros não pode ser aplicado');
    const out = [];
    for (const [file, list] of pl.changes) out.push([file, FS.xml.apply(await ws.text(file), list)]);
    for (const [, to, bytes] of pl.copies) out.push([to, bytes]);
    for (const [p, d] of out) ws.write(p, d);
  }
  FS.wheels = { packageFromZip, packageFromStorage, analyze, rewrite, slug, sameBytes, plan, apply };
})(globalThis.FS = globalThis.FS || {});
) && !FS.pkg.isData(r) || /^[a-z]+:/i.test(r)) continue;
        let candidates = [];
        if (FS.pkg.isData(r)) candidates = [Z().norm('data/' + r.slice(6))];
        else if (r.startsWith(root + '/')) candidates = [Z().norm(r)];
        else if (r.startsWith('data/')) candidates = [Z().norm(r)];
        else if (r.startsWith('shared/wheels/')) candidates = [Z().norm('data/' + r)];
        else {
          const relative = Z().norm((Z().dirname(cur) ? Z().dirname(cur) + '/' : '') + r);
          const rootRelative = Z().norm(root + '/' + r.replace(/^\\/+/, ''));
          candidates = [relative, rootRelative];
        }
        candidates = [...new Set(candidates.filter(p => p && p.startsWith(root + '/')))];
        if (!candidates.length) continue; /* referência fora da pasta liberada */
        let got = null;
        for (const full of candidates) {
          if (await get(full)) { got = full; break; }
          if (FS.pkg.TEX.test(full)) {
            for (const x of ['ast', 'dds', 'png']) {
              const alt = full.replace(/\\w+$/, x);
              if (alt !== full && await get(alt)) { got = alt; break; }
            }
            if (got) break;
          }
        }
        if (got && !seen.has(got)) { seen.add(got); queue.push(got); }
        else if (!got) missing.push({ from: cur, ref, expected: candidates.join(' | ') });
        if (files.size > 250) throw new Error('O conjunto da roda excede o limite seguro de 250 arquivos.');
      }
    }
    const pkg = describe(Z().basename(path).replace(/\.(i3d|xml)$/i, ''), files), entry = key(path);
    pkg.entry = entry;
    pkg.missing = missing;
    for (const list of [pkg.i3ds, pkg.wheelXmls]) if (list.includes(entry)) list.sort((a, b) => (b === entry) - (a === entry));
    if (Z().ext(path) === 'i3d') pkg.wheelXmls = [];
    return pkg;
  }
  /* Fecho de dependências do I3D escolhido dentro do pacote. */
  function analyze(pkg, i3dPath) {
    const paths = new Set(pkg.files.keys());
    const i3d = FS.i3d.parse(FS.pkg.decodeText(pkg.files.get(i3dPath)));
    const needed = new Set([i3dPath]), missing = [], game = [], inexact = [], substitutes = [], rewrites = [];
    for (const d of FS.i3d.dependencies(i3d, i3dPath)) {
      const r = FS.pkg.resolve(paths, d.ref, [Z().dirname(i3dPath)]);
      if (r.status === 'ok' || r.status === 'extensao') {
        needed.add(r.path);
        if (r.status === 'extensao') substitutes.push(`${d.ref} → existe apenas ${r.path}`);
        if (r.data) { /* $data atendido pelo pacote: o caminho precisa virar relativo na cópia */
          const f = i3d.files.find(f => f.filename === d.ref);
          if (f) rewrites.push({ id: f.nodeId, attr: 'filename', target: r.path, oldExt: r.status === 'extensao' ? d.ref : null });
          else missing.push(`${d.ref} (shapes referenciado por $data não é suportado)`);
        }
      } else if (r.status === 'game') game.push(d.ref);
      else if (r.status === 'caixa') inexact.push(`${d.ref} → no pacote existe ${r.path}`);
      else missing.push(d.ref);
    }
    return { i3d, needed: [...needed], missing, game, inexact, substitutes, rewrites };
  }
  /* Reescreve referências de um arquivo copiado. XML de roda usa caminho a partir da raiz do mod; I3D, relativo a ele. */
  function rewrite(bytes, path, list, folder) {
    const src = FS.pkg.decodeText(bytes), doc = FS.xml.parse(src), changes = [];
    for (const r of list) {
      let value = r.modRoot ? folder + '/' + r.target : FS.pkg.relative(Z().dirname(path), r.target);
      /* textura substituta aceita: mantém a extensão declarada, como no arquivo original */
      const declared = doc.nodes[r.id].attrs.find(a => a.name === r.attr).value;
      if (FS.pkg.TEX.test(declared) && FS.pkg.TEX.test(r.target)) value = value.replace(/\w+$/, declared.match(/\w+$/)[0]);
      changes.push({ id: r.id, attr: r.attr, value });
      if (!r.modRoot && FS.xml.attr(doc.nodes[r.id], 'relativePath') !== null) changes.push({ id: r.id, attr: 'relativePath', value: 'true' });
    }
    return new TextEncoder().encode(FS.xml.apply(src, changes));
  }
  const slug = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'roda';
  const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

  /* req: {targets:[wheel do scanner], pkg, i3dPath, nodeMap:{indiceAntigo:indiceNovo}, radius, width} */
  async function plan(ws, scan, req) {
    const report = FS.compat.check(scan, req);
    if (report.errors.length) return { ...report, ok: false };
    let folder = 'fsmm_wheels/' + slug(req.pkg.name), n = 1;
    const content = p => p === req.i3dPath && report.analysis.rewrites.length ? rewrite(req.pkg.files.get(p), p, report.analysis.rewrites, '') : req.pkg.files.get(p);
    const clashes = async f => { for (const p of report.analysis.needed) if (ws.has(f + '/' + p) && !sameBytes(await ws.read(f + '/' + p), content(p))) return true; return false; };
    while (await clashes(folder)) folder = `fsmm_wheels/${slug(req.pkg.name)}_${++n}`;
    const newRef = folder + '/' + req.i3dPath, changes = new Map(), summary = [];
    const add = (file, c, text) => { if (!changes.has(file)) changes.set(file, []); const l = changes.get(file); if (!l.some(x => x.id === c.id && x.attr === c.attr && x.text === c.text)) { l.push(c); summary.push(text); } };
    for (const t of req.targets) {
      add(t.from, t.attr ? { id: t.nodeId, attr: t.attr, value: newRef } : { id: t.nodeId, text: true, value: newRef }, `${t.from}: ${t.ref} → ${newRef}`);
      if (t.nodeAttr) { const v = req.nodeMap[t.nodeValue]; if (v !== t.nodeValue) add(t.from, { id: t.nodeId, attr: t.nodeAttr, value: v }, `${t.from}: ${t.nodeAttr} ${t.nodeValue} → ${v}`); }
      for (const p of report.physics.filter(p => p.target === t)) for (const key of ['radius', 'width']) if (req[key]) add(t.from, { id: p.id, attr: key, value: String(req[key]) }, `${t.from}: <${p.name}> ${key} ${p[key] ?? '—'} → ${req[key]}`);
    }
    return { ...report, ok: true, folder, newRef, changes, summary, copies: report.analysis.needed.map(p => [p, folder + '/' + p, content(p)]) };
  }
  /* Tudo é calculado antes de gravar: se algo falhar, o mod fica como estava. */
  async function apply(ws, pl, req) {
    if (!pl.ok) throw new Error('Plano com erros não pode ser aplicado');
    const out = [];
    for (const [file, list] of pl.changes) out.push([file, FS.xml.apply(await ws.text(file), list)]);
    for (const [, to, bytes] of pl.copies) out.push([to, bytes]);
    for (const [p, d] of out) ws.write(p, d);
  }
  FS.wheels = { packageFromZip, packageFromStorage, analyze, rewrite, slug, sameBytes, plan, apply };
})(globalThis.FS = globalThis.FS || {});
