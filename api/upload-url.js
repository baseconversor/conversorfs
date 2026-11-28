/* POST /api/upload-url  { filename, size }  →  { id, path, signedUrl }
   Gera um link assinado e de uso único para o navegador enviar o ZIP direto ao Supabase
   (a Vercel limita o corpo das requisições a ~4,5 MB, então o ZIP não passa pela função). */
import {randomUUID} from 'node:crypto';
import {createUploadTarget, cleanupTemp} from '../lib/wheel-library.js';

const MAX_MB = Number(process.env.MAX_UPLOAD_MB) || 150;

export default async function handler(req, res){
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ok: false, error: 'Método não permitido.'});
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const filename = String(body.filename || '');
    const size = Number(body.size) || 0;
    if (!/\.zip$/i.test(filename)) return res.status(400).json({ok: false, error: 'Envie um arquivo .zip.'});
    if (size <= 0) return res.status(400).json({ok: false, error: 'Arquivo vazio.'});
    if (size > MAX_MB * 1024 * 1024) return res.status(413).json({ok: false, error: `Arquivo grande demais (limite: ${MAX_MB} MB).`});

    await cleanupTemp(60 * 60 * 1000);                       // remove temporários com mais de 1 hora
    const id = randomUUID();
    const target = await createUploadTarget(id);
    return res.status(200).json({ok: true, id, path: target.path, signedUrl: target.signedUrl});
  } catch (err) {
    console.error('upload-url:', err);
    return res.status(500).json({ok: false, error: err.message || 'Erro ao preparar o envio.'});
  }
}
