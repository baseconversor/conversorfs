#!/usr/bin/env node
/* Uso: node cli.js <entrada.dds|.png|.zip|pasta> [-o saida] [--format png|ast] [--block auto|4x4|5x5|6x6|8x8]
 *      [--max 2048] [--pot] [--mipmaps] [--quality fast|normal|high] [--refs auto|png|ast|keep] [--normal-z auto|always|never] */
const fs = require('fs'), path = require('path');
for (const m of ['dds', 'bptc', 'astc', 'image', 'pipeline', 'mod']) require('./src/' + m + '.js');
const FS = globalThis.FSConv;
const args = process.argv.slice(2), opts = {};
let input, output;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-o') output = args[++i];
  else if (a === '--format') opts.format = args[++i];
  else if (a === '--block') opts.block = args[++i];
  else if (a === '--max') opts.maxSize = +args[++i];
  else if (a === '--quality') opts.quality = args[++i];
  else if (a === '--refs') opts.references = args[++i];
  else if (a === '--normal-z') opts.normalZ = args[++i];
  else if (a === '--pot') opts.powerOfTwo = true;
  else if (a === '--mipmaps') opts.mipmaps = true;
  else input = a;
}
if (!input) { console.error('Uso: node cli.js <arquivo|pasta|mod.zip> [-o saida] [--format png|ast] ...'); process.exit(1); }
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []);
(async () => {
  const isDir = fs.statSync(input).isDirectory(), isZip = /\.zip$/i.test(input);
  if (!isDir && !isZip) {
    const r = await FS.convertTexture(new Uint8Array(fs.readFileSync(input)), path.basename(input), opts);
    const dir = output || path.dirname(input);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of r.outputs) fs.writeFileSync(path.join(dir, f.name), f.data);
    console.log(r.source, '→', r.outputs.map(f => f.name).join(', '));
    return;
  }
  const files = isZip ? await FS.readZip(new Uint8Array(fs.readFileSync(input)))
    : walk(input).map(p => ({ name: path.relative(input, p).split(path.sep).join('/'), data: new Uint8Array(fs.readFileSync(p)) }));
  const { files: out, report } = await FS.convertMod(files, Object.assign(opts, { onProgress: (d, t, n) => console.log(`[${d}/${t}] ${n}`) }));
  const dest = output || input.replace(/(\.zip)?[\/\\]?$/i, '') + '_FS20' + (isZip ? '.zip' : '');
  if (/\.zip$/i.test(dest)) fs.writeFileSync(dest, await FS.writeZip(out));
  else for (const f of out) { const p = path.join(dest, f.name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, f.data); }
  console.log(`${report.textures.length} textura(s), ${report.references} referência(s) atualizada(s), ${report.errors.length} erro(s) → ${dest}`);
  for (const w of report.warnings) console.log('aviso:', w);
  for (const e of report.errors) console.log('ERRO:', e.name, '-', e.message);
  if (report.errors.length) process.exitCode = 2;
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
