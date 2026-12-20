/* Biblioteca automática de rodas do Conversor FS22. */
(function () {
  'use strict';

  const BUCKET = 'biblioteca-rodas';
  const ROOT = 'wheels';
  const DEST = 'rodaconversorfs';
  const WHEEL_REF = /\$data[s]?\/[^"'<> \t\r\n]*wheels?\/[^"'<> \t\r\n]+?\.xml/gi;
  const PATH_REF = /(?:\$data[s]?\/|\.\.?\/)?[^"'<>\s=]+?\.(?:i3d\.shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|i3d|xml|gdm|gls|anim|cache)/gi;
  let cachedIndex = null;

  const norm = p => String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+/, '');
  const base = p => norm(p).split('/').pop().toLowerCase();
  const dir = p => { const n = norm(p), i = n.lastIndexOf('/'); return i < 0 ? '' : n.slice(0, i); };
  const isUrl = p => /^(?:https?:|data:|file:|blob:)/i.test(String(p || '').trim());

  function join(a, b) {
    const stack = norm(a).split('/').filter(Boolean);
    for (const part of norm(b).split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') {
        if (stack.length <= 1) return null;
        stack.pop();
      } else stack.push(part);
    }
    return stack.join('/');
  }

  function relative(from, to) {
    const a = norm(from).split('/').filter(Boolean);
    const b = norm(to).split('/').filter(Boolean);
    while (a.length && b.length && a[0].toLowerCase() === b[0].toLowerCase()) {
      a.shift(); b.shift();
    }
    return [...a.map(() => '..'), ...b].join('/') || '.';
  }

  async function listLibrary(client) {
    if (cachedIndex) return cachedIndex;
    const files = [];
    const storage = client.storage.from(BUCKET);

    async function walk(folder) {
      let offset = 0;
      while (true) {
        const { data, error } = await storage.list(folder, {
          limit: 1000, offset, sortBy: { column: 'name', order: 'asc' }
        });
        if (error) throw new Error('Não foi possível consultar a biblioteca de rodas: ' + error.message);
        if (!data || !data.length) break;
        for (const item of data) {
          if (item.id === null) await walk(folder + '/' + item.name);
          else files.push(norm(folder + '/' + item.name));
        }
        if (data.length < 1000) break;
        offset += data.length;
      }
    }

    await walk(ROOT);
    const byLower = new Map(), byBase = new Map();
    for (const path of files) {
      byLower.set(path.toLowerCase(), path);
      const key = base(path), matches = byBase.get(key) || [];
      matches.push(path); byBase.set(key, matches);
    }
    cachedIndex = { files, byLower, byBase };
    return cachedIndex;
  }

  function choose(raw, index, sourcePath) {
    let value = norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
    if (!value || isUrl(value)) return null;
    value = value.replace(/^\$data[s]?\/shared\/wheels?\//i, '')
      .replace(/^\$data[s]?\//i, '').replace(/^\.\//, '');
    const directCandidates = [];
    if (/^wheels\//i.test(value)) directCandidates.push(value);
    else directCandidates.push(ROOT + '/' + value.replace(/^\/+/, ''));
    if (sourcePath) {
      // Resolve ../ relativos ao arquivo de origem, mantendo wheels/ como raiz.
      const parts = (dir(sourcePath).replace(/^wheels\/?/i, '') + '/' + value).split('/');
      const stack = ['wheels'];
      for (const part of parts) {
        if (!part || part === '.') continue;
        if (part === '..') { if (stack.length > 1) stack.pop(); }
        else stack.push(part);
      }
      directCandidates.push(stack.join('/'));
    }
    directCandidates.push(ROOT + '/' + value.replace(/^\/+/, ''));
    // A biblioteca original pode armazenar texturas em DDS enquanto o I3D
    // recebido referencia PNG (ou vice-versa). Tenta primeiro o caminho exato
    // e depois a extensão equivalente, preservando a mesma pasta.
    const candidatesByPath = [];
    for (const candidate of directCandidates) {
      candidatesByPath.push(candidate);
      if (/\.png$/i.test(candidate)) candidatesByPath.push(candidate.replace(/\.png$/i, '.dds'));
      else if (/\.dds$/i.test(candidate)) candidatesByPath.push(candidate.replace(/\.dds$/i, '.png'));
    }
    for (const candidate of candidatesByPath) {
      const found = index.byLower.get(candidate.toLowerCase());
      if (found) return found;
    }

    const key = base(value);
    const alternateKey = /\.png$/i.test(key) ? key.replace(/\.png$/i, '.dds')
      : /\.dds$/i.test(key) ? key.replace(/\.dds$/i, '.png') : null;
    const candidates = [
      ...(index.byBase.get(key) || []),
      ...(alternateKey ? (index.byBase.get(alternateKey) || []) : [])
    ];
    if (!candidates.length) return null;
    if (candidates.length === 1) return candidates[0];

    // Prioriza o maior trecho de caminho coincidente, não apenas o nome do arquivo.
    // Ex.: $data/shared/Wheels/Michelin/roda.xml deve preferir
    // wheels/Michelin/roda.xml a outro roda.xml de fabricante diferente.
    const requestedParts = value.toLowerCase().split('/').filter(x =>
      x && x !== '$data' && x !== 'shared' && x !== 'wheels' && x !== '.' && x !== '..'
    );
    const scored = candidates.map(path => {
      const libraryParts = path.toLowerCase().split('/').filter(Boolean);
      let suffixScore = 0;
      let a = requestedParts.length - 1;
      let b = libraryParts.length - 1;
      while (a >= 0 && b >= 0 && requestedParts[a] === libraryParts[b]) {
        suffixScore++;
        a--;
        b--;
      }
      const tokenScore = requestedParts.reduce((score, token) =>
        score + (token.length > 2 && libraryParts.some(part => part === token) ? 1 : 0), 0);
      return { path, suffixScore, tokenScore };
    }).sort((a, b) =>
      b.suffixScore - a.suffixScore || b.tokenScore - a.tokenScore
    );

    if (scored.length === 1) return scored[0].path;
    const best = scored[0], second = scored[1];
    return best.suffixScore > second.suffixScore ||
      (best.suffixScore === second.suffixScore && best.tokenScore > second.tokenScore)
      ? best.path
      : null;
  }

  function resolveZipPath(from, raw, zip) {
    const value = norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
    if (!value || isUrl(value) || /^\$data[s]?\//i.test(value)) return null;
    const candidates = [join(dir(from), value), value];
    for (const candidate of candidates) if (candidate && zip.file(candidate)) return candidate;
    const suffix = value.replace(/^\.\//, '').toLowerCase();
    const matches = Object.keys(zip.files).filter(name => !zip.files[name].dir &&
      (name.toLowerCase() === suffix || name.toLowerCase().endsWith('/' + suffix)));
    return matches.length === 1 ? matches[0] : null;
  }

  // Reconhece rodas que já vieram dentro do ZIP, mesmo quando o mod usa
  // nomes sem ponto (ex.: roda1xml) e o XML referencia roda1.xml.
  function wheelFileKey(path) {
    return base(path).replace(/[^a-z0-9]/gi, '').toLowerCase();
  }

  function findZipWheelFile(raw, from, zip) {
    const value = norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
    if (!/^\$data[s]?\/shared\/wheels?\//i.test(value)) return null;
    const names = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    const wanted = wheelFileKey(value);
    let matches = names.filter(name => wheelFileKey(name) === wanted);
    if (!matches.length) return null;
    if (matches.length === 1) return matches[0];

    // Se houver nomes repetidos, usa fabricante/modelo presentes no caminho
    // original como critério. Nunca escolhe arbitrariamente entre rodas iguais.
    const parts = value.split('/').filter(Boolean);
    const hints = parts.slice(0, -1).filter(part =>
      !/^\$data[s]?$/i.test(part) && !/^shared$/i.test(part) && !/^wheels?$/i.test(part)
    ).map(part => part.toLowerCase());
    const scored = matches.map(path => {
      const pathParts = norm(path).toLowerCase().split('/');
      return { path, score: hints.reduce((n, hint) => n + (pathParts.includes(hint) ? 1 : 0), 0) };
    }).sort((a, b) => b.score - a.score);
    return scored.length && scored[0].score > 0 &&
      (scored.length === 1 || scored[0].score > scored[1].score) ? scored[0].path : null;
  }

  async function inspectWheelDependencies(zip) {
    const queue = [], visited = new Set(), external = [];
    const names = Object.keys(zip.files).filter(name => !zip.files[name].dir && /\.(?:xml|i3d)$/i.test(name));
    for (const name of names) {
      const content = await zip.file(name).async('string');
      for (const match of content.matchAll(/<wheel\b[^>]*\bfilename\s*=\s*["']([^"']+\.xml)["']/gi)) {
        const raw = match[1];
        if (/^\$data[s]?\//i.test(raw)) {
          if (!findZipWheelFile(raw, name, zip)) external.push({ from: name, ref: raw });
        }
        else {
          const local = resolveZipPath(name, raw, zip);
          if (local) queue.push(local);
        }
      }
    }
    while (queue.length) {
      const path = queue.shift(), key = path.toLowerCase();
      if (visited.has(key)) continue;
      visited.add(key);
      const file = zip.file(path); if (!file) continue;
      const content = await file.async('string');
      for (const ref of extractReferences(content)) {
        if (/^\$data[s]?\//i.test(ref)) {
          if (/\.(?:xml|i3d|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|gdm|gls|anim|cache|i3d\.shapes)$/i.test(ref) && !findZipWheelFile(ref, path, zip)) external.push({ from: path, ref });
        } else if (/\.(?:xml|i3d)$/i.test(ref)) {
          const local = resolveZipPath(path, ref, zip);
          if (local) queue.push(local);
        }
      }
    }
    return { hasExternal: external.length > 0, external, scanned: visited.size };
  }

  function extractReferences(text) {
    const found = new Set();
    const source = String(text || '');
    for (const match of source.matchAll(PATH_REF)) {
      const value = match[0].replace(/[),;]+$/, '');
      if (value && !isUrl(value)) found.add(value);
    }
    return [...found];
  }

  function installWheelOption() {
    const mount = () => {
      if (document.getElementById('fs22-auto-wheel-swap')) return;
      const button = document.getElementById('btn-select');
      if (!button) return;
      const option = document.createElement('label');
      option.id = 'fs22-auto-wheel-option';
      option.className = 'flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-3 cursor-pointer';
      option.innerHTML = `
        <input id="fs22-auto-wheel-swap" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-[#0077C8]" />
        <span class="min-w-0">
          <span class="block text-[12px] font-bold text-zinc-900">Substituir rodas automaticamente</span>
          <span class="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">Quando marcada, busca as rodas na biblioteca e adiciona os arquivos e dependências ao mod. Desmarcada, não altera nem adiciona arquivos de rodas.</span>
        </span>`;
      button.insertAdjacentElement('afterend', option);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else mount();
  }

  async function apply(zip, report, client) {
    const rep = Array.isArray(report) ? report : [];
    const add = (level, message) => rep.push([level, message]);

    const wheelOption = document.getElementById('fs22-auto-wheel-swap');
    if (!wheelOption || !wheelOption.checked) {
      return { found: 0, missing: 0, copied: 0, skipped: true };
    }

    if (!client || !client.storage) {
      add('warn', 'Biblioteca de rodas: sessão indisponível; as referências $data foram mantidas.');
      return { found: 0, missing: 0, copied: 0 };
    }

    const index = await listLibrary(client);
    const zipNames = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    const modXmlFiles = zipNames.filter(name => /\.(?:xml|i3d)$/i.test(name));
    const requests = [];
    const zipWheelMap = new Map();
    const localWheelDocs = new Map();

    // Parte das rodas efetivamente referenciadas no mod. XMLs locais são
    // percorridos recursivamente; referências $data entram na fila da biblioteca.
    const localQueue = [];
    for (const name of modXmlFiles) {
      const content = await zip.file(name).async('string');
      for (const match of content.matchAll(/<wheel\b[^>]*\bfilename\s*=\s*["']([^"']+\.xml)["']/gi)) {
        const raw = match[1].trim();
        if (/^\$data[s]?\//i.test(raw)) {
          const localWheel = findZipWheelFile(raw, name, zip);
          if (localWheel) zipWheelMap.set(raw.toLowerCase(), localWheel);
          else requests.push({ raw, from: name });
        }
        else {
          const localPath = resolveZipPath(name, raw, zip);
          if (localPath) localQueue.push(localPath);
        }
      }
    }
    while (localQueue.length) {
      const localPath = localQueue.shift();
      if (localWheelDocs.has(localPath)) continue;
      const file = zip.file(localPath);
      if (!file) continue;
      const content = await file.async('string');
      localWheelDocs.set(localPath, content);
      for (const reference of extractReferences(content)) {
        if (/^\$data[s]?\//i.test(reference)) {
          if (/\.(?:xml|i3d|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|gdm|gls|anim|cache|i3d\.shapes)$/i.test(reference)) {
            requests.push({ raw: reference, from: localPath });
          }
        } else if (/\.(?:xml|i3d)$/i.test(reference)) {
          const local = resolveZipPath(localPath, reference, zip);
          if (local && !localWheelDocs.has(local)) localQueue.push(local);
        }
      }
    }

    const uniqueRoots = new Map();
    for (const request of requests) {
      const key = request.raw.toLowerCase();
      if (!uniqueRoots.has(key)) uniqueRoots.set(key, request);
    }

    const roots = [], missing = [];
    for (const request of uniqueRoots.values()) {
      const source = choose(request.raw, index, request.from);
      if (source) roots.push({ source, request: request.raw, from: request.from });
      else missing.push(request.raw);
    }

    // Dependências externas adicionais encontradas em XMLs locais de roda.
    for (const [localPath, content] of localWheelDocs) {
      for (const reference of extractReferences(content)) {
        if (!/^\$data[s]?\//i.test(reference)) continue;
        const source = choose(reference, index, localPath);
        if (source) roots.push({ source, request: reference, localFrom: localPath });
        else if (/\.(?:i3d|xml|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|gdm|gls|anim|cache|i3d\.shapes)$/i.test(reference)) {
          missing.push(reference);
        }
      }
    }

    // Preserva o vínculo de CADA referência original com seu arquivo da biblioteca
    // antes de deduplicar downloads. Várias referências podem compartilhar arquivo,
    // mas nenhuma delas pode perder o mapeamento usado para reescrever o XML.
    const rootMap = new Map();
    for (const root of roots) {
      const key = root.request.toLowerCase();
      if (!rootMap.has(key)) rootMap.set(key, root.source);
    }
    const uniqueSources = new Map();
    for (const root of roots) if (!uniqueSources.has(root.source.toLowerCase())) uniqueSources.set(root.source.toLowerCase(), root);
    roots.length = 0;
    roots.push(...uniqueSources.values());
    if (!roots.length) {
      if (missing.length) add('warn', 'Biblioteca de rodas: ' + missing.length + ' dependência(s) não foram localizadas; a conversão continuou.');
      return { found: 0, missing: missing.length, copied: 0 };
    }

    if (!roots.length) {
      add('warn', 'Biblioteca de rodas: nenhuma das ' + missing.length +
        ' referência(s) $data foi localizada; a conversão continuou.');
      return { found: 0, missing: missing.length, copied: 0 };
    }

    // Percorre a árvore inteira de dependências: XML -> I3D -> SHAPES/texturas/XMLs relacionados.
    const copied = new Map();
    const queued = new Set();
    const queue = roots.map(root => root.source);
    for (const source of queue) queued.add(source.toLowerCase());
    const storage = client.storage.from(BUCKET);
    let downloadErrors = 0;
    let scannedDocuments = 0;
    let unresolvedDependencies = 0;

    while (queue.length) {
      const source = queue.shift();
      const key = source.toLowerCase();
      if (copied.has(key)) continue;

      const { data, error } = await storage.download(source);
      if (error || !data) {
        downloadErrors++;
        add('warn', 'Biblioteca: não foi possível baixar ' + source + ': ' +
          (error && error.message ? error.message : 'arquivo vazio'));
        continue;
      }

      const lowerSource = source.toLowerCase();
      const isTextDocument = /\.(?:xml|i3d)$/i.test(lowerSource);
      let content = null;
      if (isTextDocument) {
        scannedDocuments++;
        content = await data.text();
        for (const reference of extractReferences(content)) {
          const dependency = choose(reference, index, source);
          if (dependency) {
            const dependencyKey = dependency.toLowerCase();
            if (!copied.has(dependencyKey) && !queued.has(dependencyKey)) {
              queued.add(dependencyKey);
              queue.push(dependency);
            }
          } else if (!isUrl(reference) &&
            /\.(?:i3d\.shapes|shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|i3d|gdm|gls|anim|cache)$/i.test(reference) &&
            !/(?:^|\/)(?:shaders?|shared\/xml\/schema)(?:\/|$)/i.test(reference)) {
            unresolvedDependencies++;
            add('warn', 'Biblioteca: dependência não encontrada para ' + source + ' → ' + reference);
          }
        }
      }
      copied.set(key, { source, blob: data, text: content });
    }

    const sourceToDest = new Map();
    for (const item of copied.values()) {
      const suffix = item.source.slice(ROOT.length).replace(/^\/+/, '');
      sourceToDest.set(item.source.toLowerCase(), DEST + '/' + suffix);
    }

    function resolveReference(raw, source) {
      const targetSource = choose(raw, index, source);
      return targetSource ? sourceToDest.get(targetSource.toLowerCase()) || null : null;
    }

    // A correção de caminhos acontece por último, depois que todas as rodas e
    // dependências já foram copiadas para o ZIP. Assim os destinos refletem a
    // estrutura final real do pacote.
    // Reescreve todas as referências internas dos arquivos importados.
    for (const item of copied.values()) {
      const destination = sourceToDest.get(item.source.toLowerCase());
      let payload = item.blob;
      if (item.text !== null) {
        payload = item.text.replace(PATH_REF, raw => {
          if (isUrl(raw)) return raw;
          const target = resolveReference(raw, item.source);
          return target ? relative(dir(destination), target) : raw;
        });
      }
      zip.file(destination, payload);
    }

    // Reescreve dependências dos XMLs locais de rodas sem mover esses XMLs.
    for (const [localPath, original] of localWheelDocs) {
      const rewritten = original.replace(PATH_REF, raw => {
        if (isUrl(raw)) return raw;
        const target = resolveReference(raw, localPath);
        return target ? relative(dir(localPath), target) : raw;
      });
      zip.file(localPath, rewritten);
    }



    // Atualiza no mod convertido as referências $data das rodas localizadas.
    for (const name of modXmlFiles) {
      let content = await zip.file(name).async('string');
      content = content.replace(WHEEL_REF, raw => {
        // Usa o vínculo exato da referência original; se houver variação de caixa
        // ou separador, resolve pelo caminho completo e contexto do XML, nunca só
        // pelo nome-base. Só altera quando o destino foi realmente copiado.
        const localWheel = zipWheelMap.get(raw.toLowerCase());
        if (localWheel) return relative(dir(name), localWheel);
        const source = rootMap.get(raw.toLowerCase()) || choose(raw, index, name);
        const destination = source && sourceToDest.get(source.toLowerCase());
        return destination ? relative(dir(name), destination) : raw;
      });
      zip.file(name, content);
    }



    // As referências são reescritas apenas dentro da árvore importada e nos XMLs locais de roda.

    add('ok', 'Biblioteca de rodas: ' + roots.length + ' roda(s) localizada(s); ' +
      copied.size + ' arquivo(s) copiados após examinar ' + scannedDocuments +
      ' XML/I3D e suas dependências em cadeia para ' + DEST + '/.');
    if (missing.length) {
      add('warn', 'Biblioteca de rodas: ' + missing.length +
        ' referência(s) sem correspondência segura foram mantidas no mod.');
    }
    if (downloadErrors) {
      add('warn', 'Biblioteca de rodas: ' + downloadErrors +
        ' arquivo(s) não puderam ser baixados; confira os avisos antes de usar o mod.');
    }
    if (unresolvedDependencies) {
      add('warn', 'Biblioteca de rodas: ' + unresolvedDependencies +
        ' dependência(s) referenciada(s) nos XML/I3D não foram localizadas na biblioteca.');
    }

    return {
      found: roots.length, missing: missing.length, copied: copied.size,
      downloadErrors, scannedDocuments, unresolvedDependencies
    };
  }

  installWheelOption();
  window.FS22WheelLibrary = { apply, inspectWheelDependencies };
})();