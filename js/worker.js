
/*
 * CONVERSOR FS
 * Worker dos motores PNG e AST
 */

importScripts(
    './motores/png.js',
    './motores/ast.js'
);

self.onmessage = async function(ev) {

    const msg = ev.data || {};

    if (msg.type !== 'convert') return;

    const format = String(msg.format || 'png').toLowerCase();

    if (!['png', 'ast'].includes(format)) {
        self.postMessage({
            type: 'error',
            message: 'Formato inválido. Escolha PNG ou AST.'
        });
        return;
    }

    try {

        const buffer = msg.buffer;

        if (!(buffer instanceof ArrayBuffer)) {
            throw new Error('Arquivo ZIP inválido.');
        }

        const zipBytes = new Uint8Array(buffer);

        const logs = [];

        function log(message) {
            logs.push(String(message));

            if (logs.length > 2000) {
                logs.shift();
            }
        }

        function progress(value) {

            self.postMessage({
                type: 'progress',
                label: 'Convertendo texturas para ' +
                    format.toUpperCase() + '...',
                value: Math.max(0, Math.min(1, Number(value) || 0))
            });

        }

        let result;

        // MOTOR AST
        if (format === 'ast') {

            if (
                typeof AST === 'undefined' ||
                typeof AST.convertZip !== 'function'
            ) {
                throw new Error('Motor AST não foi carregado.');
            }

            result = await AST.convertZip(
                zipBytes,
                {
                    scale: 0.5,
                    flip: true
                },
                log,
                progress
            );

        }

        // MOTOR PNG
        else {

            if (
                typeof PNGJS === 'undefined' ||
                typeof PNGJS.convertZip !== 'function'
            ) {
                throw new Error('Motor PNG não foi carregado.');
            }

            result = await PNGJS.convertZip(
                zipBytes,
                {
                    flip: true,
                    rewriteAll: false
                },
                log,
                progress
            );

        }

        if (!result || !result.zip) {
            throw new Error('O motor não retornou um ZIP válido.');
        }

        const zipResult = result.zip instanceof Uint8Array
            ? result.zip
            : new Uint8Array(result.zip);

        // Buffer independente para transferência
        const data = zipResult.slice().buffer;

        const originalName = String(msg.name || 'mod.zip')
            .replace(/\.zip$/i, '');

        const outputName =
            originalName + '_' + format.toUpperCase() + '.zip';

        const stats = {
            converted: Number(result.converted) || 0,
            failed: Number(result.failed) || 0,
            refs: Number(result.refs) || 0
        };

        self.postMessage({

            type: 'done',

            result: {
                name: outputName,
                data: data,
                log: logs,
                engine: format,
                astStats: format === 'ast' ? stats : null,
                pngStats: format === 'png' ? stats : null
            }

        }, [data]);

    } catch (err) {

        self.postMessage({
            type: 'error',
            message: err && err.message
                ? err.message
                : String(err)
        });

    }

};
