/* Biblioteca automática de rodas do Conversor FS22. */
(function () {
  'use strict';

  const BUCKET = 'biblioteca-rodas';
  const ROOT = 'wheels';
  const DEST = 'rodaconversorfs';
  const PATH_REF = /(?:\$data[s]?\/|\.\.?\/)?[^"'<>\s=]+?\.(?:i3d\.shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|shapes|i3d|xml|gdm|gls|anim|cache|obj|mtl|bin|dat|mesh|grle|i3dcol|nav|weight|weightmap|terrain|cfg|json)/gi;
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

  async function libraryRequest(client, action, path, options = {}) {
    const endpoint = String(client.supabaseUrl || '').replace(/\\/+$/, '') + '/functions/v1/fsmm-wheel-library';
    if (!client.supabaseUrl || !client.supabaseKey) {
      throw new Error('Configuração do acesso de teste à biblioteca indisponível.');
    }
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': client.supabaseKey },
      body: JSON.stringify({ action, path, ...options })
    });
    if (!response.ok) {
      let detail = '';
      try { detail = (await response.json()).error || ''; } catch (_) {}
      throw new Error(detail || 'A biblioteca de rodas respondeu HTTP ' + response.status + '.');
    }
    if (action === 'download') return { data: await response.blob(), error: null };
    const payload = await response.json();
    return { data: payload.data || [], error: null };
  }

  async function listLibrary(client) {
    if (cachedIndex) return cachedIndex;
    const files = [];
    const storage = { list: (folder, options) => libraryRequest(client, 'list', folder, options) };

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
    const external = [];
    const names = Object.keys(zip.files).filter(name =>
      !zip.files[name].dir && /\.(?:xml|i3d)$/i.test(name)
    );
    for (const name of names) {
      const content = await zip.file(name).async('string');
      for (const raw of extractReferences(content)) {
        if (isWheelRootReference(raw) && !findZipWheelFile(raw, name, zip)) {
          external.push({ from: name, ref: raw });
        }
      }
    }
    return { hasExternal: external.length > 0, external, scanned: names.length };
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
        <input id="fs22-auto-wheel-swap" type="checkbox" checked class="mt-0.5 h-4 w-4 shrink-0 accent-[#0077C8]" />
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

  function isAssetReference(raw) {
    const value = norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
    if (!value || isUrl(value)) return false;
    if (!/\.(?:i3d\.shapes|shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|i3d|xml|gdm|gls|anim|cache|obj|mtl|bin|dat|mesh|grle|i3dcol|nav|weight|weightmap|terrain|cfg|json)$/i.test(value)) return false;
    // Shaders e esquemas pertencentes ao próprio jogo não fazem parte da biblioteca de rodas.
    if (/(?:^|\/)(?:shaders?|shader_cache|shared\/xml\/schema)(?:\/|$)/i.test(value)) return false;
    return true;
  }

  function isWheelRootReference(raw) {
    const value = String(raw || '');
    return /\$data[s]?\/(?:shared\/)?wheels?\//i.test(value) ||
      /\$data[s]?\/shared\/assets\/wheelChocks?\//i.test(value);
  }

  function findZipAssetFile(raw, from, zip) {
    const value = norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
    if (!value || isUrl(value)) return null;
    const direct = resolveZipPath(from, value, zip);
    if (direct) return direct;
    const wanted = base(value);
    const matches = Object.keys(zip.files).filter(name =>
      !zip.files[name].dir && base(name) === wanted
    );
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      const hints = value.toLowerCase().split('/').slice(0, -1).filter(part => part.length > 2);
      const scored = matches.map(path => {
        const parts = path.toLowerCase().split('/');
        return { path, score: hints.reduce((n, hint) => n + (parts.includes(hint) ? 1 : 0), 0) };
      }).sort((a, b) => b.score - a.score);
      if (scored[0].score > 0 && (scored.length === 1 || scored[0].score > scored[1].score)) return scored[0].path;
    }
    return null;
  }

  async function apply(zip, report, client) {
    const rep = Array.isArray(report) ? report : [];
    const add = (level, message) => rep.push([level, message]);
    const wheelOption = document.getElementById('fs22-auto-wheel-swap');
    if (!wheelOption || !wheelOption.checked) {
      add('warn', 'Biblioteca de rodas: substituição automática desativada; nenhum arquivo foi adicionado. Marque a opção para ativar.');
      return { found: 0, missing: 0, copied: 0, skipped: true };
    }
    if (!client || !client.storage) {
      add('warn', 'Biblioteca de rodas: sessão indisponível; nenhuma referência foi alterada.');
      return { found: 0, missing: 0, copied: 0 };
    }

    const index = await listLibrary(client);
    const storage = { download: path => libraryRequest(client, 'download', path) };
    const zipNames = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    const documents = zipNames.filter(name => /\.(?:xml|i3d)$/i.test(name));
    const missing = [];
    const downloadErrors = [];
    const unresolved = [];
    const rootBindings = new Map(); // chave: arquivo ZIP + referência original
    const rootSources = new Map();
    const localWheelDocs = new Map();
    const localQueue = [];
    const localVisited = new Set();
    let detectedReferences = 0;

    // 1) Examina TODOS os XML/I3D do mod. Só inicia importação por referências
    // explícitas a rodas $data; outros recursos do jogo não são tratados como rodas.
    for (const documentPath of documents) {
      const content = await zip.file(documentPath).async('string');
      for (const raw of extractReferences(content)) {
        if (!isWheelRootReference(raw)) continue;
        detectedReferences++;
        const local = /\$data[s]?\/shared\/assets\/wheelChocks?\//i.test(raw)
          ? findZipAssetFile(raw, documentPath, zip)
          : findZipWheelFile(raw, documentPath, zip);
        if (local) {
          localQueue.push(local);
          rootBindings.set(documentPath.toLowerCase() + '|' + raw.toLowerCase(), { local });
          continue;
        }
        const source = choose(raw, index, documentPath);
        if (!source) {
          missing.push({ from: documentPath, ref: raw });
          continue;
        }
        rootBindings.set(documentPath.toLowerCase() + '|' + raw.toLowerCase(), { source });
        rootSources.set(source.toLowerCase(), source);
      }
    }

    // 2) Percorre rodas que já estavam dentro do ZIP e identifica suas dependências.
    while (localQueue.length) {
      const localPath = localQueue.shift();
      const key = localPath.toLowerCase();
      if (localVisited.has(key)) continue;
      localVisited.add(key);
      const file = zip.file(localPath);
      if (!file) continue;
      const content = await file.async('string');
      localWheelDocs.set(localPath, content);
      for (const raw of extractReferences(content)) {
        if (!isAssetReference(raw)) continue;
        if (/^\$data[s]?\//i.test(raw)) {
          const source = choose(raw, index, localPath);
          if (source) rootSources.set(source.toLowerCase(), source);
          else unresolved.push({ from: localPath, ref: raw });
        } else if (/\.(?:xml|i3d)$/i.test(raw)) {
          const nestedLocal = resolveZipPath(localPath, raw, zip);
          if (nestedLocal && !localVisited.has(nestedLocal.toLowerCase())) localQueue.push(nestedLocal);
        }
      }
    }

    // 3) Fila recursiva: cada XML/I3D importado é lido e todas as suas
    // dependências são resolvidas individualmente. Arquivos binários são copiados.
    const queue = [...rootSources.values()];
    const queued = new Set(queue.map(path => path.toLowerCase()));
    const copied = new Map();
    const visitedDocuments = new Set();
    while (queue.length) {
      const source = queue.shift();
      const key = source.toLowerCase();
      if (copied.has(key)) continue;
      const { data, error } = await storage.download(source);
      if (error || !data) {
        downloadErrors.push({ source, reason: error?.message || 'arquivo vazio' });
        continue;
      }
      let textContent = null;
      if (/\.(?:xml|i3d)$/i.test(source)) {
        visitedDocuments.add(key);
        textContent = await data.text();
        for (const raw of extractReferences(textContent)) {
          if (!isAssetReference(raw)) continue;
          // Referência relativa é resolvida em relação à pasta do documento da biblioteca.
          const dependency = choose(raw, index, source);
          if (dependency) {
            const depKey = dependency.toLowerCase();
            if (!copied.has(depKey) && !queued.has(depKey)) {
              queued.add(depKey);
              queue.push(dependency);
            }
          } else if (/^\$data[s]?\//i.test(raw)) {
            unresolved.push({ from: source, ref: raw });
          }
        }
      }
      copied.set(key, { source, blob: data, text: textContent });
    }

    // 4) Define os destinos somente depois de saber quais arquivos realmente foram copiados.
    const sourceToDest = new Map();
    for (const item of copied.values()) {
      const suffix = item.source.slice(ROOT.length).replace(/^\/+/, '');
      sourceToDest.set(item.source.toLowerCase(), DEST + '/' + suffix);
    }

    function findCopiedTarget(raw, from) {
      const source = choose(raw, index, from);
      return source ? sourceToDest.get(source.toLowerCase()) || null : null;
    }

    // 5) Reescreve XML/I3D importados. Cada caminho é calculado a partir da
    // pasta do arquivo que contém a referência, usando o destino real no ZIP.
    for (const item of copied.values()) {
      const destination = sourceToDest.get(item.source.toLowerCase());
      let payload = item.blob;
      if (item.text !== null) {
        const rewritten = item.text.replace(PATH_REF, raw => {
          if (isUrl(raw)) return raw;
          const target = findCopiedTarget(raw, item.source);
          return target ? relative(dir(destination), target) : raw;
        });
        payload = rewritten;
      }
      zip.file(destination, payload);
    }

    // 6) Reescreve as referências $data nos documentos originais do mod.
    // Não toca em referências locais já válidas nem em $data que não foi copiado.
    let rewrittenOriginals = 0;
    for (const documentPath of documents) {
      const original = await zip.file(documentPath).async('string');
      const rewritten = original.replace(PATH_REF, raw => {
        if (isUrl(raw) || !/^\$data[s]?\//i.test(raw)) return raw;
        const binding = rootBindings.get(documentPath.toLowerCase() + '|' + raw.toLowerCase());
        if (binding?.local) return relative(dir(documentPath), binding.local);
        const target = findCopiedTarget(raw, documentPath);
        return target ? relative(dir(documentPath), target) : raw;
      });
      if (rewritten !== original) {
        zip.file(documentPath, rewritten);
        rewrittenOriginals++;
      }
    }

    // 7) Atualiza dependências $data de rodas que já existiam localmente no ZIP.
    for (const [localPath, original] of localWheelDocs) {
      const rewritten = original.replace(PATH_REF, raw => {
        if (isUrl(raw) || !/^\$data[s]?\//i.test(raw)) return raw;
        const target = findCopiedTarget(raw, localPath);
        return target ? relative(dir(localPath), target) : raw;
      });
      if (rewritten !== original) zip.file(localPath, rewritten);
    }

    // 8) Verificação final: todos os caminhos internos gerados precisam existir no ZIP.
    const validationErrors = [];
    for (const name of Object.keys(zip.files).filter(path =>
      !zip.files[path].dir && /\.(?:xml|i3d)$/i.test(path) &&
      (path.startsWith(DEST + '/') || localWheelDocs.has(path))
    )) {
      const content = await zip.file(name).async('string');
      for (const raw of extractReferences(content)) {
        if (/^\$data[s]?\//i.test(raw) || isUrl(raw)) continue;
        if (!/\.(?:i3d\.shapes|shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|i3d|xml|gdm|gls|anim|cache|obj|mtl|bin|dat|mesh|grle|i3dcol|nav|weight|weightmap|terrain|cfg|json)$/i.test(raw)) continue;
        const resolved = resolveZipPath(name, raw, zip);
        if (!resolved) validationErrors.push({ from: name, ref: raw });
      }
    }

    const uniqueMissing = new Map();
    for (const item of [...missing, ...unresolved]) {
      uniqueMissing.set(item.from.toLowerCase() + '|' + item.ref.toLowerCase(), item);
    }
    if (!detectedReferences) {
      add('warn', 'Biblioteca de rodas: nenhum caminho de roda compatível foi encontrado nos XML/I3D do mod. Foram examinados ' + documents.length + ' documento(s).');
    } else {
      add('ok', 'Biblioteca de rodas: ' + detectedReferences + ' referência(s) detectada(s); ' +
        rootSources.size + ' arquivo(s) de origem localizados; ' + copied.size +
        ' arquivo(s) copiados para ' + DEST + '/. Foram analisados ' +
        visitedDocuments.size + ' XML/I3D da biblioteca e atualizados ' +
        rewrittenOriginals + ' documento(s) original(is).');
    }
    if (uniqueMissing.size) {
      add('warn', 'Biblioteca de rodas: ' + uniqueMissing.size +
        ' dependência(s) não tiveram correspondência segura e mantiveram o caminho original.');
    }
    if (downloadErrors.length) {
      add('warn', 'Biblioteca de rodas: falha ao baixar ' + downloadErrors.length +
        ' arquivo(s); consulte os detalhes do relatório.');
    }
    if (validationErrors.length) {
      add('warn', 'Biblioteca de rodas: ' + validationErrors.length +
        ' referência(s) internas ainda não apontam para um arquivo existente no ZIP.');
    }

    return {
      found: rootSources.size,
      missing: uniqueMissing.size,
      copied: copied.size,
      downloadErrors: downloadErrors.length,
      scannedDocuments: visitedDocuments.size,
      unresolvedDependencies: unresolved.length,
      validationErrors: validationErrors.length,
      rewrittenDocuments: rewrittenOriginals
    };
  }

  installWheelOption();
  window.FS22WheelLibrary = { apply, inspectWheelDependencies };
})();