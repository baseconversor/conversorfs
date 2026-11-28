/* POST /api/upload-url   (Authorization: Bearer <access_token do Supabase>)
   corpo: {"fileName": "meu_mod.zip"}
   resposta: {"path", "token", "signedUrl", "bucket"}
   O navegador envia o ZIP DIRETO ao Supabase Storage com esse link (uploadToSignedUrl),
   porque funções da Vercel aceitam corpo de requisição pequeno (4,5 MB). */
const { authenticate, createUploadTarget, buckets } = require('../lib/server/supabase');

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  try {
    const user = await authenticate(req);
    // PONTO DE INTEGRAÇÃO: aqui entram as regras de plano/limite de conversões já existentes no seu sistema.
    const name = String((req.body && req.body.fileName) || '').replace(/[^A-Za-z0-9._-]/g, '_').slice(-100);
    if (!/\.zip$/i.test(name)) return res.status(400).json({ error: 'Envie um arquivo .zip' });
    const target = await createUploadTarget(`${user.id}/${Date.now()}-${name}`);
    return res.status(200).json({ path: target.path, token: target.token, signedUrl: target.signedUrl, bucket: buckets.uploads });
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.message });
  }
};
