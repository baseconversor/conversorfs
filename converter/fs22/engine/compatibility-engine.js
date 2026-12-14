/* COMPATIBILITY ENGINE: decide se a troca pode ser feita por completo. Na dúvida, bloqueia. */
(function (FS) {
  const near = (doc, id) => { /* sobe até o <wheel> que contém a referência e procura radius/width */
    let n = doc.nodes[id];
    while (n.parent && !/^wheel$/i.test(n.name)) n = n.parent;
    if (!/^wheel$/i.test(n.name)) return [];
    const out = [];
    const walk = x => { const r = FS.xml.attr(x, 'radius'), w = FS.xml.attr(x, 'width'); if (r !== null || w !== null) out.push({ id: x.id, name: x.name, radius: r, width: w }); x.children.forEach(walk); };
    walk(n); return out;
  };
  function check(scan, req) {
    const errors = [], warnings = [], physics = []; let analysis = null;
    if (!req.targets.length) errors.push('Nenhuma referência de roda do veículo foi selecionada.');
    if (!req.pkg.files.has(req.i3dPath)) errors.push('Arquivo I3D da roda não encontrado no pacote.');
    else try { analysis = FS.wheels.analyze(req.pkg, req.i3dPath); } catch (e) { errors.push(`I3D da roda: ${e.message}`); }
    if (analysis) {
      analysis.missing.forEach(m => errors.push(`Dependência ausente no pacote da roda: ${m}`));
      analysis.inexact.forEach(m => errors.push(`Maiúsculas/minúsculas não conferem (Android diferencia): ${m}`));
      analysis.substitutes.forEach(m => (req.allowSubstitute ? warnings : errors).push(`Textura com outra extensão: ${m}`));
      analysis.i3d.problems.forEach(m => errors.push(`I3D da roda: ${m}`));
      if (!analysis.i3d.scene.length) errors.push('O I3D da roda não possui nós na cena.');
      analysis.game.forEach(m => warnings.push(`Usa arquivo do jogo (${m}). Confirme que existe no FS20.`));
      if (analysis.needed.some(p => /\.dds$/i.test(p))) warnings.push('A roda usa texturas DDS. Para FS20 mobile pode ser preciso converter para PNG.');
    }
    for (const t of req.targets) {
      if (t.nodeAttr && analysis) {
        const v = req.nodeMap[t.nodeValue];
        if (v === undefined || v === '' || !FS.i3d.resolveNode(analysis.i3d, v)) errors.push(`O veículo usa o nó "${t.nodeValue}" da roda antiga; escolha um nó equivalente existente na roda nova.`);
      }
      const doc = scan.xmls.get(t.from);
      for (const p of near(doc, t.nodeId)) physics.push({ ...p, target: t });
    }
    for (const k of ['radius', 'width']) if (req[k] && !(Number(req[k]) > 0 && Number(req[k]) < 10)) errors.push(`${k === 'radius' ? 'Raio' : 'Largura'} deve ser um número entre 0 e 10 (metros).`);
    if (!req.radius || !req.width) warnings.push('Raio/largura não informados serão mantidos. Se a roda nova tiver outro tamanho, o veículo pode flutuar ou afundar.');
    if ((req.radius || req.width) && !physics.length &&
        !req.targets.every(t => t.externalXml === true && Number(t.radius) > 0 && Number(t.width) > 0)) {
      errors.push('Não há radius/width junto à referência selecionada nem medidas válidas no XML externo da roda.');
    }
    warnings.push('Cubos, para-lamas, animações e bitola não são ajustados automaticamente. Teste no jogo.');
    return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], physics, analysis };
  }
  /* Explica por que um mod não permite a troca automática nesta versão. */
  function explainNoTargets(scan) {
    const why = [];
    if (!scan.vehicles.length) why.push('Nenhum XML de veículo (<vehicle>) foi encontrado.');
    if (scan.wheelElements.length) why.push(`Há ${scan.wheelElements.length} elemento(s) <wheel>, mas sem referência a um I3D de roda separado. A geometria provavelmente está dentro do I3D do veículo: seria preciso enxertar nós, materiais e geometrias no I3D principal (ainda não implementado).`);
    else why.push('Nenhuma configuração de roda reconhecida nos XML.');
    const viaXml = scan.refs.filter(r => /wheel|tire|rim/i.test(r.ref) && /\.xml$/i.test(r.ref));
    if (viaXml.length) why.push(`O veículo aponta para ${viaXml.length} XML de roda (ex.: ${viaXml[0].ref}). Escolha um XML de roda na biblioteca para usar a troca por XML.`);
    scan.errors.forEach(e => why.push(`${e.path}: ${e.message}`));
    return why;
  }
  FS.compat = { check, explainNoTargets };
})(globalThis.FS = globalThis.FS || {});
