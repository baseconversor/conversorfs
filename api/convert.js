
/* POST /api/convert { path, filename } → ZIP convertido */

import {
  convertMod,
  outputName,
  zipToBuffer
} from '../lib/conversion-engine.js';

import {
  isValidInputPath,
  downloadTemp,
  saveOutput,
  removeTemp,
  replaceWheelTires
} from '../lib/wheel-library.js';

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

    // 1. Conversão normal do mod.
    const result = await convertMod(input);

    // 2. Substituição dos pneus usando a biblioteca privada.
    const wheelResult = await replaceWheelTires(result.zip);

    result.report.push([
      'ok',
      'Biblioteca de rodas: ' +
      wheelResult.matched +
      ' pneu(s) compatível(is) identificado(s); ' +
      wheelResult.changed +
      ' referência(s) ajustada(s).'
    ]);

    // 3. Só gera o ZIP depois de validar as rodas.
    const filename = outputName(body.filename);

    const id = inputPath
      .replace(/^_temp\/in\//, '')
      .replace(/\.zip$/, '');

    const saved = await saveOutput(
      id,
      await zipToBuffer(result.zip),
      filename
    );

    const count = level =>
      result.report.filter(r => r[0] === level).length;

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
        identified: wheelResult.scanned,
        matched: wheelResult.matched,
        replaced: wheelResult.changed
      }
    });

  } catch (err) {
    console.error('convert:', err);

    return res.status(500).json({
      ok: false,
      error: err.message || 'Erro na conversão.'
    });

  } finally {
    await removeTemp([inputPath]);
  }
}
