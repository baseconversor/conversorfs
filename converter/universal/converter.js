/* converter.js — SHAPES 10 → 7. Entrada e saída em memória; sem dependência de ambiente.
 * Regra: se alguma entidade não puder ser convertida corretamente, o arquivo inteiro é bloqueado. */
(function (G) {
'use strict';
const S = G.Shapes10to7 || (G.Shapes10to7 = {});

const NO_BIND_POSE = 0x80000000;
// bits altos vistos em arquivos v7 reais (amostras FS22)
const SEEN_IN_V7 = [0x01000000, 0x02000000];
const text = b => new TextDecoder().decode(b);
const f32 = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const u8 = f => new Uint8Array(f.buffer);

/* Vértices do espaço local de cada peça (FS25) → espaço da malha raiz (FS22). */
function toRootSpace(shape, scene, warn) {
  if (!(shape.options & S.OPT.SINGLE_WEIGHT))
    throw new Error('bit noBindPose em malha com skin de 4 pesos por vértice (não é MergeGroup): nenhuma amostra explica esse caso, então não há conversão segura');
  if (!scene) throw new Error('é uma malha mesclada com vértices em espaço local (FS25): envie também o .i3d para reposicionar as peças');
  const users = (scene.shapes.get(shape.id) || []).filter(n => n.attrs.skinBindNodeIds);
  if (!users.length) throw new Error('o .i3d não tem um <Shape shapeId="' + shape.id + '"> com skinBindNodeIds');
  const matricesFor = node => {
    const inv = S.invert(node.world);
    return node.attrs.skinBindNodeIds.trim().split(/\s+/).map(id => {
      const bone = scene.nodes.get(id);
      if (!bone) throw new Error('nodeId ' + id + ' de skinBindNodeIds não existe no .i3d');
      return S.mul(inv, bone.world);
    });
  };
  const mats = matricesFor(users[0]);
  for (const other of users.slice(1)) {
    const m = matricesFor(other);
    if (m.length !== mats.length || m.some((x, i) => x.some((v, j) => Math.abs(v - mats[i][j]) > 1e-4)))
      throw new Error('a mesma geometria é usada por nós com peças em posições diferentes; não há um único resultado correto');
  }
  // cofatores = det × inversa transposta (vale também para peças com escala zero)
  const extra = mats.map(m => {
    const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g), s = det < 0 ? -1 : 1;
    return { flip: det < 0, n: [(e * i - f * h) * s, (f * g - d * i) * s, (d * h - e * g) * s, (c * h - b * i) * s,
      (a * i - c * g) * s, (b * g - a * h) * s, (b * f - c * e) * s, (c * d - a * f) * s, (a * e - b * d) * s] };
  });
  const nv = shape.vertexCount, bone = shape.blendIndices;
  const P = f32(shape.positions), N = shape.normals && f32(shape.normals), T = shape.tangents && f32(shape.tangents);
  const unit = (arr, o, m, x, y, z) => {
    const a = m[0] * x + m[1] * y + m[2] * z, b = m[3] * x + m[4] * y + m[5] * z, c = m[6] * x + m[7] * y + m[8] * z;
    const l = Math.hypot(a, b, c);
    if (l > 1e-12) { arr[o] = a / l; arr[o + 1] = b / l; arr[o + 2] = c / l; }
  };
  for (let v = 0; v < nv; v++) {
    const k = bone[v], m = mats[k];
    if (!m) throw new Error('índice de peça ' + k + ' fora de skinBindNodeIds');
    const o = 3 * v, x = P[o], y = P[o + 1], z = P[o + 2];
    for (let r = 0; r < 3; r++) P[o + r] = m[4 * r] * x + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3];
    if (N) unit(N, o, extra[k].n, N[o], N[o + 1], N[o + 2]);
    if (T) {
      const q = 4 * v;
      unit(T, q, [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]], T[q], T[q + 1], T[q + 2]);
      if (extra[k].flip) T[q + 3] = -T[q + 3];
    }
  }
  // peça espelhada: inverte a ordem dos vértices do triângulo para a face não virar do avesso
  if (extra.some(e => e.flip)) {
    const I = shape.indexSize === 4 ? new Uint32Array(shape.indices.slice().buffer) : new Uint16Array(shape.indices.slice().buffer);
    for (let t = 0; t < I.length; t += 3) if (extra[bone[I[t]]].flip) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; }
    shape.indices = u8(I);
  }
  shape.positions = u8(P);
  if (N) shape.normals = u8(N);
  if (T) shape.tangents = u8(T);
  // A esfera gravada em malhas locais está no espaço da raiz: o centro dela serve para conferir o .i3d usado.
  const old = f32(shape.bounds), box = sphereOf(P);
  const off = Math.hypot(box[0] - old[0], box[1] - old[1], box[2] - old[2]);
  const agrees = off <= 0.005 * old[3] + 0.002;
  let inside = true;
  for (let i = 0; i < P.length && inside; i += 3) inside = Math.hypot(P[i] - old[0], P[i + 1] - old[1], P[i + 2] - old[2]) <= old[3] * 1.001 + 1e-4;
  if (off > Math.max(1, 0.25 * old[3])) throw new Error('este .i3d não corresponde ao .shapes: as peças movidas ficariam a ' + off.toFixed(1) + ' m de onde o arquivo indica');
  if (!agrees) warn('as peças movidas não coincidem com a esfera gravada no arquivo (diferença de ' + off.toFixed(3) + ' m); confira se este .i3d é o mesmo que gerou o .shapes e verifique a posição das peças');
  if (!(agrees && inside)) shape.bounds = u8(Float32Array.from(box));
  shape.options = (shape.options & ~NO_BIND_POSE) >>> 0;
}

/* Malha SEM skin com o bit noBindPose: não há índice de peça nem matriz de osso, logo nada a reposicionar.
 * Os vértices já estão no espaço do próprio nó (igual ao v7). Confere pela esfera gravada no arquivo. */
function clearBitOnStatic(shape) {
  const P = f32(shape.positions), B = f32(shape.bounds);
  let far = 0;
  for (let i = 0; i < P.length; i += 3) far = Math.max(far, Math.hypot(P[i] - B[0], P[i + 1] - B[1], P[i + 2] - B[2]));
  if (shape.vertexCount && Math.abs(far - B[3]) > B[3] * 0.002 + 2e-4)
    throw new Error('bit noBindPose em malha sem skin, mas a esfera gravada não abraça os vértices como estão (raio gravado ' + B[3].toFixed(4) + ', vértices ' + far.toFixed(4) + '): espaço dos vértices incerto');
  shape.options = (shape.options & ~NO_BIND_POSE) >>> 0;
}

/* Centro da caixa envolvente e raio até o vértice mais distante. */
function sphereOf(P) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
  const c = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2);
  let r = 0;
  for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]));
  return [c[0], c[1], c[2], r * 1.000001];
}

function convertShapes(bytes, options) {
  const opts = options || {};
  const report = { sourceVersion: null, shapes: 0, splines: 0, vertices: 0, triangles: 0, moved: [], issues: [] };
  const issue = (level, entity, message) => report.issues.push({ level, entity, message });
  const sidecar = { materialSlotNames: {} };
  const fail = () => ({ ok: false, data: null, report, sidecar });
  let container, scene = null;
  try { container = S.readContainer(bytes); } catch (e) { issue('bloqueio', '', e.message); return fail(); }
  report.sourceVersion = container.version;
  if (container.version !== 10) {
    issue('bloqueio', '', 'este módulo converte somente SHAPES 10; o arquivo é versão ' + container.version);
    return fail();
  }
  if (opts.i3d) scene = S.parseScene(opts.i3d);

  const out = [];
  for (let index = 0; index < container.entities.length; index++) {
    const e = container.entities[index];
    let label = 'entidade ' + index;
    try {
      if (e.type === 1) {
        const s = S.parseShape(e.data, 10);
        label = text(s.name) + ' (shapeId ' + s.id + ')';
        if (s.vtxCompression.some(x => x)) throw new Error('usa compressão de vértices, que não existe na v7 e cujo formato é desconhecido');
        const names = s.slotNames.map(text);
        if (names.some(n => n)) sidecar.materialSlotNames[s.id] = { shape: text(s.name), subsets: names };
        if ((s.options & NO_BIND_POSE) && !(s.options & S.OPT.SKIN)) {
          clearBitOnStatic(s);
          report.bitCleared = (report.bitCleared || 0) + 1;
        } else if (s.options & NO_BIND_POSE) {
          toRootSpace(s, scene, m => issue('atenção', label, m));
          report.moved.push(label);
          if (s.attachments.length) issue('atenção', label, 'tem dados de colisão junto de peças reposicionadas; confira a colisão');
        }
        const high = (s.options & ~S.OPT.KNOWN) >>> 0;
        const unknown = SEEN_IN_V7.reduce((h, b) => (h & ~b) >>> 0, high);
        if (unknown) issue('atenção', label, 'sinalizador 0x' + unknown.toString(16).padStart(8, '0') + ' mantido; não aparece nas amostras v7 e o efeito no FS22 é desconhecido');
        if (s.options & S.OPT.GENERIC) issue('atenção', label, 'tem canal de dados genérico, não visto em nenhuma amostra; copiado sem alteração');
        report.shapes++; report.vertices += s.vertexCount; report.triangles += s.indices.length / s.indexSize / 3;
        out.push({ type: 1, data: S.buildShape(s, 7) });
      } else if (e.type === 2 || e.type === 6) {
        const sp = S.parseSpline(e.data, 10);
        label = text(sp.name) + ' (shapeId ' + sp.id + ')';
        if (sp.attributes) throw new Error('spline com atributos por ponto, que a v7 não comporta');
        issue('atenção', label, 'spline convertida sem amostra real para conferência; verifique no editor');
        report.splines++;
        out.push({ type: e.type, data: S.buildSpline(sp, 7) });
      } else throw new Error('tipo de entidade ' + e.type + ' não reconhecido');
    } catch (err) {
      issue('bloqueio', label, err.message);
    }
  }
  const slots = Object.keys(sidecar.materialSlotNames).length;
  if (slots) issue('perda', '', 'nomes de slot de material de ' + slots + ' malha(s) não existem na v7; salvos no arquivo .slots.json');
  if (report.issues.some(i => i.level === 'bloqueio')) return fail();

  const data = S.writeContainer({ version: 7, seed: container.seed, entities: out });
  // autoconferência: o resultado precisa ser lido de volta como v7 sem sobras
  const back = S.readContainer(data);
  for (const e of back.entities) e.type === 1 ? S.parseShape(e.data, 7) : S.parseSpline(e.data, 7);
  return { ok: true, data, report, sidecar };
}

function formatReport(name, r) {
  const rep = r.report;
  const lines = [`# ${name}: ${r.ok ? 'CONVERTIDO (v10 → v7)' : 'BLOQUEADO'}`,
    `malhas: ${rep.shapes} | splines: ${rep.splines} | vértices: ${rep.vertices} | triângulos: ${rep.triangles} | malhas reposicionadas: ${rep.moved.length}`];
  for (const i of rep.issues) lines.push(`- [${i.level}] ${i.entity ? i.entity + ': ' : ''}${i.message}`);
  return lines.join('\n');
}
Object.assign(S, { convertShapes, formatReport });
})(typeof self !== 'undefined' ? self : globalThis);
