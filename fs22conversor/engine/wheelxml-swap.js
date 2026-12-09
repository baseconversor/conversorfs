/* TROCA POR XML DE RODA: planeja tudo antes; qualquer pendência bloqueia. */
(function (FS) {
  const SIZE_TOLERANCE = 0.10;
  const num = v => v !== undefined && v !== null && String(v).trim() !== '' && Number(v) > 0 ? Number(v) : null;

  /* req: {pkg, xmlPath, configId, targets:[entradas de FS.vehicle.identify], physicsMode:'atualizar'|'manter', allowSubstitute, confirmSize, oldRadius:{idAlvo:valor}} */
  async function forceInsertPlan(ws, req) {
    const errors = [], warnings = [], summary = [];
    let wheelDoc;
    try { wheelDoc = FS.wheelxml.parse(FS.pkg.decodeText(req.pkg.files.get(req.xmlPath))); }
    catch (e) { return { ok: false, errors: ["Não foi possível abrir o XML principal da roda: " + e.message], warnings }; }
    const paths = new Set(req.pkg.files.keys());
    const base = "wheelReplacement/" + FS.wheels.slug(req.pkg.name);
    let folder = base, n = 1, outputs;
    const buildOutputs = () => {
      const out = new Map();
      for (const [path, original] of req.pkg.files) {
        let bytes = original;
        const ext = FS.zip.ext(path);
        try {
          if (ext === "xml") {
            const doc = FS.xml.parse(FS.pkg.decodeText(bytes)), changes = [];
            for (const node of doc.nodes) for (const attr of node.attrs) {
              if (!FS.pkg.REF.test(attr.value.trim())) continue;
              const raw = attr.value.trim().replace(/^\$data\/shared\/wheels\//i, "shared/wheels/");
              const found = FS.pkg.resolve(paths, raw, ["", FS.zip.dirname(path)]);
              if (found.path && paths.has(found.path)) changes.push({ id: node.id, attr: attr.name, target: found.path, modRoot: true });
            }
            if (changes.length) bytes = FS.wheels.rewrite(bytes, path, changes, folder);
          } else if (ext === "i3d") {
            const i3d = FS.i3d.parse(FS.pkg.decodeText(bytes)), changes = [];
            for (const file of i3d.files) {
              if (!file.filename) continue;
              const raw = file.filename.trim().replace(/^\$data\/shared\/wheels\//i, "shared/wheels/");
              const found = FS.pkg.resolve(paths, raw, ["", FS.zip.dirname(path)]);
              if (found.path && paths.has(found.path)) changes.push({ id: file.nodeId, attr: "filename", target: found.path, modRoot: true });
            }
            const shapes = i3d.doc.nodes.find(node => node.name === "Shapes");
            if (shapes) {
              const ref = FS.xml.attr(shapes, "externalShapesFile");
              if (ref) {
                const raw = ref.trim().replace(/^\$data\/shared\/wheels\//i, "shared/wheels/");
                const found = FS.pkg.resolve(paths, raw, ["", FS.zip.dirname(path)]);
                if (found.path && paths.has(found.path)) changes.push({ id: shapes.id, attr: "externalShapesFile", target: found.path, modRoot: true });
              }
            }
            if (changes.length) bytes = FS.wheels.rewrite(bytes, path, changes, folder);
          }
        } catch (_) {
          // A escolha manual não é bloqueada por uma checagem estrutural; o arquivo original segue no pacote.
        }
        out.set(folder + "/" + path, bytes);
      }
      return out;
    };
    for (;;) {
      outputs = buildOutputs();
      let clash = false;
      for (const [dest, bytes] of outputs) {
        if (ws.has(dest) && !FS.wheels.sameBytes(await ws.read(dest), bytes)) { clash = true; break; }
      }
      if (!clash) break;
      folder = base + "_" + (++n);
    }
    const newRef = folder + "/" + req.xmlPath, changes = new Map();
    for (const target of req.targets) {
      const list = changes.get(target.file) || [];
      changes.set(target.file, list);
      const doc = await ws.text(target.file);
      const parsed = FS.xml.parse(doc), node = parsed.nodes[target.id];
      if (!node) continue;
      list.push({ id: target.id, attr: "filename", value: newRef });
      const oldConfig = FS.xml.attr(node, "configId");
      if (oldConfig !== null || req.configId !== "default") {
        list.push({ id: target.id, attr: "configId", value: req.configId || "default" });
      }
      summary.push(target.file + ": roda selecionada inserida → " + newRef);
    }
    return { ok: true, errors, warnings, summary, folder, newRef, changes, outputs, copies: [...outputs.keys()], manual: true };
  }
  async function plan(ws, scan, req) {
    if (req.forceInsert) return forceInsertPlan(ws, req);
    const errors = [], warnings = [], summary = [], need = new Set([req.xmlPath]), rewrites = new Map();
    const fail = () => ({ ok: false, errors: [...new Set(errors)], warnings: [...new Set(warnings)] });
    const paths = new Set(req.pkg.files.keys());
    for (const item of req.pkg.missing || []) {
      errors.push(`Dependência da biblioteca ausente: ${item.expected} (referenciada por ${item.from}: ${item.ref}).`);
    }
    let w, data;
    try { w = FS.wheelxml.parse(FS.pkg.decodeText(req.pkg.files.get(req.xmlPath))); data = FS.wheelxml.merged(w, req.configId); }
    catch (e) { errors.push('XML de roda: ' + e.message); return fail(); }
    if (!req.targets.length) errors.push('Nenhuma roda do veículo foi selecionada.');
    const radius = num(data.physics.radius), width = num(data.physics.width);
    if (!radius || !width) errors.push('A roda nova não declara radius e width válidos.');
    if (!data.parts.tire?.filename) errors.push('A configuração escolhida não declara <tire filename>.');

    /* fecho de dependências de todas as referências do XML de roda */
    const selected = new Set(Object.values(data.parts).map(p => p.filename).filter(Boolean));
    const i3ds = new Map();
    const edit = (file, change) => { if (!rewrites.has(file)) rewrites.set(file, []); rewrites.get(file).push(change); };
    function addI3d(path) {
      if (i3ds.has(path)) return;
      let a; try { a = FS.wheels.analyze(req.pkg, path); } catch (e) { errors.push(`${path}: ${e.message}`); return; }
      i3ds.set(path, a);
      a.needed.forEach(p => need.add(p));
      a.missing.forEach(m => errors.push(`${path}: dependência ausente ${m}`));
      a.inexact.forEach(m => errors.push(`${path}: maiúsculas/minúsculas ${m}`));
      a.substitutes.forEach(m => (req.allowSubstitute ? warnings : errors).push(`Textura com outra extensão: ${m}`));
      a.i3d.problems.forEach(m => errors.push(`${path}: ${m}`));
      a.game.forEach(m => (/\.(shapes|i3d)$/i.test(m) ? errors : warnings).push(`Depende de arquivo do jogo não incluído: ${m}`));
      a.rewrites.forEach(r => edit(path, r));
    }
    for (const r of FS.wheelxml.refs(w)) {
      const found = FS.pkg.resolve(paths, r.value, ['', FS.zip.dirname(req.xmlPath)]);
      const required = selected.has(r.value);
      if (found.status === 'game') { if (required) errors.push(`Não verificável: ${r.value} não está no pacote nem na biblioteca.`); else warnings.push(`Referência mantida para o jogo: ${r.value}`); continue; }
      if (found.status === 'caixa' || found.status === 'faltando') { errors.push(`XML de roda: ${found.status === 'caixa' ? 'maiúsculas/minúsculas não conferem' : 'arquivo ausente'}: ${r.value}`); continue; }
      if (found.status === 'extensao') (req.allowSubstitute ? warnings : errors).push(`Textura com outra extensão: ${r.value} → ${found.path}`);
      need.add(found.path); edit(req.xmlPath, { id: r.id, attr: r.attr, target: found.path, modRoot: true });
      if (FS.zip.ext(found.path) === 'i3d') addI3d(found.path);
    }

    // Alguns pacotes possuem XMLs intermediários para aros ou subconjuntos.
    // Reescreve também as referências internas desses XMLs, não apenas o XML principal da roda.
    for (const [xmlPath, bytes] of req.pkg.files) {
      if (FS.zip.ext(xmlPath) !== 'xml' || xmlPath === req.xmlPath) continue;
      let doc;
      try { doc = FS.xml.parse(FS.pkg.decodeText(bytes)); }
      catch (e) { errors.push(`${xmlPath}: XML de dependência ilegível: ${e.message}`); continue; }
      for (const node of doc.nodes) for (const attr of node.attrs) {
        if (!FS.pkg.REF.test(attr.value.trim())) continue;
        const found = FS.pkg.resolve(paths, attr.value, ['', FS.zip.dirname(xmlPath)]);
        if (found.path && paths.has(found.path)) {
          need.add(found.path);
          edit(xmlPath, { id: node.id, attr: attr.name, target: found.path, modRoot: true });
          if (FS.zip.ext(found.path) === 'i3d') addI3d(found.path);
        } else if (found.status === 'caixa' || found.status === 'faltando') {
          errors.push(`${xmlPath}: dependência interna não resolvida ${attr.value}.`);
        }
      }
    }

    for (const t of req.targets) {
      const who = `${t.xpath} #${t.id}`;
      if (t.type !== 'xml') { errors.push(`${who}: não usa XML de roda (tipo ${t.type}).`); continue; }
      if (t.overrides.length) errors.push(`${who}: o veículo sobrepõe ${t.overrides.join(', ')} (arquivo/nó). A roda nova não seria aplicada por completo.`);
      for (const [name, part] of Object.entries(data.parts)) {
        if (!part.filename) continue;
        const found = FS.pkg.resolve(paths, part.filename, ['', FS.zip.dirname(req.xmlPath)]);
        const a = found.path && i3ds.get(found.path); if (!a) continue;
        const node = FS.wheelxml.nodeFor(part, t.isLeft), side = t.isLeft ? 'esquerdo' : 'direito';
        if (node === null) (name === 'tire' ? errors : warnings).push(`<${name}> não declara nó para o lado ${side}.`);
        else if (!FS.i3d.resolveNode(a.i3d, node)) errors.push(`<${name}>: nó "${node}" (lado ${side}) não existe em ${found.path}.`);
      }
      if (t.sideAssumed) warnings.push(`${who}: sem isLeft; considerado lado esquerdo.`);
      const old = num(t.radius) ?? num(req.oldRadius?.[t.id]);
      if (radius) {
        if (!old) { if (!req.confirmSize) errors.push(`${who}: raio atual desconhecido; confirme o tamanho para continuar.`); else warnings.push(`${who}: tamanho não comparado.`); }
        else if (Math.abs(radius - old) / old > SIZE_TOLERANCE) (req.confirmSize ? warnings : errors).push(`${who}: raio muda de ${old} para ${radius} m (mais de ${SIZE_TOLERANCE * 100}%). Pode não ser compatível com o veículo.`);
      }
    }
    if (errors.length) return fail();

    /* destino e conteúdo final das cópias */
    const base = 'wheelReplacement/' + FS.wheels.slug(req.pkg.name);
    let folder, outputs, n = 1;
    for (;;) {
      folder = n === 1 ? base : `${base}_${n}`; outputs = new Map(); let clash = false;
      for (const p of need) {
        let bytes = req.pkg.files.get(p);
        if (rewrites.has(p)) bytes = FS.wheels.rewrite(bytes, p, rewrites.get(p), folder);
        const dest = folder + '/' + p; outputs.set(dest, bytes);
        if (ws.has(dest) && !FS.wheels.sameBytes(await ws.read(dest), bytes)) clash = true;
      }
      if (!clash) break; n++;
    }
    const newRef = folder + '/' + req.xmlPath, changes = new Map();
    for (const t of req.targets) {
      const list = changes.get(t.file) || []; changes.set(t.file, list);
      const set = (id, attr, value, from) => { if (String(from ?? '') === String(value)) return; list.push({ id, attr, value: String(value) }); summary.push(`${t.file} #${id}: ${attr} ${from ?? '—'} → ${value}`); };
      const doc = scan.xmls.get(t.file), el = doc.nodes[t.id];
      set(t.id, 'filename', newRef, FS.xml.attr(el, 'filename'));
      const oldCfg = FS.xml.attr(el, 'configId');
      // Respeita a configuração correspondente de cada eixo/roda (truckFront,
      // dual, dualConnector etc.). Se a roda escolhida não tiver esse ID,
      // utiliza seu bloco <default>, sem propagar o ID da primeira roda a todas.
      const targetConfigId = t.configId && w.ids.includes(t.configId) ? t.configId : 'default';
      if (oldCfg !== null || targetConfigId !== 'default') set(t.id, 'configId', targetConfigId, oldCfg);
      const holders = [el, t.physicsId !== null ? doc.nodes[t.physicsId] : null].filter(Boolean);
      for (const h of holders) for (const a of h.attrs) {
        if (a.name === 'radius' || a.name === 'width') { if (req.physicsMode === 'manter') warnings.push(`O veículo mantém ${a.name}=${a.value}, que prevalece sobre a roda nova.`); else set(h.id, a.name, a.name === 'radius' ? radius : width, a.value); }
        else if (/^(mass|frictionScale|maxLongStiffness|maxLatStiffness|maxLatStiffnessLoad|tireType|widthOffset|xOffset)$/.test(a.name)) warnings.push(`O veículo sobrepõe ${a.name}=${a.value}; foi preservado.`);
      }
    }
    warnings.push('Cubos, bitola, para-lamas e animações não são ajustados. Estrutura baseada no FS19: teste no seu FS20.');
    return { ok: true, errors: [], warnings: [...new Set(warnings)], summary, folder, newRef, changes, outputs, copies: [...outputs.keys()] };
  }
  async function apply(ws, pl) {
    if (!pl.ok) throw new Error('Plano com erros não pode ser aplicado');
    const out = [];
    for (const [file, list] of pl.changes) if (list.length) out.push([file, FS.xml.apply(await ws.text(file), list)]);
    for (const [p, d] of pl.outputs) out.push([p, d]);
    for (const [p, d] of out) ws.write(p, d);
  }
  FS.xmlswap = { plan, apply, SIZE_TOLERANCE };
})(globalThis.FS = globalThis.FS || {});
