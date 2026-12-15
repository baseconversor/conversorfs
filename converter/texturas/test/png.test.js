// Leitor de PNG contra o Pillow + faces de cubemap DX10 + desempenho.
const { execSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
for (const m of ['dds', 'bptc', 'astc', 'image', 'pipeline']) require('../src/' + m + '.js');
const FS = globalThis.FSConv;
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'png-'));
  execSync(`python3 -c "
from PIL import Image; import numpy as np
a=np.random.default_rng(3).integers(0,256,(37,53,4),dtype=np.uint8); im=Image.fromarray(a,'RGBA')
v={'rgba':im,'rgb':im.convert('RGB'),'l':im.convert('L'),'la':im.convert('LA'),'p':im.convert('RGB').quantize(200),'p4':im.convert('RGB').quantize(13),'one':im.convert('1')}
for k,x in v.items(): x.save('${d}/'+k+'.png'); x.convert('RGBA').save('${d}/'+k+'.raw','TGA') if False else open('${d}/'+k+'.raw','wb').write(x.convert('RGBA').tobytes())
"`);
  for (const k of ['rgba', 'rgb', 'l', 'la', 'p', 'p4', 'one']) {
    const img = await FS.decodePNG(new Uint8Array(fs.readFileSync(`${d}/${k}.png`)));
    assert(Buffer.from(img.data).equals(fs.readFileSync(`${d}/${k}.raw`)), 'PNG ' + k);
    const again = await FS.decodePNG(await FS.encodePNG(img));
    assert(Buffer.from(again.data).equals(Buffer.from(img.data)), 'ida e volta ' + k);
  }
  console.log('PNG: 7 variantes idênticas ao Pillow');
  // cubemap DX10 8x8 BC7 com 4 mips
  const cube = new Uint8Array(148 + 6 * (4 + 1 + 1 + 1) * 16), v = new DataView(cube.buffer);
  [[0, 0x20534444], [4, 124], [12, 8], [16, 8], [28, 4], [76, 32], [80, 4], [84, 0x30315844], [128, 98], [132, 3], [136, 4], [140, 1]].forEach(([o, x]) => v.setUint32(o, x, true));
  const r = await FS.convertTexture(cube, 'sky.dds', {});
  assert.strictEqual(r.outputs.length, 6); console.log('cubemap:', r.outputs.map(o => o.name).join(' '));
  assert.throws(() => FS.parseDDS(cube.subarray(0, 160)), /truncado/);
  const S = 2048, data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) data.set([x >> 3, y >> 3, 128 + 90 * Math.sin((x + y) / 13) + ((x * 7 + y * 13) % 11), 255], (y * S + x) * 4);
  for (const [block, quality] of [['4x4', 'fast'], ['4x4', 'normal'], ['6x6', 'normal']]) {
    let t = Date.now(); FS.encodeASTC({ width: S, height: S, data }, { block, quality }); console.log('2048² ASTC', block, quality, ((Date.now() - t) / 1000).toFixed(1), 's');
  }
  let t = Date.now(); await FS.encodePNG({ width: S, height: S, data }); console.log('2048² PNG', ((Date.now() - t) / 1000).toFixed(1), 's');
})();