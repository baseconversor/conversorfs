/* I3D ENGINE: leitura de I3D em XML (arquivos, materiais, texturas, geometrias, nós e transformações). */
(function (FS) {
  function parse(src) {
    if (!src.replace(/^﻿/, '').trimStart().startsWith('<')) throw new Error('I3D binário ou cifrado: formato não suportado');
    const doc = FS.xml.parse(src), A = FS.xml.attr;
    if (doc.root.name.toLowerCase() !== 'i3d') throw new Error('Raiz não é <i3D>');
    const sec = n => doc.root.children.find(c => c.name === n);
    const kids = n => n ? n.children : [];
    const files = kids(sec('Files')).map(n => ({ id: A(n, 'fileId'), filename: A(n, 'filename') || '', nodeId: n.id }));
    const fileById = new Map(files.map(f => [f.id, f]));
    const materials = kids(sec('Materials')).map(n => {
      const uses = [];
      const walk = x => { for (const a of x.attrs) if (/fileId$|shaderId$/i.test(a.name)) uses.push({ slot: x === n ? a.name : x.name, fileId: a.value }); x.children.forEach(walk); };
      walk(n);
      return { id: A(n, 'materialId'), name: A(n, 'name') || '(sem nome)', uses };
    });
    const shapesSec = sec('Shapes');
    const externalShapes = shapesSec ? A(shapesSec, 'externalShapesFile') : null;
    const shapes = kids(shapesSec).map(n => ({ id: A(n, 'shapeId'), type: n.name, name: A(n, 'name') || '' }));
    const toNode = n => ({
      type: n.name, name: A(n, 'name') || '', nodeId: A(n, 'nodeId'), shapeId: A(n, 'shapeId'),
      materialIds: (A(n, 'materialIds') || '').split(/[ ,]+/).filter(Boolean),
      translation: A(n, 'translation') || '0 0 0', rotation: A(n, 'rotation') || '0 0 0', scale: A(n, 'scale') || '1 1 1',
      xmlId: n.id, children: n.children.map(toNode)
    });
    const scene = kids(sec('Scene')).map(toNode);
    const problems = [], matIds = new Set(materials.map(m => m.id)), shapeIds = new Set(shapes.map(s => s.id));
    let count = 0, needsExternal = false;
    const walk = x => {
      count++;
      if (x.shapeId !== null) { if (!shapeIds.has(x.shapeId)) { if (externalShapes || !shapes.length) needsExternal = true; else problems.push(`Nó "${x.name}" usa shapeId ${x.shapeId} inexistente`); } }
      for (const m of x.materialIds) if (!matIds.has(m)) problems.push(`Nó "${x.name}" usa material ${m} inexistente`);
      x.children.forEach(walk);
    };
    scene.forEach(walk);
    for (const m of materials) for (const u of m.uses) if (!fileById.has(u.fileId)) problems.push(`Material "${m.name}" usa fileId ${u.fileId} inexistente`);
    return { doc, files, materials, shapes, externalShapes, needsExternal, scene, nodeCount: count, problems };
  }

  /* Índice GIANTS: "0>" = 1º componente; "0>1|2" = filho 1, depois filho 2. Sem ">" é lido como componente|filhos. */
  function resolveNode(i3d, index) {
    const s = String(index).trim();
    if (!/^\d+(>(\d+(\|\d+)*)?|(\|\d+)*)$/.test(s)) return null;
    const parts = s.split(/[>|]/).filter(x => x !== '').map(Number);
    let list = i3d.scene, node = null;
    for (const p of parts) { node = list[p]; if (!node) return null; list = node.children; }
    return node;
  }
  function indexList(i3d) {
    const out = [];
    const walk = (n, comp, path, depth) => { out.push({ index: comp + '>' + path.join('|'), name: n.name, depth }); n.children.forEach((c, i) => walk(c, comp, [...path, i], depth + 1)); };
    i3d.scene.forEach((n, i) => walk(n, i, [], 0));
    return out;
  }
  /* Dependências declaradas por um I3D: arquivos referenciados e o .shapes externo. */
  function dependencies(i3d, i3dPath) {
    const deps = i3d.files.filter(f => f.filename).map(f => ({ ref: f.filename, kind: 'arquivo' }));
    if (i3d.externalShapes) deps.push({ ref: i3d.externalShapes, kind: 'shapes' });
    else if (i3d.needsExternal) deps.push({ ref: FS.zip.basename(i3dPath) + '.shapes', kind: 'shapes' });
    return deps;
  }
  FS.i3d = { parse, resolveNode, indexList, dependencies };
})(globalThis.FS = globalThis.FS || {});
