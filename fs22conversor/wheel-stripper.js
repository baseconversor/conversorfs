/* ZIP sem rodas — extraído do conversor_FS_completo.html enviado pelo usuário.
   Remove XMLs de roda (raiz <wheel>) e dependências exclusivas.
   Arquivos compartilhados com o restante do mod são preservados.
   As referências no XML do veículo não são alteradas; este ZIP é a variante sem rodas. */
(function (global) {
  "use strict";

  const norm = p => {
    const out = [];
    for (const part of String(p || "").replace(/\\/g, "/").split("/")) {
      if (part === "..") out.pop();
      else if (part && part !== ".") out.push(part);
    }
    return out.join("/");
  };
  const dirOf = p => p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
  const resolveAll = (from, ref) => /\.xml$/i.test(from)
    ? [norm(ref), norm((dirOf(from) ? dirOf(from) + "/" : "") + ref)]
    : [norm((dirOf(from) ? dirOf(from) + "/" : "") + ref), norm(ref)];

  const refsOf = txt => {
    const refs = new Set();
    for (const m of String(txt || "").matchAll(/(?:filename|file|xmlFilename|externalSoundFile|iconFilename|externalShapesFile)="([^"$][^"]*)"/g)) refs.add(m[1]);
    for (const m of String(txt || "").matchAll(/<(?:image|filename|iconFilename)>([^<$][^<]*)</g)) refs.add(m[1].trim());
    return [...refs].filter(x => /\.\w{2,6}$/.test(x) && !/^https?:/i.test(x) && x !== "-");
  };

  async function build(zip) {
    if (!global.JSZip || !zip || !zip.files) throw new Error("ZIP convertido inválido.");
    const decoder = new TextDecoder("utf-8");
    const names = Object.keys(zip.files).filter(n => !zip.files[n].dir);
    const lower = new Map(names.map(n => [n.toLowerCase(), n]));
    const real = paths => {
      for (const p of [].concat(paths)) {
        const found = lower.get(p.toLowerCase());
        if (found) return found;
      }
      return null;
    };
    const text = {};
    for (const name of names) {
      if (/\.(xml|i3d)$/i.test(name)) text[name] = decoder.decode(await zip.files[name].async("uint8array"));
    }

    const report = [];
    const wheelXml = names.filter(name => {
      if (!/\.xml$/i.test(name)) return false;
      const source = (text[name] || "").replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, "").trimStart();
      return /<wheel[\s>]/.test(source.slice(0, 200)) && !/<vehicle[\s>]/.test(source.slice(0, 400));
    });
    const remove = new Set(wheelXml);
    if (!wheelXml.length) report.push(["warn", "Nenhum XML de roda com raiz <wheel> foi encontrado. O ZIP sem rodas ficará igual ao convertido."]);

    const candidates = new Set();
    for (const wheelFile of wheelXml) {
      for (const ref of refsOf(text[wheelFile])) {
        const found = real(resolveAll(wheelFile, ref));
        if (found) candidates.add(found);
      }
    }

    const addDependencies = set => {
      let grew = true;
      while (grew) {
        grew = false;
        for (const file of [...set]) {
          if (!/\.i3d$/i.test(file)) continue;
          const shapes = real(file + ".shapes");
          if (shapes && !set.has(shapes)) { set.add(shapes); grew = true; }
          for (const ref of refsOf(text[file] || "")) {
            const dependency = real(resolveAll(file, ref));
            if (dependency && !set.has(dependency)) { set.add(dependency); grew = true; }
          }
        }
      }
    };
    addDependencies(candidates);

    let changed = true;
    while (changed) {
      changed = false;
      const used = new Set();
      for (const file of Object.keys(text)) {
        if (remove.has(file)) continue;
        for (const ref of refsOf(text[file])) {
          const target = real(resolveAll(file, ref));
          if (target) used.add(target);
        }
      }
      for (const candidate of candidates) {
        if (remove.has(candidate)) continue;
        if (/\.shapes$/i.test(candidate)) {
          const owner = real(candidate.replace(/\.shapes$/i, ""));
          if (owner && !remove.has(owner)) continue;
        }
        if (!used.has(candidate)) { remove.add(candidate); changed = true; }
      }
      for (const file of [...remove]) {
        if (!/\.i3d$/i.test(file)) continue;
        const shapes = real(file + ".shapes");
        if (shapes && !remove.has(shapes)) { remove.add(shapes); changed = true; }
      }
    }

    const output = new global.JSZip();
    let kept = 0;
    for (const name of Object.keys(zip.files)) {
      const entry = zip.files[name];
      if (entry.dir) { output.file(name, null, { dir: true }); continue; }
      if (remove.has(name)) continue;
      output.file(name, await entry.async("uint8array"), { binary: true, date: entry.date });
      kept++;
    }

    const removed = [...remove].sort();
    if (removed.length) {
      report.push(["ok", "ZIP sem rodas: " + removed.length + " arquivo(s) removido(s) (" + wheelXml.length + " XML de roda e dependências exclusivas); " + kept + " arquivo(s) mantido(s)."]);
      removed.forEach(file => report.push(["inf", "Removido: " + file]));
      report.push(["warn", "As referências das rodas nos XMLs dos veículos foram mantidas. Este ZIP não terá rodas instaladas; use-o apenas se pretende adicionar rodas depois."]);
    } else {
      report.push(["warn", "Nenhum arquivo foi removido. Verifique se o mod contém XMLs de roda com raiz <wheel>."]);
    }
    return { zip: output, removed, report, wheelXml };
  }

  global.FS22WheelStripper = { build };
})(window);
