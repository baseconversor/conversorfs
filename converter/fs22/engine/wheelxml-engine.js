/* WHEEL XML ENGINE: arquivos <wheel> com <default> e <configurations><configuration id>.
   Base: documentação GDN do FS19 (loadWheelDataFromExternalXML). Estrutura diferente é recusada. */
(function (FS) {
  const PARTS = ['tire', 'outerRim', 'innerRim', 'additional'];
  const child = (n, name) => n ? n.children.filter(c => c.name === name) : [];
  function parse(src) {
    const doc = FS.xml.parse(src);
    if (doc.root.name !== 'wheel') throw new Error(`não é um XML de roda (raiz <${doc.root.name}>)`);
    const def = child(doc.root, 'default');
    if (def.length !== 1) throw new Error('XML de roda precisa ter exatamente um bloco <default>');
    const configs = child(doc.root, 'configurations').flatMap(c => child(c, 'configuration'));
    const ids = configs.map(c => FS.xml.attr(c, 'id'));
    if (ids.some(i => !i) || new Set(ids).size !== ids.length) throw new Error('<configuration> sem id ou com id repetido');
    return { doc, def: def[0], configs, ids: ['default', ...ids.filter(i => i !== 'default')] };
  }
  /* default + sobreposições da configuração, atributo por atributo */
  function merged(w, configId = 'default') {
    const blocks = [w.def];
    if (configId !== 'default') {
      const c = w.configs.find(c => FS.xml.attr(c, 'id') === configId);
      if (!c) throw new Error(`configuração "${configId}" não existe no XML de roda`);
      if (c.children.some(x => x.name === 'configuration')) throw new Error('configurações aninhadas não são suportadas');
      blocks.push(c);
    }
    const out = { physics: {}, parts: {} };
    for (const b of blocks) for (const name of ['physics', ...PARTS]) {
      const found = child(b, name);
      if (found.length > 1) throw new Error(`mais de um <${name}> no mesmo bloco: estrutura não suportada`);
      if (!found.length) continue;
      const target = name === 'physics' ? out.physics : (out.parts[name] ||= {});
      for (const a of found[0].attrs) target[a.name] = a.value;
    }
    return out;
  }
  const refs = w => w.doc.nodes.flatMap(n => n.attrs.filter(a => FS.pkg.REF.test(a.value.trim())).map(a => ({ id: n.id, attr: a.name, value: a.value })));
  /* nó usado por uma peça no lado indicado */
  const nodeFor = (part, isLeft) => part.node ?? part[isLeft ? 'nodeLeft' : 'nodeRight'] ?? null;
  FS.wheelxml = { PARTS, parse, merged, refs, nodeFor };
})(globalThis.FS = globalThis.FS || {});
