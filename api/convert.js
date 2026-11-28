
/* POST /api/convert { path, filename }
   Baixa o ZIP do Supabase, converte e devolve um link temporário.
*/

import {
  convertMod,
  outputName,
  zipToBuffer
} from '../conversion-engine.js';

import {
  isValidInputPath,
  downloadTemp,
  saveOutput,
  removeTemp,
  identifyWheelRefs,
  matchWheels
} from '../wheel-library.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({
      ok: false,
      error: 'Método não permitido.'
    });
  }

  const body = req.body && typeof req.body === 'object'
    ? req.body
    : {};

  const inputPath = body.path;

  if (!isValidInputPath(inputPath)) {
    return res.status(400).json({
      ok: false,
      error: 'Envio inválido. Escolha o ZIP novamente.'
    });
  }

  try {
    const input = await downloadTemp(inputPath);
    const result = await convertMod(input);

    // Identifica as rodas sem aplicar substituição automática.
    const refs = await identifyWheelRefs(result.zip);
    const wheels = await matchWheels(refs);

    for (const w of wheels.wheels) {
      result.report.push([
        'err',
        'roda ' + w.ref +
        ' (citado em ' + w.files.slice(0, 2).join(', ') + ')' +
        (w.candidates.length
          ? ' — ' + w.candidates.length + ' candidata(s) na biblioteca'
          : '')
      ]);
    }

    if (wheels.error) {
      result.report.push([
        'warn',
        'biblioteca de rodas indisponível: ' + wheels.error
      ]);
    }

    const filename = outputName(body.filename);

    const id = inputPath
      .replace(/^_temp\/in\//, '')
      .replace(/\.zip$/i, '');

    const buffer = await zipToBuffer(result.zip);
    const saved = await saveOutput(id, buffer, filename);

    const count = lvl =>
      result.report.filter(r => r[0] === lvl).length;

    return res.status(200).json({
      ok: true,
      downloadUrl: saved.url,
      filename,
      summary: {
        errors: count('err'),
        warnings: count('warn'),
        actions: count('ok')
      },
      wheels: {
        identified: refs.length,
        withCandidates: wheels.wheels.filter(
          w => w.candidates.length
        ).length
      }
    });

  } catch (err) {
    console.error('convert:', err);

    return res.status(500).json({
      ok: false,
      error: err.message || 'Erro na conversão.'
    });

  } finally {
    try {
      await removeTemp([inputPath]);
    } catch (cleanupError) {
      console.error('Erro ao limpar temporário:', cleanupError);
    }
  }
}
