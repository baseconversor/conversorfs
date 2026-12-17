#!/usr/bin/env node
/* node cli.js <arquivo.i3d.shapes | pasta do mod> [-o saida] [--i3d cena.i3d]
 * Nunca sobrescreve a entrada: grava em <entrada>_v7. */
const fs = require('fs'), path = require('path'), S = require('./index.js');
const args = process.argv.slice(2);
let input, output, i3dArg;
for (let i = 0; i < args.length; i++) args[i] === '-o' ? output = args[++i] : args[i] === '--i3d' ? i3dArg = args[++i] : input = args[i];
if (!input) { console.error('Uso: node cli.js <arquivo.i3d.shapes | pasta> [-o saida] [--i3d cena.i3d]'); process.exit(1); }
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []);

const isDir = fs.statSync(input).isDirectory();
const out = path.resolve(output || input.replace(/[\/\\]+$/, '').replace(/(\.i3d\.shapes)?$/i, m => '_v7' + m));
if (out === path.resolve(input)) { console.error('A saída não pode ser a própria entrada.'); process.exit(1); }
const all = isDir ? walk(input) : [input];
const read = f => ({ name: isDir ? path.relative(input, f).split(path.sep).join('/') : path.basename(f), data: new Uint8Array(fs.readFileSync(f)) });
let files = all.filter(f => /\.(shapes|i3d)$/i.test(f)).map(read);
if (!isDir) {
  const i3d = i3dArg || (fs.existsSync(input.replace(/\.shapes$/i, '')) && input.replace(/\.shapes$/i, ''));
  if (i3d) files.push({ name: path.basename(input).replace(/\.shapes$/i, ''), data: new Uint8Array(fs.readFileSync(i3d)) });
}
const { files: converted, results } = S.convertMod(files);
const reports = results.map(r => S.formatReport(r.name, r));
const done = results.filter(r => r.ok).length, blocked = results.length - done;
for (const r of results) {
  if (!r.ok) continue;
  for (const f of converted.filter(f => f.name === r.name || f.name === r.name + '.slots.json')) {
    const dest = isDir ? path.join(out, f.name) : out + f.name.slice(r.name.length);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, f.data);
  }
}
const summary = `${done} convertido(s), ${blocked} bloqueado(s)`;
if (reports.length) {
  const reportPath = isDir ? path.join(out, 'relatorio-shapes.md') : out + '.relatorio.md';
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, summary + '\n\n' + reports.join('\n\n') + '\n');
}
console.log(reports.join('\n\n'));
console.log('\n' + summary + (done ? ' → ' + out : ''));
if (blocked) process.exitCode = 2;
