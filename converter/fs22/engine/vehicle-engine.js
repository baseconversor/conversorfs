/* VEHICLE ENGINE: identifica configurações de rodas e inventaria geometria incorporada no I3D principal. */
(function (FS) {
  const A = (n, k) => FS.xml.attr(n, k);
  const WHEELISH = /^(wheel|additionalWheel|dynamicallyLoadedWheel)$/i;
  const all = n => [n, ...n.children.flatMap(all)];
  /* subárvore sem entrar em outras rodas aninhadas */
  const own = n => [n, ...n.children.filter(c => !WHEELISH.test(c.name)).flatMap(own)];
  function configOf(n) {
    for (let p = n.parent; p; p = p.parent) if (/^wheelConfiguration$/i.test(p.name)) {
      const index = p.parent.children.filter(c => c.name === p.name).indexOf(p) + 1;
      return { key: p.id, label: `Configuração ${index}${A(p, 'saveId') ? ' · ' + A(p, 'saveId') : ''}${A(p, 'name') ? ' · ' + A(p, 'name') : ''}` };
    }
    return { key: -1, label: 'Fora de wheelConfiguration' };
  }
  function identify(scan) {
    const out = [];
    for (const file of scan.vehicles) for (const n of scan.xmls.get(file).nodes) {
      if (!WHEELISH.test(n.name)) continue;
      const parts = own(n), physics = n.children.find(c => c.name === 'physics');
      const val = k => (physics && A(physics, k)) ?? A(n, k);
      const filename = A(n, 'filename');
      const direct = scan.wheels.filter(w => w.from === file && parts.some(x => x.id === w.nodeId));
      const overrides = parts.filter(x => x !== n && FS.wheelxml.PARTS.includes(x.name) && x.attrs.some(a => /^(filename|node|nodeLeft|nodeRight)$/.test(a.name))).map(x => x.name);
      const repr = val('repr'), driveNode = val('driveNode');
      let type = 'indefinido';
      if (filename && /\.xml$/i.test(filename.trim())) type = 'xml';
      else if (direct.length) type = 'i3d';
      else if (repr || driveNode) type = 'interno';
      if (type === 'indefinido' && !physics) continue; /* ex.: elemento sem dados de roda */
      const left = A(n, 'isLeft');
      out.push({ file, id: n.id, tag: n.name, xpath: FS.xml.path(n), config: configOf(n), type, filename, configId: A(n, 'configId') || 'default',
        isLeft: left !== 'false', sideAssumed: left === null, repr, driveNode, radius: val('radius'), width: val('width'), physicsId: physics ? physics.id : null, overrides: [...new Set(overrides)], direct });
    }
    return out;
  }
  function mainI3d(scan, file) {
    const doc = scan.xmls.get(file), base = doc.root.children.find(c => c.name === 'base');
    if (!base) return null;
    const fn = base.children.find(c => c.name === 'filename');
    const ref = A(base, 'filename') || (fn && fn.text && fn.text.trim());
    if (!ref) return null;
    const r = scan.refs.find(r => r.from === file && r.ref.trim() === ref);
    return r && r.path && scan.i3ds.has(r.path) ? r.path : null;
  }
  /* Inventário do que uma futura substituição precisaria tratar. Nunca altera o mod. */
  function inventory(scan, wheel) {
    const blockers = [], i3dPath = mainI3d(scan, wheel.file);
    const result = { veiculo: wheel.file, roda: wheel.xpath, i3dPrincipal: i3dPath, no: null, bloqueios: blockers };
    if (!i3dPath) { blockers.push('Não foi possível localizar um I3D principal legível em <base>.'); return result; }
    const i3d = scan.i3ds.get(i3dPath), doc = scan.xmls.get(wheel.file);
    const maps = new Map(doc.nodes.filter(n => /^i3dMapping$/i.test(n.name)).map(n => [A(n, 'id'), A(n, 'node')]));
    const ref = wheel.repr || wheel.driveNode, index = maps.get(ref) ?? ref;
    const node = index ? FS.i3d.resolveNode(i3d, index) : null;
    if (!node) { blockers.push(`O nó "${ref}" não foi resolvido no I3D principal.`); return result; }
    const list = FS.i3d.indexList(i3d), byXml = new Map(list.map(e => [FS.i3d.resolveNode(i3d, e.index).xmlId, e.index]));
    const sub = all(node), ids = new Set(sub.map(x => x.xmlId)), outside = list.map(e => FS.i3d.resolveNode(i3d, e.index)).filter(x => !ids.has(x.xmlId));
    const shapeIds = [...new Set(sub.map(x => x.shapeId).filter(x => x !== null))];
    const materialIds = [...new Set(sub.flatMap(x => x.materialIds))];
    const mats = materialIds.map(id => i3d.materials.find(m => m.id === id)).filter(Boolean);
    result.no = { referencia: ref, indice: byXml.get(node.xmlId), nome: node.name };
    result.nos = sub.map(x => ({ indice: byXml.get(x.xmlId), nome: x.name, tipo: x.type, translacao: x.translation, rotacao: x.rotation, escala: x.scale }));
    result.geometrias = shapeIds.map(id => ({ shapeId: id, nome: i3d.shapes.find(s => s.id === id)?.name || '(no .shapes)', compartilhada: outside.some(x => x.shapeId === id) }));
    result.materiais = mats.map(m => ({ materialId: m.id, nome: m.name, compartilhado: outside.some(x => x.materialIds.includes(m.id)), arquivos: m.uses.map(u => i3d.files.find(f => f.id === u.fileId)?.filename || '?') }));
    /* o nó raiz é mantido numa substituição; referências aos descendentes precisariam ser remapeadas */
    const children = new Set(sub.slice(1)), indices = new Set(sub.slice(1).map(x => byXml.get(x.xmlId)));
    const mapped = new Set([...maps].filter(([, v]) => children.has(FS.i3d.resolveNode(i3d, v))).map(([k]) => k));
    result.referenciasDoXml = doc.nodes.filter(n => !/^i3dMapping$/i.test(n.name)).flatMap(n => n.attrs.filter(a => mapped.has(a.value) || indices.has(a.value)).map(a => `${FS.xml.path(n)}#${a.name}=${a.value}`));
    if (!shapeIds.length) blockers.push('Nenhuma malha sob este nó: a geometria visível está em outro ramo e precisa ser indicada manualmente.');
    if (i3d.externalShapes || i3d.needsExternal) blockers.push('A geometria está em .i3d.shapes binário, que o navegador não lê nem regrava.');
    if (result.referenciasDoXml.length) blockers.push(`${result.referenciasDoXml.length} referência(s) do XML apontam para nós deste ramo e precisariam ser remapeadas.`);
    blockers.push('A substituição de geometria incorporada ainda não está implementada.');
    return result;
  }
  FS.vehicle = { identify, inventory, mainI3d };
})(globalThis.FS = globalThis.FS || {});
