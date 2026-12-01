
/* =====================================================
   CONVERSOR FS — WORKER INTEGRADO
   Versão 1.1

   1. motorzip.js: conversão estrutural do mod
   2. png.js: conversão de texturas para PNG
   3. ast.js: conversão de texturas para AST

   Não utiliza mais imagem.js.
   ===================================================== */

// CARREGAMENTO DOS MOTORES
importScripts(
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    './motorzip.js',
    './motores/png.js',
    './motores/ast.js'
);


// RECEBIMENTO DAS SOLICITAÇÕES
self.onmessage = async function (ev) {

    const msg = ev.data || {};

    if (msg.type !== 'convert') return;

    try {

        // =============================================
        // VERIFICAÇÃO DOS MOTORES
        // =============================================

        if (typeof JSZip === 'undefined') {
            throw new Error('JSZip não foi carregado.');
        }

        if (typeof fixZip !== 'function') {
            throw new Error('O motor estrutural motorzip.js não foi carregado.');
        }

        const format = String(msg.format || 'png').toLowerCase();

        if (format !== 'png' && format !== 'ast') {
            throw new Error('Formato de textura inválido: ' + format);
        }

        if (
            format === 'png' &&
            (typeof PNGJS === 'undefined' ||
             typeof PNGJS.convertZip !== 'function')
        ) {
            throw new Error('O motor PNG não foi carregado corretamente.');
        }

        if (
            format === 'ast' &&
            (typeof AST === 'undefined' ||
             typeof AST.convertZip !== 'function')
        ) {
            throw new Error('O motor AST não foi carregado corretamente.');
        }


        // =============================================
        // PROGRESSO
        // =============================================

        const progress = (label, value) => {

            self.postMessage({
                type: 'progress',
                label: label,
                value: Math.max(0, Math.min(1, value))
            });

        };


        // =============================================
        // LOGS
        // =============================================

        const logs = [];

        const addLog = message => {
            logs.push(String(message));
        };


        // =============================================
        // ETAPA 1 — CONVERSÃO ESTRUTURAL
        // =============================================

        progress('Iniciando conversão estrutural...', 0.03);

        const structural = await fixZip(
            JSZip,
            msg.buffer,
            msg.name || 'mod.zip',
            {
                prog: (label, value) => {

                    progress(
                        label,
                        Math.min(0.70, value * 0.78)
                    );

                }
            }
        );

        if (!structural || !structural.data) {
            throw new Error(
                'O motor estrutural não retornou um ZIP válido.'
            );
        }

        if (Array.isArray(structural.log)) {
            structural.log.forEach(addLog);
        }

        progress(
            'Conversão estrutural concluída. Preparando texturas...',
            0.72
        );


        // =============================================
        // ETAPA 2 — CONVERSÃO DAS TEXTURAS
        // =============================================

        let textureResult;

        let textureStats;

        const textureProgress = (label, value) => {

            progress(
                label,
                0.72 + Math.max(0, Math.min(1, value)) * 0.24
            );

        };


        // ---------------------------------------------
        // FORMATO PNG
        // ---------------------------------------------

        if (format === 'png') {

            progress('Iniciando conversão PNG...', 0.73);

            textureResult = await PNGJS.convertZip(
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


        // ---------------------------------------------
        // FORMATO AST
        // ---------------------------------------------

        else if (format === 'ast') {

            progress('Iniciando conversão AST...', 0.73);

            textureResult = await AST.convertZip(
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


        // =============================================
        // VERIFICAÇÃO DO RESULTADO
        // =============================================

        if (!textureResult || !textureResult.zip) {

            throw new Error(
                'O motor de textura não retornou um ZIP válido.'
            );

        }


        // Cria um buffer independente para o ZIP final.
        const finalData = textureResult.zip instanceof Uint8Array
            ? textureResult.zip.slice()
            : new Uint8Array(textureResult.zip);


        // =============================================
        // ETAPA 3 — VERIFICAÇÃO DO ZIP FINAL
        // =============================================

        progress('Verificando ZIP final...', 0.98);

        const finalZip = await JSZip.loadAsync(finalData);

        const remainingDDS = [];

        finalZip.forEach((path, file) => {

            if (!file.dir && /\.dds$/i.test(path)) {
                remainingDDS.push(path);
            }

        });

        finalZip.files = Object.create(null);


        // =============================================
        // ETAPA 4 — ANÁLISE FINAL
        // =============================================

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
                'Restaram ' +
                remainingDDS.length +
                ' arquivo(s) DDS no ZIP final.'
            );

        }


        // =============================================
        // ETAPA 5 — NOME DO ARQUIVO FINAL
        // =============================================

        const baseName = (
            structural.name ||
            'FS20_MOD_CONVERSORFS.zip'
        ).replace(/\.zip$/i, '');

        const outputName =
            baseName + '_' + format.toUpperCase() + '.zip';


        // =============================================
        // FINALIZAÇÃO
        // =============================================

        progress('Conversão concluída!', 1);

        self.postMessage(
            {
                type: 'done',

                result: {

                    name: outputName,

                    data: finalData.buffer,

                    log: logs,

                    analysis: analysis,

                    engine: format,

                    textureStats: textureStats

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
