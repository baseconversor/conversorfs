/* Testes com arquivos reais. Uso: node test/run.js <pasta com mods FS25 (v10) e FS22 (v7)> [pasta de saída] */
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const S = require('../index.js');
const [root, outDir] = process.argv.slice(2);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === '.git' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const same = (a, b) => (!a && !b) || (!!a && !!b && Buffer.from(a).equals(Buffer.from(b)));
const floats = b => new Float32Array(b.slice().buffer);

const seen = new Set(), sum = { v7: 0, v7entities: 0, v10: 0, converted: 0, blocked: 0, identical: 0, moved: 0, warnings: 0 };
let index = 0;
for (const file of walk(root).filter(f => f.endsWith('.shapes'))) {
  const raw = new Uint8Array(fs.readFileSync(file)), hash = crypto.createHash('md5').update(raw).digest('hex');
  if (seen.has(hash)) continue;
  seen.add(hash);
  const c = S.readContainer(raw);
  assert(same(S.writeContainer(c), raw), 'regravação do contêiner: ' + file);
  if (c.version === 7) { // fidelidade do nosso gravador v7 contra arquivos FS22 reais
    for (const e of c.entities) { assert(same(S.buildShape(S.parseShape(e.data, 7), 7), e.data), 'v7 byte a byte: ' + file); sum.v7entities++; }
    sum.v7++;
    assert(!S.convertShapes(raw).ok, 'v7 não pode ser "convertido"');
    continue;
  }
  if (c.version !== 10) continue;
  sum.v10++;
  const i3dPath = file.replace(/\.shapes$/, ''), i3d = fs.existsSync(i3dPath) ? fs.readFileSync(i3dPath, 'utf8') : undefined;
  const r = S.convertShapes(raw, { i3d });
  sum.warnings += r.report.issues.filter(i => i.level === 'atenção').length;
  if (!r.ok) { sum.blocked++; console.log('bloqueado:', path.relative(root, file), r.report.issues.filter(i => i.level === 'bloqueio')[0].message); continue; }
  sum.converted++;
  const out = S.readContainer(r.data);
  assert.strictEqual(out.version, 7);
  assert.strictEqual(out.entities.length, c.entities.length);
  c.entities.forEach((e, i) => {
    const a = S.parseShape(e.data, 10), b = S.parseShape(out.entities[i].data, 7);
    assert.strictEqual(b.id, a.id); assert(same(a.name, b.name)); assert.strictEqual(b.vertexCount, a.vertexCount);
    assert.deepStrictEqual(b.subsets.map(s => [s.range, [...s.density]]), a.subsets.map(s => [s.range, [...s.density]]));
    const moved = !!(a.options & 0x80000000);
    assert.strictEqual(b.options, (a.options & 0x7fffffff) >>> 0);
    for (const k of ['colors', 'blendWeights', 'blendIndices', 'generic']) assert(same(a[k], b[k]), k);
    a.uvs.forEach((u, n) => assert(same(u, b.uvs[n]), 'UV'));
    assert.deepStrictEqual(b.attachments, a.attachments);
    if (!moved) {
      for (const k of ['bounds', 'indices', 'positions', 'normals', 'tangents']) assert(same(a[k], b[k]), k);
      sum.identical++;
      return;
    }
    // malha reposicionada: desfazer as matrizes precisa devolver os vértices originais
    sum.moved++;
    const scene = S.parseScene(i3d), node = scene.shapes.get(a.id).find(n => n.attrs.skinBindNodeIds);
    const inv = S.invert(node.world), mats = node.attrs.skinBindNodeIds.trim().split(/\s+/).map(id => S.mul(inv, scene.nodes.get(id).world));
    const back = mats.map(m => { try { return S.invert(m); } catch (err) { return null; } });
    const A = floats(a.positions), B = floats(b.positions);
    for (let v = 0; v < a.vertexCount; v++) {
      const m = back[a.blendIndices[v]];
      if (!m) continue;
      for (let k = 0; k < 3; k++) assert(Math.abs(m[4 * k] * B[3 * v] + m[4 * k + 1] * B[3 * v + 1] + m[4 * k + 2] * B[3 * v + 2] + m[4 * k + 3] - A[3 * v + k]) < 2e-3, 'ida e volta da posição');
    }
    for (const x of floats(b.positions)) assert(Number.isFinite(x));
  });
  if (outDir) {
    const dir = path.join(outDir, String(index++));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'v10.shapes'), raw);
    fs.writeFileSync(path.join(dir, 'v7.shapes'), r.data);
  }
}
// entradas ruins
const sample = walk(root).find(f => f.endsWith('.shapes') && fs.readFileSync(f)[0] === 10);
const good = new Uint8Array(fs.readFileSync(sample));
for (const [label, bytes] of [['truncado', good.subarray(0, good.length - 7)], ['lixo', new Uint8Array(64)], ['semente errada', Uint8Array.from(good, (v, i) => i === 2 ? v ^ 1 : v)], ['vazio', new Uint8Array(0)]]) {
  const r = S.convertShapes(bytes);
  assert(!r.ok && r.data === null && r.report.issues.some(i => i.level === 'bloqueio'), label);
}
const merged = walk(root).find(f => /boxTruck\.i3d\.shapes$/.test(f));
if (merged) assert(!S.convertShapes(new Uint8Array(fs.readFileSync(merged))).ok, 'malha mesclada sem .i3d deve bloquear');
// noBindPose em malha estática (caso Volvo FH16): só limpa o bit; resto idêntico ao mesmo arquivo sem o bit
{
  const c = S.readContainer(new Uint8Array(fs.readFileSync(sample)));
  const k = c.entities.findIndex(e => e.type === 1 && (S.parseShape(e.data, 10).options & 0xC0000000) === 0 && !(S.parseShape(e.data, 10).options & S.OPT.SKIN));
  assert(k >= 0, 'amostra estática');
  const mk = fn => { const e2 = c.entities.slice(); const sh = S.parseShape(e2[k].data, 10); fn(sh); e2[k] = { type: 1, data: S.buildShape(sh, 10) }; return S.writeContainer({ version: 10, seed: c.seed, entities: e2 }); };
  const base = S.convertShapes(mk(() => {}));
  const withBit = S.convertShapes(mk(sh => { sh.options = (sh.options | 0x80000000) >>> 0; }));
  assert(base.ok && withBit.ok && withBit.report.moved.length === 0 && same(base.data, withBit.data), 'estática com noBindPose');
  const badSphere = S.convertShapes(mk(sh => { sh.options = (sh.options | 0x80000000) >>> 0; new Float32Array(sh.bounds.buffer, sh.bounds.byteOffset, 4)[3] *= 40; }));
  assert(!badSphere.ok && badSphere.report.issues.some(i => i.level === 'bloqueio'), 'estática com esfera incoerente deve bloquear');
  const skin4 = S.convertShapes(mk(sh => { sh.options = (sh.options | 0x80000000 | S.OPT.SKIN) >>> 0; }));
  assert(!skin4.ok, 'skin de 4 pesos com noBindPose deve bloquear');
}
// splines: não há amostra real; testa só a simetria do nosso leitor/gravador
{
  const sp = { name: new TextEncoder().encode('trilho'), id: 7, flags: 1, points: new Uint8Array(new Float32Array([0, 0, 0, 1, 2, 3, 4, 5, 6]).buffer), attributes: 0 };
  const v10 = S.writeContainer({ version: 10, seed: 3, entities: [{ type: 2, data: S.buildSpline(sp, 10) }] });
  const r = S.convertShapes(v10);
  assert(r.ok && r.report.splines === 1);
  const back = S.parseSpline(S.readContainer(r.data).entities[0].data, 7);
  assert(same(back.points, sp.points) && back.id === 7 && back.flags === 1);
  sp.attributes = 1;
  assert(!S.convertShapes(S.writeContainer({ version: 10, seed: 3, entities: [{ type: 2, data: S.buildSpline(sp, 10) }] })).ok);
}
console.log(JSON.stringify(sum));
console.log('OK');
