// Codifica imagens variadas e decodifica NA GPU: valida o bitstream e mede a qualidade (PSNR).
const crypto = require('crypto');
require('../src/astc.js');
const { openGPU } = require('./gpu.js');
const FS = globalThis.FSConv, S = 240;
function image(kind) {
  const d = new Uint8Array(S * S * 4), noise = crypto.createHash('shake256', { outputLength: S * S * 4 }).update(kind).digest();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, a = Math.sin(x / 11) * 0.5 + 0.5, b = Math.sin(y / 7) * 0.5 + 0.5, n = noise[i] % 9 - 4;
    let c;
    if (kind === 'albedo') c = [60 + 150 * a + n, 40 + 120 * a + n, 20 + 60 * a + n, 255];
    else if (kind === 'vmask') c = [255 * a, 255 * b, 128 + 100 * Math.sin((x + y) / 9), 255];
    else if (kind === 'alpha') c = [200 * a, 90, 200 * b, 255 * ((x >> 3 ^ y >> 3) & 1 ? b : a)];
    else if (kind === 'flat') c = [x >> 5 << 5, y >> 5 << 5, 77, 200];
    else c = [noise[i], noise[i + 1], noise[i + 2], noise[i + 3]];
    for (let k = 0; k < 4; k++) d[i + k] = Math.max(0, Math.min(255, Math.round(c[k])));
  }
  return { width: S, height: S, data: d };
}
(async () => {
  const gpu = await openGPU();
  let failed = false;
  for (const block of FS.ASTC_BLOCKS) {
    const row = [];
    for (const kind of ['albedo', 'vmask', 'alpha', 'flat', 'noise']) {
      const img = image(kind), t = Date.now(), enc = FS.encodeASTC(img, { block }), ms = Date.now() - t;
      const ref = await gpu.decode('astc-' + block + '-unorm', S, S, enc.bw, enc.bh, enc.blocks);
      let se = 0, magenta = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const o = (y * ref.width + x) * 4, i = (y * S + x) * 4;
        if (ref.data[o] === 1 && ref.data[o + 1] === 0 && ref.data[o + 2] === 1 && !(img.data[i] > 250 && img.data[i + 1] < 5)) magenta++;
        for (let c = 0; c < 4; c++) se += (ref.data[o + c] * 255 - img.data[i + c]) ** 2;
      }
      const psnr = se ? 10 * Math.log10(65025 / (se / (S * S * 4))) : 99;
      if (magenta) failed = true;
      row.push(`${kind} ${psnr.toFixed(1)}dB${magenta ? ' INVALIDOS=' + magenta : ''} ${ms}ms`);
    }
    console.log(block, '|', row.join(' | '));
  }
  await gpu.close();
  process.exit(failed ? 1 : 0);
})();