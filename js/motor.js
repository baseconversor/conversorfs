
/* =====================================================
   CONVERSOR FS — ZIP CONVERSION ENGINE v1.1.0
   Dependência: JSZip
   Função principal: fixZip(JSZip, buffer, nomeArquivo, opcoes)

   Conversão estrutural do mod.
   As texturas são processadas separadamente pelo worker.js
   usando PNGJS ou AST.
   ===================================================== */

const bin = u => {
    let s = '';
    for (let i = 0; i < u.length; i += 8192) {
        s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
    }
    return s;
};

const unbin = s => {
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
};

const rel = (t, d) => {
    const a = t.split('/'), b = d ? d.split('/') : [];
    let i = 0;
    while (i < b.length && i < a.length - 1 && a[i] === b[i]) i++;
    return '../'.repeat(b.length - i) + a.slice(i).join('/');
};

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const KT = new Set(
    'attachableCombine,attachableCombineCutterFruitPreparer,attachableFrontloader,augerWagon,baleGrab,baleLoader,baleWrapper,baler,balerWrapper,base,baseAttachable,baseDrivable,baseFillable,baseGroundTool,baseGroundToolFillable,baseTipper,buyableBale,carFillable,carFillable1,carFillable2,combineCutterFruitPreparer,combineDrivable,conveyorBelt,cottonHarvester,crane,cultivatingSowingMachine,cultivator,cutter,cutterFruitPreparer,dolly,drivableMixerWagon,dynamicMountAttacherFork,dynamicMountAttacherShovel,dynamicMountAttacherTrailer,fertilizingCultivator,fertilizingSowingMachine,fillableImplement,forageWagon,forwarder,forwarderTrailer,frontloaderTool,fruitPreparer,fuelTrailer,hookLiftContainerTrailer,hookLiftTrailer,horse,implement,implementDynamicMountAttacher,leveler,livestockTrailer,loaderVehicle,locomotive,logGrab,logGrab_attacherJointControl,manureBarrel,manureSpreader,manureTrailer,mixerWagon,mower,pallet,pickupConveyorBelt,plow,receivingHopper,roller,selfPropelledMower,selfPropelledSprayer,semiTrailerFront,shovel,silageRoller,sowingMachine,sprayer,spreader,strawBlower,stumpCutter,tedder,teleHandler,tippingAugerWagon,tractor,tractorCrabSteering,tractorReverseDriving,trailer,trainTimberTrailer,trainTrailer,transportTrailer,treePlanter,treeSaw,treeSaw_attacherJointControl,turnOnCultivator,waterTrailer,weeder,weederSowingmachine,windrower,windrowerUnpowered,woodCrusherTrailer,woodCrusherTrailerDrivable,woodHarvester,woodTruck'.split(',')
);

async function fixZip(JSZ, buf, fname, opt = {}) {
    const log = [];
    const pg = (t, x) => {
        if (opt && opt.prog) opt.prog(t, x);
    };

    pg('Lendo o ZIP…', 0.05);

    const z = await JSZ.loadAsync(buf);
    const ents = [];

    z.forEach((p, f) => {
        if (
            !f.dir &&
            !/^__MACOSX\//.test(p) &&
            !/(\.DS_Store|\.swatch|\.psd|Thumbs\.db)$/i.test(p)
        ) {
            ents.push(p);
        }
    });

    let top = '';

    if (!ents.includes('modDesc.xml')) {
        const t = new Set(ents.map(p => p.split('/')[0]));
        if (t.size === 1 && ents.every(p => p.includes('/'))) {
            top = [...t][0] + '/';
        }
    }

    const files = new Map();

    for (const p of ents) {
        files.set(p, await z.file(p).async('uint8array'));
    }

    // Os bytes já foram extraídos. Libera o ZIP original.
    z.files = Object.create(null);
    buf = null;

    const modDescPath = files.has('modDesc.xml')
        ? 'modDesc.xml'
        : (top ? top + 'modDesc.xml' : null);

    const modRoot = modDescPath && modDescPath.includes('/')
        ? modDescPath.slice(0, modDescPath.lastIndexOf('/') + 1)
        : '';

    const resolveStorePath = name => modRoot + name;

    const originalFiles = [...files.keys()];

    const mapFiles = originalFiles.filter(p =>
        /(^|\/)(map|map01|map02)\.(i3d|xml)$/i.test(p) ||
        /(^|\/)maps?\//i.test(p) ||
        /(^|\/)(defaultItems|farmlands|densityMap|mapUS|mapDE)\.xml$/i.test(p)
    );

    const isMap = mapFiles.length > 0;
    const extensionCounts = {};

    originalFiles.forEach(p => {
        const ext = (p.split('.').pop() || 'sem extensão').toLowerCase();
        extensionCounts[ext] = (extensionCounts[ext] || 0) + 1;
    });

    const changedFiles = new Set();

    if (top) {
        log.push('• Estrutura de pastas original preservada: ' + top);
    }

    let w = 0, fx = 0;

    pg('Verificando estrutura XML…', 0.15);

    // Correções estruturais e referências WAV -> OGG.
    for (const [p, d] of files) {
        if (!/\.xml$/i.test(p)) continue;

        let s = bin(d);
        const original = s;

        s = s.replace(/(\bfile=")([^"$][^"]*)\.wav"/g, (m, a, b) =>
            files.has(b + '.ogg') ? (w++, a + b + '.ogg"') : m
        );

        const m = s.match(/(<\/([A-Za-z0-9_]+)>)\s*<\/\2>\s*$/);

        if (m) {
            const q = m[2];
            const oc = (s.match(new RegExp('<' + q + '[\\s>/]', 'g')) || []).length;
            const cl = (s.match(new RegExp('</' + q + '>', 'g')) || []).length;

            if (cl === oc + 1) {
                s = s.replace(/(<\/([A-Za-z0-9_]+)>)\s*<\/\2>\s*$/, '$1');
                fx++;
            }
        }

        if (s !== original) {
            files.set(p, unbin(s));
            changedFiles.add(p);
        }
    }

    const originalDDS = originalFiles.filter(p => /\.dds$/i.test(p));

    if (fx) log.push('• XML com tag de fechamento duplicada corrigido');
    if (w) log.push('• ' + w + ' referências .wav convertidas para .ogg');

    // Identificação dos XMLs de veículos.
    const vx = [...files].filter(([p, d]) => {
        if (!/\.xml$/i.test(p) || p === 'modDesc.xml') return false;
        const s = bin(d);
        return /<vehicle[\s>]/.test(s) && /<storeData>/.test(s);
    }).map(x => x[0]).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const implementTypes = /trailer|plow|cultivator|sowingMachine|sprayer|spreader|mower|baler|tedder|windrower|forageWagon|mixerWagon|manure|fertilizer|cutter|header|frontloader|shovel|roller|weeder|augerWagon|bale|loader|implement/i;

    let modType = 'Conteúdo não identificado';

    if (isMap && vx.length) modType = 'Pacote de mapa e veículos';
    else if (isMap) modType = 'Mapa';
    else if (vx.length > 1) modType = 'Pacote de mods';
    else if (vx.length === 1) {
        const vehicleSource = bin(files.get(vx[0]));
        const typeMatch = vehicleSource.match(/<vehicle[^>]*\btype="([^"]+)"/);
        if (typeMatch && implementTypes.test(typeMatch[1])) {
            modType = 'Implemento';
        } else {
            modType = 'Veículo';
        }
    }

    const NM = /(<storeData>\s*<(?:name|n)>\s*(?:<en>)?)([^<]+)/;
    const cnt = {};

    vx.forEach(p => {
        const m = bin(files.get(p)).match(NM);
        if (m) {
            const k = m[2].trim();
            cnt[k] = (cnt[k] || 0) + 1;
        }
    });

    let dup = 0;

    vx.forEach(p => {
        const s = bin(files.get(p));
        const m = s.match(NM);

        if (m && cnt[m[2].trim()] > 1) {
            dup++;
            files.set(
                p,
                unbin(s.replace(NM, (x, a, t) =>
                    a + t.trim() + ' [' + p.replace(/\.xml$/i, '') + ']'
                ))
            );
            changedFiles.add(p);
        }
    });

    if (dup) {
        log.push('• ' + dup + ' veículos com nome repetido: nome do arquivo adicionado à loja');
    }

    const base = fname.replace(/\.zip$/i, '');

    let md = (modDescPath && files.has(modDescPath))
        ? bin(files.get(modDescPath))
        : null;

    const items = md
        ? [...md.matchAll(/xmlFilename="([^"]+)"/g)].map(m => m[1])
        : [];

    if (!(md && items.length && items.every(i =>
        files.has(resolveStorePath(i)) || files.has(i)
    ))) {
        if (!vx.length && !isMap) {
            log.push('<w>• Nenhum XML de veículo com storeData encontrado no ZIP.');
        }

        if (isMap) {
            log.push('• Mapa identificado: verificação de veículos não é obrigatória.');
        }

        const ix = '<storeItems>\r\n' +
            vx.map(p =>
                '        <storeItem xmlFilename="' +
                (p.startsWith(modRoot) ? p.slice(modRoot.length) : p) +
                '"/>'
            ).join('\r\n') +
            '\r\n    </storeItems>';

        if (md && /<storeItems>/.test(md)) {
            md = md.replace(/<storeItems>[\s\S]*?<\/storeItems>/, ix);
            log.push('• modDesc.xml existente: itens da loja atualizados (' + vx.length + ')');
        } else if (!isMap) {
            const ks = [...files.keys()];
            const ic = ks.find(p => /(^|\/)icon\.(png|dds|ast)$/i.test(p)) ||
                ks.find(p => /store[^\/]*\.(png|dds|ast)$/i.test(p));

            const m0 = vx.length && bin(files.get(vx[0])).match(NM);
            const title = esc(m0
                ? m0[2].trim().replace(/ \[[^\]]*\]$/, '')
                : base
            );

            md = [
                '<?xml version="1.0" encoding="utf-8" standalone="no" ?>',
                '<modDesc descVersion="40">',
                '    <author>Desconhecido</author>',
                '    <version>1.0.0.0</version>',
                '    <title>',
                '        <en>' + title + '</en>',
                '    </title>',
                '    <description>',
                '        <en><![CDATA[' + title + ']]></en>',
                '    </description>',
                // Mantém a extensão real do ícone. Não força PNG ou AST.
                ic
                    ? '    <iconFilename>' +
                      (ic.startsWith(modRoot) ? ic.slice(modRoot.length) : ic) +
                      '</iconFilename>'
                    : '',
                '    <multiplayer supported="true"/>',
                '',
                '    ' + ix,
                '',
                '</modDesc>',
                ''
            ].filter(l => l !== null).join('\r\n');

            log.push('• modDesc.xml criado com sucesso (' + vx.length + ' item(ns) na loja)');
        }
    } else {
        log.push('• Arquivo de configuração (modDesc.xml) já estava correto');
    }

    if (md) {
        const dv = +((md.match(/descVersion="(\d+)"/) || [])[1]);

        if (isNaN(dv) || dv < 40 || dv > 53) {
            md = /descVersion="/.test(md)
                ? md.replace(/descVersion="\d+"/, 'descVersion="53"')
                : md.replace(/<modDesc/, '<modDesc descVersion="53"');

            log.push('<w>• Versão do mod ajustada para 53. Mods muito complexos podem precisar de adaptação manual.');
        }

        const targetModDesc = modDescPath || ((top || '') + 'modDesc.xml');
        files.set(targetModDesc, unbin(md));
        changedFiles.add(targetModDesc);
    }

    if (
        /extraSourceFiles|<specializations>|<vehicleTypes>/.test(md || '') ||
        [...files.keys()].some(p => /\.lua$/i.test(p))
    ) {
        log.push('<w>• Atenção: O mod possui scripts em Lua ou especializações. Mods com códigos complexos podem não funcionar perfeitamente no FS20.');
    }

    const dd = [...files.keys()].filter(p => /\.dds$/i.test(p)).length;

    if (dd) {
        log.push('<w>• Existem texturas .dds no mod. Elas serão processadas pelo motor de textura selecionado, se forem compatíveis.');
    }

    const cu = new Set([...(md || '').matchAll(/<type name="([^"]+)"/g)].map(m => m[1]));
    const bt = new Set();

    for (const p of vx) {
        const m = bin(files.get(p)).match(/<vehicle[^>]*\btype="([^"]+)"/);

        if (m && !KT.has(m[1]) && !cu.has(m[1])) {
            bt.add(m[1]);
        }
    }

    if (bt.size) {
        log.push('<w>• Aviso: Tipo de veículo não suportado nativamente no FS20: ' + [...bt].join(', '));
    }

    const miss = new Set();

    const ex = p =>
        files.has(p) ||
        files.has(p.replace(/\.(png|dds)$/i, '.ast')) ||
        files.has(p.replace(/\.png$/i, '.dds')) ||
        files.has(p.replace(/\.wav$/i, '.ogg'));

    for (const [p, d] of files) {
        if (!/\.(xml|i3d)$/i.test(p)) continue;

        const s = bin(d);
        const b = /\.i3d$/i.test(p) && p.includes('/')
            ? p.slice(0, p.lastIndexOf('/') + 1)
            : '';

        for (const m of s.matchAll(
            /(?:filename|Filename|xmlFilename|iconFilename|externalShapesFile|externalSoundFile|file)="([^"]+)"|<(?:filename|image)>([^<]+)</g
        )) {
            const r = (m[1] || m[2]).trim();

            if (!r || r === '-' || r[0] === '$') continue;

            const parts = (b + r).split('/');
            const st = [];

            for (const x of parts) {
                if (x === '..') st.pop();
                else if (x !== '.') st.push(x);
            }

            if (!ex(st.join('/'))) miss.add(r);
        }
    }

    if (miss.size) {
        log.push('<w>• Aviso: ' + miss.size +
            ' arquivo(s) citado(s) não foram encontrados no ZIP (ex.: ' +
            [...miss].slice(0, 3).join(', ') + ')');
    }

    pg('Preparando ZIP estrutural…', 0.85);

    const o = new JSZ();
    const stp = /\.(png|ast|ogg|jpg|jpeg|webp|mp3|mp4|zip|gz|7z|rar)$/i;

    const finalModDescPath = modDescPath || ((top || '') + 'modDesc.xml');

    if (files.has(finalModDescPath)) {
        o.file(finalModDescPath, files.get(finalModDescPath), {
            compression: 'DEFLATE'
        });
    }

    for (const [p, d] of files) {
        if (p !== finalModDescPath) {
            o.file(p, d, {
                compression: stp.test(p) ? 'STORE' : 'DEFLATE'
            });
        }
    }

    let modName = base
        .replace(/^FS19_/i, '')
        .replace(/^FS20_/i, '')
        .replace(/_FSCONVERT$/i, '')
        .replace(/[^A-Za-z0-9_]/g, '_');

    if (!modName) modName = 'MOD';

    const outputName = 'FS20_' + modName + '_CONVERSORFS.zip';

    const data = await o.generateAsync(
        {
            type: 'uint8array',
            compression: 'STORE',
            compressionOptions: { level: 1 }
        },
        m => pg('Preparando ZIP estrutural… ' + (m.percent | 0) + '%', 0.85 + m.percent / 1000)
    );

    const remainingDDS = [...files.keys()].filter(p => /\.dds$/i.test(p));
    const warnings = log.filter(t => t.startsWith('<w>')).map(t => t.slice(3));

    const analysis = {
        type: modType,
        totalFiles: originalFiles.length,
        totalVehicles: vx.length,
        totalMaps: mapFiles.length,
        changedFiles: [...changedFiles],
        files: originalFiles,
        extensions: extensionCounts,
        warnings,
        operations: log.filter(t => !t.startsWith('<w>')),
        remainingDDS
    };

    pg('Conversão estrutural concluída', 0.90);

    return {
        name: outputName,
        data,
        log,
        analysis
    };
}
