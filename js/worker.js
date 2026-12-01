
/* =====================================================
   CONVERSOR FS — WORKER INTEGRADO
   1. Conversão estrutural: motorzip.js
   2. Texturas: PNG ou AST
   ===================================================== */

importScripts(
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    './motorzip.js',
    './motores/png.js',
    './motores/ast.js'
);

self.onmessage = async function (ev) {
    const msg = ev.data || {};

    if (msg.type !== 'convert') return;

    try {
        if (!self.JSZip) {
            throw new Error('JSZip não foi carregado.');
        }

        if (typeof self.fixZip !== 'function') {
            throw new Error('O motor estrutural motor.js não foi carregado.');
        }

        const format = String(msg.format || 'png').toLowerCase();

        if (format !== 'png' && format !== 'ast') {
            throw new Error('Formato de textura inválido: ' + format);
        }

        const progress = (label, value) => {
            self.postMessage({
                type: 'progress',
                label,
                value: Math.max(0, Math.min(1, value))
            });
        };

        const logs = [];

        const addLog = message => {
            logs.push(String(message));
        };

        progress('Iniciando conversão estrutural…', 0.03);

        // ETAPA 1 — Conversão estrutural do mod.
        const structural = await self.fixZip(
            self.JSZip,
            msg.buffer,
            msg.name || 'mod.zip',
            {
                prog: (label, value) => {
                    // Reserva os primeiros 70% do progresso para o motor estrutural.
                    progress(label, Math.min(0.70, value * 0.78));
                }
            }
        );

        if (!structural || !structural.data) {
            throw new Error('O motor estrutural não retornou um ZIP válido.');
        }

        if (Array.isArray(structural.log)) {
            structural.log.forEach(addLog);
        }

        progress('Conversão estrutural concluída. Preparando texturas…', 0.72);

        // ETAPA 2 — Conversão de texturas.
        let textureResult;
        let textureStats;

        const textureProgress = (label, value) => {
            progress(
                label,
                0.72 + Math.max(0, Math.min(1, value)) * 0.24
            );
        };

        if (format === 'png') {
            if (!self.PNGJS || typeof self.PNGJS.convertZip !== 'function') {
                throw new Error('O motor PNG não foi carregado corretamente.');
            }

            textureResult = await self.PNGJS.convertZip(
                structural.data,
                {},
                addLog,
                textureProgress
            );

            textureStats = {
                converted: textureResult.converted || 0,
                failed: textureResult.failed || 0,
                refs: textureResult.refs || 0
            };

        } else {
            if (!self.AST || typeof self.AST.convertZip !== 'function') {
                throw new Error('O motor AST não foi carregado corretamente.');
            }

            textureResult = await self.AST.convertZip(
                structural.data,
                {},
                addLog,
                textureProgress
            );

            textureStats = {
                converted: textureResult.converted || 0,
                failed: textureResult.failed || 0,
                refs: textureResult.refs || 0
            };
        }

        if (!textureResult || !textureResult.zip) {
            throw new Error('O motor de textura não retornou um ZIP válido.');
        }

        // Normaliza o resultado para Uint8Array.
        const finalData = textureResult.zip instanceof Uint8Array
            ? textureResult.zip
            : new Uint8Array(textureResult.zip);

        progress('Verificando ZIP final…', 0.98);

        // Atualiza a quantidade de DDS que realmente restou após a conversão.
        const finalZip = await self.JSZip.loadAsync(finalData);

        const remainingDDS = [];

        finalZip.forEach((path, file) => {
            if (!file.dir && /\.dds$/i.test(path)) {
                remainingDDS.push(path);
            }
        });

        finalZip.files = Object.create(null);

        const analysis = structural.analysis || {};

        analysis.remainingDDS = remainingDDS;
        analysis.textureFormat = format.toUpperCase();
        analysis.textureStats = textureStats;

        if (!Array.isArray(analysis.operations)) {
            analysis.operations = [];
        }

        if (!Array.isArray(analysis.warnings)) {
            analysis.warnings = [];
        }

        if (textureStats.failed > 0) {
            analysis.warnings.push(
                textureStats.failed +
                ' textura(s) não puderam ser convertidas para ' +
                format.toUpperCase() + '.'
            );
        }

        if (remainingDDS.length > 0) {
            analysis.warnings.push(
                'Restaram ' + remainingDDS.length +
                ' arquivo(s) DDS no ZIP final.'
            );
        }

        // Nome final preservando o nome criado pelo motor estrutural.
        const baseName = (structural.name || 'FS20_MOD_CONVERSORFS.zip')
            .replace(/\.zip$/i, '');

        const outputName = baseName + '_' + format.toUpperCase() + '.zip';

        progress('Conversão concluída!', 1);

        self.postMessage(
            {
                type: 'done',
                result: {
                    name: outputName,
                    data: finalData.buffer,
                    log: logs,
                    analysis,
                    engine: format,
                    textureStats
                }
            },
            [finalData.buffer]
        );

    } catch (err) {
        self.postMessage({
            type: 'error',
            message: err && err.message
                ? err.message
                : String(err)
        });
    }
};
