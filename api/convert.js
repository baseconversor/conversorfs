/* POST /api/convert   (Authorization: Bearer <access_token do Supabase>)
   corpo: {"path": "<path devolvido por /api/upload-url>", "options": {descVersion, halveTextures, addShader,
           convertShapes, keepDDS, fs19Struct, convertPlaceables}}
   resposta: {"downloadUrl", "report": [[nivel, texto], ...], "wheels", "bytes"}
   Baixa o ZIP do bucket de envio, converte com o MESMO motor do navegador, grava o resultado no bucket de
   resultados e devolve um link de download temporário (10 min). */
const ConversionEngine = require('../lib/engine/conversionEngine');
const { findGameWheelRefs } = require('../lib/wheels/wheelRefs');
const { createWheelLibrary } = require('../lib/wheels/wheelLibrary');
const { authenticate, downloadUpload, uploadResult, signedDownloadUrl, getAdmin, buckets, httpError } = require('../lib/server/supabase');

const OPTION_TYPES = { descVersion: 'number', halveTextures: 'boolean', addShader: 'boolean', convertShapes: 'boolean',
                       keepDDS: 'boolean', fs19Struct: 'boolean', convertPlaceables: 'boolean' };

/* só repassa ao motor as opções conhecidas, com o tipo certo */
function pickOptions(raw) {
  const out = {};
  for (const [k, type] of Object.entries(OPTION_TYPES)) {
    if (raw && typeof raw[k] === type && (type !== 'number' || Number.isFinite(raw[k]))) out[k] = raw[k];
  }
  return out;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  try {
    const user = await authenticate(req);
    const body = req.body || {};
    const objectPath = String(body.path || '');
    if (!objectPath.startsWith(user.id + '/') || objectPath.includes('..')) throw httpError(403, 'Esse arquivo não pertence ao seu usuário');

    const input = await downloadUpload(objectPath);
    const result = await ConversionEngine.convert('fs22-to-fs20', input, pickOptions(body.options));

    // Biblioteca privada de rodas: por enquanto só informa o que ela consegue atender (não altera o mod).
    const refs = Array.from((await findGameWheelRefs(result.zip)).keys());
    let wheels = null;
    if (refs.length) {
      const library = createWheelLibrary(getAdmin(), buckets.wheels);
      wheels = { referenced: refs, library: library ? await library.check(refs) : null };
    }

    const buffer = await result.zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const base = objectPath.split('/').pop().replace(/^\d+-/, '').replace(/\.zip$/i, '');
    const resultPath = `${user.id}/${Date.now()}-FS19_${base}.zip`;
    await uploadResult(resultPath, buffer);

    return res.status(200).json({ downloadUrl: await signedDownloadUrl(resultPath, 600), report: result.report, wheels, bytes: buffer.length });
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.message });
  }
};
