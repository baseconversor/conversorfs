/* EXPORT ENGINE: valida e gera um novo ZIP. Bloqueia qualquer erro criado pela edição. */
(function (FS) {
  const problems = s => {
    const m = new Map();
    const add = (k, text) => m.set(k, text);
    s.errors.forEach(e => add('e|' + e.path + '|' + e.message.replace(/ \(linha \d+\)/, ''), `${e.path}: ${e.message}`));
    s.refs.filter(r => r.status === 'faltando' || r.status === 'caixa').forEach(r => add(`r|${r.from}|${r.ref}`, `${r.from}: ${r.status === 'caixa' ? 'maiúsculas/minúsculas diferentes em' : 'não encontrado'} ${r.ref}`));
    for (const [p, i] of s.i3ds) i.problems.forEach(x => add(`i|${p}|${x}`, `${p}: ${x}`));
    return m;
  };
  async function validate(ws) {
    const base = await FS.zip.open(ws.original, ws.name);
    const before = problems(await FS.scanner.scan(base)), after = problems(await FS.scanner.scan(ws));
    const introduced = [], preexisting = [];
    for (const [k, v] of after) (before.has(k) ? preexisting : introduced).push(v);
    return { introduced, preexisting };
  }
  const outputName = name => name.replace(/\.zip$/i, '').replace(/_FSMM(_\d+)?$/, '') + '_FSMM.zip';
  async function exportZip(ws) {
    if (!ws.changes.size) throw new Error('Nenhuma alteração para exportar.');
    const v = await validate(ws);
    if (v.introduced.length) throw new Error('Exportação bloqueada:\n' + v.introduced.join('\n'));
    const bytes = await ws.build();
    await FS.zip.open(bytes, 'verificacao'); /* relê com CRC antes de entregar */
    return { bytes, name: outputName(ws.name), ...v };
  }
  FS.exporter = { validate, exportZip, outputName };
})(globalThis.FS = globalThis.FS || {});
