// Decodifica blocos comprimidos (BC6H / ASTC) na GPU via WebGPU: referência independente dos nossos decodificadores/codificadores.
const { chromium } = require('playwright');
const http = require('http');
async function openGPU() {
  const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<p>'); });
  await new Promise(r => server.listen(0, r));
  const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-unsafe-swiftshader'], channel: 'chromium' });
  const page = await browser.newPage();
  await page.goto('http://localhost:' + server.address().port);
  return {
    async decode(format, width, height, bw, bh, bytes) {
      const b64 = await page.evaluate(async ([format, width, height, bw, bh, b64]) => {
        const data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        const feature = format.startsWith('astc') ? 'texture-compression-astc' : 'texture-compression-bc';
        const dev = await (await navigator.gpu.requestAdapter()).requestDevice({ requiredFeatures: [feature] });
        dev.pushErrorScope('validation');
        const nx = Math.ceil(width / bw), ny = Math.ceil(height / bh), size = [nx * bw, ny * bh];
        const tex = dev.createTexture({ size, format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
        dev.queue.writeTexture({ texture: tex }, data, { bytesPerRow: nx * 16, rowsPerImage: ny }, size);
        const target = dev.createTexture({ size, format: 'rgba32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
        const module = dev.createShaderModule({ code: `@group(0) @binding(0) var t: texture_2d<f32>;
          @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
            return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0); }
          @fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return textureLoad(t, vec2u(p.xy), 0); }` });
        const pipe = dev.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: 'rgba32float' }] } });
        const bpr = Math.ceil(size[0] * 16 / 256) * 256;
        const read = dev.createBuffer({ size: bpr * size[1], usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        const e = dev.createCommandEncoder();
        const pass = e.beginRenderPass({ colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipe);
        pass.setBindGroup(0, dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: tex.createView() }] }));
        pass.draw(3); pass.end();
        e.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: bpr }, size);
        dev.queue.submit([e.finish()]);
        const err = await dev.popErrorScope(); if (err) throw new Error(err.message);
        await read.mapAsync(GPUMapMode.READ);
        const raw = new Uint8Array(read.getMappedRange()), u = new Uint8Array(size[0] * size[1] * 16);
        for (let y = 0; y < size[1]; y++) u.set(raw.subarray(y * bpr, y * bpr + size[0] * 16), y * size[0] * 16);
        let s = '';
        for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
        return btoa(s);
      }, [format, width, height, bw, bh, Buffer.from(bytes).toString('base64')]);
      const buf = Buffer.from(b64, 'base64');
      return { width: Math.ceil(width / bw) * bw, data: new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)) };
    },
    async close() { await browser.close(); server.close(); }
  };
}
module.exports = { openGPU };