/* MOD SCANNER: mapeia arquivos, referências e configurações de rodas sem presumir uma estrutura fixa. */
(function (FS) {
  const REF = /\.(i3d|xml|dds|png|jpe?g|ast|ogg|wav|lua|shapes|gls)$/i;
  const WHEEL = /wheel|tire|tyre|rim|crawler/i;

  /* baseDirs: pastas onde a referência pode estar, em ordem. */
  function resolve(paths, lower, ref, baseDirs) {
    let r = ref.trim().replace(/\\/g, '/');
    if (/^\$moddir\$\/?/i.test(r)) { r = r.replace(/^\$moddir\$\/?/i, ''); baseDirs = ['']; }
    if (r.startsWith('$')) return { status: 'game' };
    if (/^[a-z]+:\/\//i.test(r)) return { status: 'externo' };
    const cands = baseDirs.map(d => FS.zip.norm((d ? d + '/' : '') + r)).filter(Boolean);
    for (const c of cands) if (paths.has(c)) return { status: 'ok', path: c };
    for (const c of cands) if (lower.has(c.toLowerCase())) return { status: 'caixa', path: lower.get(c.toLowerCase()) };
    for (const c of cands) { const stem = c.replace(/\.\w+$/, ''); for (const e of ['dds', 'png', 'ast']) if (/\.(dds|png|ast)$/i.test(c) && paths.has(stem + '.' + e)) return { status: 'extensao', path: stem + '.' + e }; }
    return { status: 'faltando' };
  }

  async function scan(ws) {
    const list = ws.list(), paths = new Set(list), lower = new Map(list.map(p => [p.toLowerCase(), p]));
    const res = { files: list.map(p => ({ path: p, ext: FS.zip.ext(p), size: ws.size(p) })), xmls: new Map(), i3ds: new Map(), errors: [], refs: [], wheels: [], vehicles: [], modDesc: null };
    for (const p of list) {
      const e = FS.zip.ext(p); if (e !== 'xml' && e !== 'i3d') continue;
      try {
        const src = await ws.text(p);
        if (e === 'i3d') {
          const i = FS.i3d.parse(src); res.i3ds.set(p, i);
          for (const d of FS.i3d.dependencies(i, p)) res.refs.push({ from: p, ref: d.ref, kind: d.kind, ...resolve(paths, lower, d.ref, [FS.zip.dirname(p)]) });
        } else {
          const doc = FS.xml.parse(src); res.xmls.set(p, doc);
          if (/(^|\/)moddesc\.xml$/i.test(p)) res.modDesc = p;
          if (doc.root.name === 'vehicle') res.vehicles.push(p);
          for (const n of doc.nodes) {
            const found = n.attrs.filter(a => REF.test(a.value.trim())).map(a => ({ attr: a.name, value: a.value }));
            if (n.text !== null && REF.test(n.text.trim()) && !/[\n<]/.test(n.text.trim())) found.push({ attr: null, value: n.text.trim() });
            const xp = FS.xml.path(n);
            for (const f of found) {
              const r = { from: p, ref: f.value, attr: f.attr, nodeId: n.id, xpath: xp, ...resolve(paths, lower, f.value, ['', FS.zip.dirname(p)]) };
              res.refs.push(r);
              if (FS.zip.ext(f.value) === 'i3d' && WHEEL.test(xp)) {
                const nodeAttr = n.attrs.find(a => /^(node|index|indexPath)$/.test(a.name));
                res.wheels.push({ ...r, nodeAttr: nodeAttr ? nodeAttr.name : null, nodeValue: nodeAttr ? nodeAttr.value : null });
              }
            }
          }
        }
      } catch (err) { res.errors.push({ path: p, message: err.message }); }
    }
    /* configurações de rodas: elementos <wheel> com seus parâmetros */
    res.wheelElements = [];
    for (const [p, doc] of res.xmls) for (const n of doc.nodes) if (/^wheel$/i.test(n.name)) res.wheelElements.push({ path: p, id: n.id, xpath: FS.xml.path(n) });
    return res;
  }
  /* parâmetros comuns, detectados pelo nome. Só aparecem se existirem no XML do mod. */
  function quickParams(doc) {
    const groups = [['Potência', /^(hp|power|maxpower|horsepower)$|motor.*#(torquescale|hp|power)$/i], ['Velocidade', /(max(forward|backward)?speed|speedlimit|workingspeed)/i], ['Rodas', /(wheel|tire|physics).*#(radius|width|mass|frictionscale|maxlongstiffness|suspTravel|spring|damper)$/i], ['Preço e loja', /(^|#)(price|dailyupkeep)$/i], ['Capacidade', /#(capacity|fuelcapacity)$|^capacity$/i]];
    const out = [];
    for (const n of doc.nodes) {
      const items = n.attrs.map(a => ({ id: n.id, attr: a.name, value: a.value }));
      if (n.text !== null && !n.children.length && n.text.trim()) items.push({ id: n.id, attr: null, value: n.text });
      for (const it of items) {
        if (FS.xml.inferType(it.value) !== 'number') continue;
        const key = FS.xml.path(n) + (it.attr ? '#' + it.attr : '');
        const g = groups.find(([, re]) => re.test(it.attr || n.name) || re.test(key));
        if (g) out.push({ ...it, group: g[0], label: key });
      }
    }
    return out;
  }
  FS.scanner = { scan, resolve, quickParams };
})(globalThis.FS = globalThis.FS || {});
