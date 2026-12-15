const assert = require('assert'), crypto = require('crypto');
require('../src/bptc.js');
const { openGPU } = require('./gpu.js');
const half = v => { const e = v >> 10 & 31, m = v & 1023, s = v & 0x8000 ? -1 : 1; return e === 31 ? s * 65504 : e ? s * (1024 + m) * 2 ** (e - 25) : s * m * 2 ** -24; };
(async () => {
  const gpu = await openGPU(), modes = [0, 1, 2, 6, 10, 14, 18, 22, 26, 30, 3, 7, 11, 15], N = 4096;
  for (const signed of [false, true]) {
    const data = crypto.createHash('shake256', { outputLength: N * 16 }).update('bc6' + signed).digest();
    for (let b = 0; b < N; b++) { const m = modes[b % 14], bits = m < 2 ? 2 : 5; data[b * 16] = (data[b * 16] & ~((1 << bits) - 1)) | m; }
    const ref = await gpu.decode(signed ? 'bc6h-rgb-float' : 'bc6h-rgb-ufloat', 256, 256, 4, 4, data);
    const t = new Float32Array(48), bad = {};
    for (let b = 0; b < N; b++) {
      globalThis.FSConv.bc6hBlock(data, b * 16, t, signed, half);
      for (let i = 0; i < 16; i++) {
        const x = (b % 64) * 4 + i % 4, y = (b >> 6) * 4 + (i >> 2);
        for (let c = 0; c < 3; c++) {
          const r = ref.data[(y * 256 + x) * 4 + c];
          if (Math.abs(r - t[i * 3 + c]) > Math.abs(r) * 1e-3 + 1e-6) bad[modes[b % 14]] = (bad[modes[b % 14]] || 0) + 1;
        }
      }
    }
    console.log(signed ? 'SF16' : 'UF16', 'canais divergentes por modo:', JSON.stringify(bad));
  }
  await gpu.close();
})();