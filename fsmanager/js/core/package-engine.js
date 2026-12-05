/* PACKAGE: resolução de referências dentro de um pacote de roda (inclusive $data/...). */
(function (FS) {
  const REF = /\.(i3d|xml|dds|png|jpe?g|ast|shapes|gls)$/i;
  const TEX = /\.(png|dds|ast)$/i;
  const isData = r => /^\$data\//i.test(r.trim().replace(/\\/g, '/'));
  function resolve(paths, ref, baseDirs) {
    const lower = new Map([...paths].map(p => [p.toLowerCase(), p]));
    const r = ref.trim().replace(/\\/g, '/');
    if (isData(r)) {
      const rest = r.slice(6);
      const x = FS.scanner.resolve(paths, lower, rest, ['', 'data']);
      return x.status === 'faltando' ? { status: 'game' } : { ...x, data: true };
    }
    return FS.scanner.resolve(paths, lower, r, baseDirs);
  }
  /* caminho relativo da pasta fromDir até o arquivo to */
  function relative(fromDir, to) {
    const a = fromDir ? fromDir.split('/') : [], b = to.split('/');
    while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); }
    return '../'.repeat(a.length) + b.join('/');
  }
  const decodeText = b => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
  FS.pkg = { REF, TEX, isData, resolve, relative, decodeText };
})(globalThis.FS = globalThis.FS || {});
