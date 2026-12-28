/* Biblioteca automática de rodas do Conversor FS22.
 *
 * Fluxo (chamado por index22.html depois de ConversionEngine.convertToFS19):
 *   1. analisa todos os XML/I3D do mod e identifica referências de rodas/componentes em $data;
 *   2. localiza cada arquivo na biblioteca do Supabase (bucket "biblioteca-rodas", raiz com as pastas de categoria);
 *   3. baixa o arquivo e, recursivamente, todas as dependências (inclusive o .i3d.shapes implícito);
 *   4. grava tudo em rodaconversorfs/ dentro do ZIP e atualiza SOMENTE os caminhos dos arquivos;
 *   5. verifica o ZIP final e gera o relatório.
 */
(function () {
  'use strict';

  const BUCKET = 'biblioteca-rodas';
  const ROOT = '';
  const DEST = 'rodaconversorfs';
  const CONCURRENCY = 6;
  const PATH_REF = /(?:\$data[s]?\/|\.\.?\/)?[^"'<>\s=]+?\.(?:i3d\.shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|astc|ast|shapes|i3d|xml|gdm|gls|anim|cache|obj|mtl|bin|dat|mesh|grle|i3dcol|nav|weight|weightmap|terrain|cfg|json|shader|glsl|cg|fx|sfx|vert|frag|vsh|fsh|hlsl|inc)/gi;
  const ASSET_EXT = /\.(?:i3d\.shapes|shapes|dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|astc|ast|i3d|xml|gdm|gls|anim|cache|obj|mtl|bin|dat|mesh|grle|i3dcol|nav|weight|weightmap|terrain|cfg|json|shader|glsl|cg|fx|sfx|vert|frag|vsh|fsh|hlsl|inc)$/i;
  const TEXTURE_EXT = /\.(?:dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp|ast|astc)$/i;
  const isOptionalTexture = path => TEXTURE_EXT.test(String(path || ''));
  // Pastas do $data que indicam roda ou componente de roda (não só "wheels").
  const WHEEL_SEGMENT = /^(?:wheels?|wheel[a-z0-9_]*|tires?|tyres?|rims?|hubs?|hubcaps?|chocks?|counterweights?)$/i;
  let cachedIndex = null;
  let cachedIndexAt = 0;
  const INDEX_TTL_MS = 30_000;

  const norm = p => String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+/, '');
  const base = p => norm(p).split('/').pop().toLowerCase();
  const dir = p => { const n = norm(p), i = n.lastIndexOf('/'); return i < 0 ? '' : n.slice(0, i); };
  const isUrl = p => /^(?:https?:|data:|file:|blob:)/i.test(String(p || '').trim());
  const unquote = raw => norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
  const isData = p => /^\$data[s]?\//i.test(String(p || ''));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function join(a, b) {
    const stack = norm(a).split('/').filter(Boolean);
    for (const part of norm(b).split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') {
        if (!stack.length) return null;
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
    if (cachedIndex && Date.now() - cachedIndexAt < INDEX_TTL_MS) return cachedIndex;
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
          const path = folder ? folder + '/' + item.name : item.name;
          if (item.id === null) await walk(path);
          else files.push(norm(path));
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
    cachedIndexAt = Date.now();
    return cachedIndex;
  }

  function choose(raw, index, sourcePath) {
    let value = norm(String(raw || '').trim().replace(/^['"]|['"]$/g, ''));
    if (!value || isUrl(value)) return null;
    value = value.replace(/^\$data[s]?\/shared\/wheels?\//i, '')
      .replace(/^\$data[s]?\//i, '').replace(/^\.\//, '');
    const directCandidates = [];
    if (/^wheels\//i.test(value)) directCandidates.push(value.replace(/^wheels\//i, ''));
    else directCandidates.push((ROOT ? ROOT + '/' : '') + value.replace(/^\/+/, ''));
    if (sourcePath) {
      // Resolve ../ relativos ao arquivo de origem, mantendo wheels/ como raiz.
      const parts = (dir(sourcePath) + '/' + value).split('/');
      const stack = [];
      for (const part of parts) {
        if (!part || part === '.') continue;
        if (part === '..') { if (stack.length > 1) stack.pop(); }
        else stack.push(part);
      }
      directCandidates.push(stack.join('/'));
    }
    directCandidates.push((ROOT ? ROOT + '/' : '') + value.replace(/^\/+/, ''));
    // A biblioteca pode guardar texturas em DDS enquanto o I3D referencia PNG (ou vice-versa).
    // Tenta primeiro o caminho exato e depois a extensão equivalente, na mesma pasta.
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

    // Caminho diferente da biblioteca: usa nome + extensão e, havendo duplicados,
    // o maior trecho de caminho coincidente. Em empate NÃO escolhe (retorna null).
    const key = base(value);
    const alternateKey = /\.png$/i.test(key) ? key.replace(/\.png$/i, '.dds')
      : /\.dds$/i.test(key) ? key.replace(/\.dds$/i, '.png') : null;
    const candidates = [
      ...(index.byBase.get(key) || []),
      ...(alternateKey ? (index.byBase.get(alternateKey) || []) : [])
    ];
    if (!candidates.length) return null;
    if (candidates.length === 1) return candidates[0];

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

    const best = scored[0], second = scored[1];
    return best.suffixScore > second.suffixScore ||
      (best.suffixScore === second.suffixScore && best.tokenScore > second.tokenScore)
      ? best.path
      : null;
  }

  function resolveZipPath(from, raw, zip) {
    const value = unquote(raw);
    if (!value || isUrl(value) || isData(value)) return null;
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
    const value = unquote(raw);
    if (!/^\$data[s]?\/shared\/wheels?\//i.test(value)) return null;
    const names = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    const wanted = wheelFileKey(value);
    const matches = names.filter(name => wheelFileKey(name) === wanted);
    if (!matches.length) return null;
    if (matches.length === 1) return matches[0];

    // Nomes repetidos: usa fabricante/modelo do caminho original como critério.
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

  function findZipAssetFile(raw, from, zip) {
    const value = unquote(raw);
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

  // Um único critério para "esta referência já existe dentro do ZIP do mod?".
  // Usado tanto no aviso inicial quanto na substituição (antes, o aviso ignorava wheelChocks locais).
  function findLocalReference(raw, from, zip) {
    return /^\$data[s]?\/shared\/wheels?\//i.test(unquote(raw))
      ? findZipWheelFile(raw, from, zip)
      : findZipAssetFile(raw, from, zip);
  }

  function isAssetReference(raw) {
    const value = unquote(raw);
    if (!value || isUrl(value)) return false;
    if (!ASSET_EXT.test(value)) return false;
    // Shaders e esquemas pertencentes ao próprio jogo não fazem parte da biblioteca de rodas.
    if (/(?:^|\/)(?:shaders?|shader_cache|shared\/xml\/schema)(?:\/|$)/i.test(value)) return false;
    return true;
  }

  // Analisa a hierarquia XML/I3D no ponto exato da referência. Isso permite reconhecer
  // referências genéricas dentro de estruturas <wheel>, <rim>, <tire> etc. sem classificar
  // todo $data como roda. A pilha também considera os atributos das tags ancestrais.
  function getTagContextAt(source, position) {
    const prefix = String(source || '').slice(0, position);
    const tokenPattern = /<!--[\s\S]*?-->|<\/?([A-Za-z_][\w:.-]*)\b[^>]*>/g;
    const stack = [];
    let token;
    while ((token = tokenPattern.exec(prefix))) {
      const full = token[0];
      if (full.startsWith('<!--')) continue;
      const tagName = String(token[1] || '').toLowerCase();
      if (!tagName) continue;
      if (/^<\//.test(full)) {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].name === tagName) { stack.length = i; break; }
        }
      } else if (!/\/\s*>$/.test(full)) {
        stack.push({ name: tagName, attrs: full.slice(tagName.length + 1, -1) });
      }
    }
    return stack.map(item => item.name + ' ' + item.attrs).join(' ');
  }

  const WHEEL_CONTEXT = /(?:^|[^a-z0-9])(?:wheels?|wheel[a-z0-9_]*|tires?|tyres?|rims?|hubs?|hubcaps?|chocks?|counterweights?)(?:$|[^a-z0-9])/i;

  function isWheelRootReference(raw, context) {
    const value = unquote(raw);
    if (!isData(value) || !isAssetReference(value)) return false;
    const pathMatch = dir(value).split('/').slice(1).some(seg => WHEEL_SEGMENT.test(seg));
    return pathMatch || WHEEL_CONTEXT.test(String(context || ''));
  }

  function isWheelReferenceInDocument(raw, source) {
    const text = String(source || '');
    const wanted = unquote(raw).toLowerCase();
    for (const match of text.matchAll(PATH_REF)) {
      const value = match[0].replace(/[),;]+$/, '');
      if (value.toLowerCase() === wanted &&
          isWheelRootReference(value, getTagContextAt(text, match.index))) return true;
    }
    return false;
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

  // Texto com todos os caminhos neutralizados: serve para provar que nada além dos caminhos mudou.
  const stripPaths = text => String(text).replace(PATH_REF, '\u0001');

  async function inspectWheelDependencies(zip) {
    const external = [];
    const names = Object.keys(zip.files).filter(name =>
      !zip.files[name].dir && /\.(?:xml|i3d)$/i.test(name)
    );
    for (const name of names) {
      const content = await zip.file(name).async('string');
      for (const raw of extractReferences(content)) {
        if (isWheelReferenceInDocument(raw, content) && !findLocalReference(raw, name, zip)) {
          external.push({ from: name, ref: raw });
        }
      }
    }
    return { hasExternal: external.length > 0, external, scanned: names.length };
  }

  async function validateCompatibility(zip, settings) {
    const config = settings || getCompatibilitySettings();
    const issues = [];
    const files = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    const docs = files.filter(name => /\.xml$/i.test(name));
    const i3dFiles = files.filter(name => /\.i3d$/i.test(name));
    const imageExt = /\.(?:dds|png|jpe?g|tga|bmp|gif|tif|tiff|webp)$/i;
    const addIssue = (kind, from, ref, detail) => issues.push({ kind, from, ref, detail });

    if (config.validateXmlDependencies && typeof DOMParser !== 'undefined') {
      for (const name of [...docs, ...i3dFiles]) {
        const content = await zip.file(name).async('string');
        const parsed = new DOMParser().parseFromString(content, 'application/xml');
        if (parsed.getElementsByTagName('parsererror').length) {
          addIssue('xml', name, '', 'XML não pôde ser interpretado; estrutura preservada.');
        }
      }
    }

    for (const name of [...docs, ...i3dFiles]) {
      const content = await zip.file(name).async('string');
      for (const raw of extractReferences(content)) {
        if (isUrl(raw) || isData(raw) || /^\$moddir\$/i.test(raw)) continue;
        const isTexture = imageExt.test(raw);
        if (isTexture && !config.verifyTextures) continue;
        if (!config.validateXmlDependencies && !(isTexture && config.verifyTextures)) continue;
        if (!resolveZipPath(name, raw, zip)) {
          addIssue(isTexture ? 'texture' : 'dependency', name, raw, 'Arquivo referenciado não encontrado dentro do ZIP.');
        }
      }
    }

    if (config.verifyI3DShapes) {
      for (const name of i3dFiles) {
        const content = await zip.file(name).async('string');
        const declaresGeometry = /<(?:Shape|Shapes|File)\b/i.test(content);
        const shapesPath = name + '.shapes';
        if (declaresGeometry && !zip.file(shapesPath)) {
          addIssue('shapes', name, shapesPath, 'Arquivo SHAPES associado não encontrado ao lado do I3D.');
        }
      }
    }

    return {
      target: 'fs19',
      scannedXml: docs.length,
      scannedI3D: i3dFiles.length,
      issues,
      valid: issues.length === 0
    };
  }

  function getCompatibilitySettings() {
    const checked = id => {
      const element = document.getElementById(id);
      return element ? element.checked : true;
    };
    return {
      target: 'fs19',
      wheelMode: 'auto',
      verifyTextures: checked('fs22-verify-textures'),
      verifyI3DShapes: checked('fs22-verify-i3d-shapes'),
      validateXmlDependencies: checked('fs22-validate-xml-dependencies')
    };
  }

  function installWheelOption() {
    const mount = () => {
      if (document.getElementById('fs22-compatibility-settings')) return;
      const button = document.getElementById('btn-select');
      if (!button) return;
      const panel = document.createElement('section');
      panel.id = 'fs22-compatibility-settings';
      panel.className = 'mt-2 rounded-2xl border border-zinc-200 bg-white p-3.5 space-y-3';
      panel.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div>
            <span class="block text-[12px] font-extrabold text-zinc-900">Compatibilidade do mod</span>
            <span class="block text-[10px] text-zinc-500 mt-0.5">Perfil independente do Conversor FS22</span>
          </div>
          <span class="rounded-lg bg-zinc-900 px-2.5 py-1 text-[10px] font-extrabold text-white">FS19</span>
        </div>
        <div class="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 border border-zinc-200 p-2.5">
          <span class="min-w-0">
            <span class="block text-[11px] font-bold text-zinc-800">Destino: Farming Simulator 19</span>
            <span class="block text-[10px] text-zinc-500">Motor FS22 → FS19 ativo</span>
          </span>
          <span class="text-[10px] font-bold text-zinc-500">AUTOMÁTICO</span>
        </div>
        <label class="flex items-start gap-2.5 cursor-pointer">
          <input id="fs22-auto-wheel-swap" type="checkbox" checked class="mt-0.5 h-4 w-4 shrink-0 accent-[#0077C8]" />
          <span><span class="block text-[11px] font-bold text-zinc-800">Adaptar rodas automaticamente</span><span class="block text-[10px] leading-relaxed text-zinc-500">Identifica rodas por TAGs, atributos e caminhos; procura componentes e dependências na biblioteca.</span></span>
        </label>
        <div class="border-t border-zinc-100 pt-2.5 space-y-2">
          <span class="block text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">Verificações ativadas</span>
          <label class="flex items-center gap-2.5 cursor-pointer text-[11px] text-zinc-700"><input id="fs22-verify-textures" type="checkbox" checked class="h-4 w-4 accent-[#0077C8]" /> Verificar texturas e referências de imagens</label>
          <label class="flex items-center gap-2.5 cursor-pointer text-[11px] text-zinc-700"><input id="fs22-verify-i3d-shapes" type="checkbox" checked class="h-4 w-4 accent-[#0077C8]" /> Verificar I3D e arquivos SHAPES</label>
          <label class="flex items-center gap-2.5 cursor-pointer text-[11px] text-zinc-700"><input id="fs22-validate-xml-dependencies" type="checkbox" checked class="h-4 w-4 accent-[#0077C8]" /> Validar XML e dependências do ZIP</label>
        </div>
        <p class="text-[10px] leading-relaxed text-zinc-500">As verificações geram avisos e relatório. Referências de nós node="0&gt;..." são preservadas; recursos $data que não forem rodas não serão substituídos pela biblioteca.</p>`;
      button.insertAdjacentElement('afterend', panel);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else mount();
  }


  // Audita os vínculos de nós dos componentes de roda depois da substituição.
  // Não reescreve nenhum atributo: apenas verifica referências e registra pendências.
  async function validateWheelNodeBindings(zip) {
    const issues = [];
    const files = Object.keys(zip.files).filter(path => !zip.files[path].dir);
    const xmlFiles = files.filter(path => /\.xml$/i.test(path));
    const i3dFiles = files.filter(path => /\.i3d$/i.test(path));
    const nodeIdCache = new Map();
    const getNodeIds = async path => {
      const key = path.toLowerCase();
      if (nodeIdCache.has(key)) return nodeIdCache.get(key);
      const file = zip.file(path);
      if (!file) return null;
      const content = await file.async('string');
      const ids = new Set([...content.matchAll(/\bnodeId\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]));
      nodeIdCache.set(key, ids);
      return ids;
    };
    const findI3D = (from, raw) => {
      const value = unquote(raw);
      if (!value || !/\.i3d$/i.test(value)) return null;
      const direct = resolveZipPath(from, value, zip);
      if (direct) return direct;
      const matches = i3dFiles.filter(path => base(path) === base(value));
      return matches.length === 1 ? matches[0] : null;
    };

    for (const xmlPath of xmlFiles) {
      const content = await zip.file(xmlPath).async('string');
      const tokens = /<([A-Za-z_][\w:.-]*)\b([^>]*)>/g;
      let match;
      while ((match = tokens.exec(content))) {
        const tag = match[1].toLowerCase();
        const attrsText = match[2];
        const context = getTagContextAt(content, match.index);
        const componentContext = /(?:hub|rim|tire|tyre|wheel)/i.test(tag + ' ' + context + ' ' + attrsText);
        if (!componentContext) continue;

        const attrs = {};
        for (const attr of attrsText.matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/g)) {
          attrs[attr[1].toLowerCase()] = attr[3];
        }
        const filename = attrs.filename || attrs.file || attrs.i3d;
        const componentI3D = filename ? findI3D(xmlPath, filename) : null;
        const componentNodeIds = componentI3D ? await getNodeIds(componentI3D) : null;
        if (filename && /\.i3d$/i.test(filename) && !componentI3D) {
          issues.push({ kind: 'component-file', from: xmlPath, ref: filename, detail: 'I3D do componente não foi localizado no ZIP.' });
        }

        for (const [attrName, rawValue] of Object.entries(attrs)) {
          if (!/^(?:node(?:left|right)?|linknode|repr|drivenode|steeringnode|suspensionnode|hubnode|rimnode|tirenode)$/i.test(attrName)) continue;
          const value = String(rawValue || '').trim();
          if (!value) {
            issues.push({ kind: 'empty-node', from: xmlPath, ref: attrName, detail: 'Atributo de nó está vazio.' });
            continue;
          }
          if (/^\d+$/.test(value) && componentNodeIds && !componentNodeIds.has(value)) {
            issues.push({ kind: 'node-id', from: xmlPath, ref: value, detail: 'nodeId não existe no I3D associado: ' + componentI3D });
          } else if (/^\d+>/.test(value) && !/^\d+>(?:\d+(?:\|\d+)*)?$/.test(value)) {
            issues.push({ kind: 'node-path', from: xmlPath, ref: value, detail: 'Caminho de nó possui formato inválido.' });
          }
        }
      }
    }
    return { issues, scannedXml: xmlFiles.length, scannedI3D: i3dFiles.length };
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
      let inspection = { external: [] };
      try { inspection = await inspectWheelDependencies(zip); } catch (_) {}
      add('warn', 'Biblioteca de rodas indisponível: nenhum componente foi incorporado. O download continuará liberado, mas as referências externas de rodas precisam ser conferidas.');
      if (inspection.external.length) {
        add('warn', 'Referências estruturais de rodas ainda externas: ' +
          inspection.external.slice(0, 12).map(item => item.ref + ' (em ' + item.from + ')').join('; ') +
          (inspection.external.length > 12 ? '; e mais ' + (inspection.external.length - 12) : ''));
      }
      return { found: 0, missing: inspection.external.length, requiredMissing: inspection.external.length, copied: 0, downloadable: true, complete: false };
    }

    const index = await listLibrary(client);
    const storage = client.storage.from(BUCKET);
    const zipNames = Object.keys(zip.files).filter(name => !zip.files[name].dir);
    const documents = zipNames.filter(name => /\.(?:xml|i3d)$/i.test(name));
    const missing = [];
    const downloadErrors = [];
    const originalNodeAttributes = new Map();
    for (const documentPath of documents) {
      const originalText = await zip.file(documentPath).async('string');
      originalNodeAttributes.set(documentPath, [...originalText.matchAll(/\bnode\s*=\s*(["'])(.*?)\1/gi)].map(match => match[2]));
    }
    const unresolved = [];
    const rootBindings = new Map();   // "documento|referência" -> { source } | { local }
    const depBindings = new Map();    // dependências $data de rodas que já estavam no ZIP
    const rootSources = new Map();    // origens na biblioteca (chave minúscula -> caminho)
    const bindingSources = new Set(); // origens pedidas diretamente pelo mod
    const localWheelDocs = new Map();
    const localQueue = [];
    const localVisited = new Set();
    let detectedReferences = 0;   // ocorrências (cada tag conta, mesmo repetindo o arquivo)
    let localReferences = 0;
    let libraryOccurrences = 0;

    // 1) Examina TODOS os XML/I3D do mod (qualquer tag, qualquer atributo).
    // Só importa referências $data de rodas/componentes; o resto do jogo não é tocado.
    for (const documentPath of documents) {
      const content = await zip.file(documentPath).async('string');
      for (const raw of extractReferences(content)) {
        if (!isWheelReferenceInDocument(raw, content)) continue;
        const occurrences = Math.max(1, content.split(raw).length - 1);
        detectedReferences += occurrences;
        const bindingKey = documentPath.toLowerCase() + '|' + raw.toLowerCase();
        const local = findLocalReference(raw, documentPath, zip);
        if (local) {
          localReferences += occurrences;
          localQueue.push(local);
          rootBindings.set(bindingKey, { local });
          continue;
        }
        const source = choose(raw, index, documentPath);
        if (!source) {
          missing.push({ from: documentPath, ref: raw });
          continue;
        }
        rootBindings.set(bindingKey, { source });
        libraryOccurrences += occurrences;
        rootSources.set(source.toLowerCase(), source);
        bindingSources.add(source.toLowerCase());
      }
    }

    // 2) Rodas que já estavam no ZIP: procura as dependências delas que ainda apontam para $data.
    while (localQueue.length) {
      const localPath = localQueue.shift();
      const key = localPath.toLowerCase();
      if (localVisited.has(key)) continue;
      localVisited.add(key);
      const file = zip.file(localPath);
      if (!file || !/\.(?:xml|i3d)$/i.test(localPath)) continue;
      const content = await file.async('string');
      localWheelDocs.set(localPath, content);
      for (const raw of extractReferences(content)) {
        if (!isAssetReference(raw)) continue;
        if (isData(raw)) {
          // Só importar dependências externas pertencentes à família de rodas.
          // Shaders, materiais e recursos gerais do jogo continuam sendo $data.
          if (!isWheelReferenceInDocument(raw, content)) continue;
          const source = choose(raw, index, localPath);
          if (source) {
            depBindings.set(localPath.toLowerCase() + '|' + raw.toLowerCase(), source);
            rootSources.set(source.toLowerCase(), source);
          } else unresolved.push({ from: localPath, ref: raw });
        } else if (/\.(?:xml|i3d)$/i.test(raw)) {
          const nestedLocal = resolveZipPath(localPath, raw, zip);
          if (nestedLocal && !localVisited.has(nestedLocal.toLowerCase())) localQueue.push(nestedLocal);
          else if (!nestedLocal) unresolved.push({ from: localPath, ref: raw });
        } else if (isOptionalTexture(raw) && !findZipAssetFile(raw, localPath, zip)) {
          unresolved.push({ from: localPath, ref: raw });
        }
      }
    }

    // 3) Fila recursiva com downloads em paralelo. Cada XML/I3D baixado é lido e todas as
    // dependências são resolvidas; o .i3d.shapes (referenciado só implicitamente) também vem junto.
    const queue = [...rootSources.values()];
    const queued = new Set(queue.map(path => path.toLowerCase()));
    const copied = new Map();
    const visitedDocuments = new Set();
    let inflight = 0;

    const enqueue = path => {
      const key = path.toLowerCase();
      if (copied.has(key) || queued.has(key)) return;
      queued.add(key);
      queue.push(path);
    };

    async function processSource(source) {
      const key = source.toLowerCase();
      if (copied.has(key)) return;
      let data = null, error = null;
      try {
        ({ data, error } = await storage.download(source));
      } catch (e) { error = e; }
      if (error || !data) {
        downloadErrors.push({ source, reason: (error && error.message) || 'arquivo vazio' });
        return;
      }
      let textContent = null;
      if (/\.(?:xml|i3d)$/i.test(source)) {
        visitedDocuments.add(key);
        textContent = await data.text();
        for (const raw of extractReferences(textContent)) {
          if (!isAssetReference(raw)) continue;
          // Referências $data fora da família de rodas pertencem ao jogo e não
          // devem ser resolvidas pelo catálogo local da biblioteca.
          if (isData(raw) && !isWheelReferenceInDocument(raw, textContent)) continue;
          const dependency = choose(raw, index, source);
          if (dependency) enqueue(dependency);
          else unresolved.push({ from: source, ref: raw });
        }
        if (/\.i3d$/i.test(source)) {
          const shapesPath = source + '.shapes';
          const shapes = index.byLower.get(shapesPath.toLowerCase());
          if (shapes) enqueue(shapes);
          else unresolved.push({ from: source, ref: shapesPath });
        }
      }
      copied.set(key, { source, blob: data, text: textContent });
    }

    async function worker() {
      while (true) {
        const source = queue.shift();
        if (source === undefined) {
          if (inflight === 0) return;
          await sleep(5);
          continue;
        }
        inflight++;
        try { await processSource(source); }
        catch (e) { downloadErrors.push({ source, reason: (e && e.message) || 'erro ao processar' }); }
        finally { inflight--; }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    // 4) Destinos, só depois de saber o que foi realmente copiado. Estrutura de pastas preservada.
    const sourceToDest = new Map();
    for (const item of copied.values()) {
      const suffix = item.source.slice(ROOT.length).replace(/^\/+/, '');
      sourceToDest.set(item.source.toLowerCase(), DEST + '/' + suffix);
    }

    function findCopiedTarget(raw, from) {
      const source = choose(raw, index, from);
      return source ? sourceToDest.get(source.toLowerCase()) || null : null;
    }

    const integrityErrors = [];
    const staleRefs = [];
    const rewriteChecks = [];
    let rewrittenLibraryDocs = 0;

    // 5) Reescreve os XML/I3D importados: só os caminhos, relativos à pasta de cada arquivo.
    for (const item of copied.values()) {
      const destination = sourceToDest.get(item.source.toLowerCase());
      let payload = item.blob;
      if (item.text !== null) {
        const rewritten = item.text.replace(PATH_REF, (raw, offset) => {
          if (isUrl(raw)) return raw;
          if (isData(raw) && !isWheelRootReference(raw, getTagContextAt(item.text, offset))) return raw;
          const target = findCopiedTarget(raw, item.source);
          return target ? norm(target) : raw;
        });
        if (stripPaths(rewritten) !== stripPaths(item.text)) {
          integrityErrors.push({ from: destination, ref: 'conteúdo além dos caminhos foi alterado' });
        }
        if (rewritten !== item.text) rewrittenLibraryDocs++;
        payload = rewritten;
      }
      zip.file(destination, payload);
    }

    // 6) Reescreve as referências $data dos documentos do mod, ocorrência por ocorrência.
    // Cada tag mantém seus próprios color/scale/isInverted etc.: só o caminho é trocado.
    let rewrittenOriginals = 0;
    for (const documentPath of documents) {
      const original = await zip.file(documentPath).async('string');
      const rewritten = original.replace(PATH_REF, (raw, offset) => {
        if (isUrl(raw) || !isData(raw) || !isWheelRootReference(raw, getTagContextAt(original, offset))) return raw;
        const binding = rootBindings.get(documentPath.toLowerCase() + '|' + raw.toLowerCase());
        if (!binding) return raw;
        let target = null;
        if (binding.local) target = binding.local;
        else if (binding.source) target = sourceToDest.get(binding.source.toLowerCase()) || null;
        if (!target) { staleRefs.push({ from: documentPath, ref: raw }); return raw; }
        rewriteChecks.push({ from: documentPath, target });
        return norm(target);
      });
      if (rewritten !== original) {
        if (stripPaths(rewritten) !== stripPaths(original)) {
          integrityErrors.push({ from: documentPath, ref: 'conteúdo além dos caminhos foi alterado' });
        }
        zip.file(documentPath, rewritten);
        rewrittenOriginals++;
      }
    }

    // 7) Dependências $data de rodas que já existiam localmente no ZIP.
    for (const [localPath, original] of localWheelDocs) {
      const rewritten = original.replace(PATH_REF, (raw, offset) => {
        if (isUrl(raw) || !isData(raw) || !isWheelRootReference(raw, getTagContextAt(original, offset))) return raw;
        const source = depBindings.get(localPath.toLowerCase() + '|' + raw.toLowerCase());
        const target = source ? sourceToDest.get(source.toLowerCase()) : null;
        if (!target) return raw;
        rewriteChecks.push({ from: localPath, target });
        return norm(target);
      });
      if (rewritten !== original) {
        if (stripPaths(rewritten) !== stripPaths(original)) {
          integrityErrors.push({ from: localPath, ref: 'conteúdo além dos caminhos foi alterado' });
        }
        zip.file(localPath, rewritten);
        rewrittenLibraryDocs++;
      }
    }

    // Confere os vínculos de nós de Hub, aro e pneu sem modificar seus valores.
    const wheelNodeAudit = await validateWheelNodeBindings(zip);

    // Confere explicitamente que nenhum atributo node="0>..." foi alterado.
    const nodeIntegrityErrors = [];
    for (const [documentPath, originalNodes] of originalNodeAttributes) {
      const finalFile = zip.file(documentPath);
      if (!finalFile) { nodeIntegrityErrors.push(documentPath); continue; }
      const finalText = await finalFile.async('string');
      const finalNodes = [...finalText.matchAll(/\bnode\s*=\s*(["'])(.*?)\1/gi)].map(match => match[2]);
      if (JSON.stringify(originalNodes) !== JSON.stringify(finalNodes)) nodeIntegrityErrors.push(documentPath);
    }

    // 8) Segunda análise, lendo o ZIP final: todo destino gravado existe e todo caminho
    // relativo dos arquivos importados aponta para um arquivo presente.
    const validationErrors = [];
    for (const check of rewriteChecks) {
      if (!zip.file(check.target)) validationErrors.push({ from: check.from, ref: check.target });
    }
    const finalDocs = Object.keys(zip.files).filter(path =>
      !zip.files[path].dir && /\.(?:xml|i3d)$/i.test(path) &&
      (path.startsWith(DEST + '/') || localWheelDocs.has(path))
    );
    for (const name of finalDocs) {
      const content = await zip.file(name).async('string');
      for (const raw of extractReferences(content)) {
        if (isData(raw) || isUrl(raw) || !ASSET_EXT.test(raw)) continue;
        if (!resolveZipPath(name, raw, zip)) validationErrors.push({ from: name, ref: raw });
      }
    }

    // Raio real das rodas incorporadas: usado pelo motor para recalcular a transmissão.
    let wheelRadius = 0;
    for (const name of Object.keys(zip.files)) {
      if (zip.files[name].dir || !/\.xml$/i.test(name)) continue;
      const normalized = norm(name);
      if (!normalized.toLowerCase().startsWith((DEST + '/').toLowerCase())) continue;
      const xml = await zip.file(name).async('string');
      for (const match of xml.matchAll(/<(?:physics|wheel)\b[^>]*\bradius=["']([0-9]+(?:\.[0-9]+)?)["']/gi)) {
        const value = Number(match[1]);
        if (Number.isFinite(value) && value > wheelRadius && value < 5) wheelRadius = value;
      }
    }

    // ---------- relatório ----------
    const uniqueMissing = new Map();
    const optionalMissingTextures = new Map();
    for (const item of [...missing, ...unresolved]) {
      const target = isOptionalTexture(item.ref) ? optionalMissingTextures : uniqueMissing;
      target.set(item.from.toLowerCase() + '|' + item.ref.toLowerCase(), item);
    }
    const requiredDownloadErrors = downloadErrors.filter(item => !isOptionalTexture(item.source));
    const optionalDownloadErrors = downloadErrors.filter(item => isOptionalTexture(item.source));
    const requiredValidationErrors = validationErrors.filter(item => !isOptionalTexture(item.ref));
    const optionalValidationErrors = validationErrors.filter(item => isOptionalTexture(item.ref));
    const requiredStaleRefs = staleRefs.filter(item => !isOptionalTexture(item.ref));
    const optionalStaleRefs = staleRefs.filter(item => isOptionalTexture(item.ref));
    const reused = Math.max(0, libraryOccurrences - bindingSources.size);
    let componentsCopied = 0;
    for (const key of copied.keys()) if (bindingSources.has(key)) componentsCopied++;
    const dependenciesCopied = copied.size - componentsCopied;
    const pending = uniqueMissing.size + requiredDownloadErrors.length + requiredValidationErrors.length +
      integrityErrors.length + requiredStaleRefs.length + nodeIntegrityErrors.length + wheelNodeAudit.issues.length;

    // O motor avisa "referência(s) de roda em $data" antes desta etapa; o relatório abaixo o substitui.
    for (let i = rep.length - 1; i >= 0; i--) {
      if (Array.isArray(rep[i]) && /referência\(s\) de roda encontrada\(s\) em \$data/i.test(String(rep[i][1]))) rep.splice(i, 1);
    }

    const listItems = (items, fmt, limit = 8) => {
      const lines = items.slice(0, limit).map(fmt);
      if (items.length > limit) lines.push('... e mais ' + (items.length - limit));
      return lines.join('; ');
    };

    if (!detectedReferences && !localWheelDocs.size) {
      add('warn', 'Biblioteca de rodas: nenhuma referência de roda/componente em $data foi encontrada nos ' + documents.length + ' XML/I3D analisados. Nada foi adicionado.');
    } else {
      add(pending ? 'warn' : 'ok',
        (pending ? 'SUBSTITUIÇÃO AUTOMÁTICA CONCLUÍDA COM ARQUIVOS ESTRUTURAIS PENDENTES' :
          (optionalMissingTextures.size || optionalDownloadErrors.length || optionalValidationErrors.length || optionalStaleRefs.length
            ? 'SUBSTITUIÇÃO CONCLUÍDA; HÁ TEXTURAS OPCIONAIS AUSENTES' : 'SUBSTITUIÇÃO AUTOMÁTICA CONCLUÍDA')) +
        ': ' + detectedReferences + ' referência(s) identificada(s); ' +
        rootSources.size + ' componente(s) localizado(s) na biblioteca; ' +
        copied.size + ' arquivo(s) adicionado(s) a ' + DEST + '/ (' + componentsCopied + ' componente(s) + ' +
        dependenciesCopied + ' dependência(s)); ' +
        (rewrittenOriginals + rewrittenLibraryDocs) + ' documento(s) atualizado(s) (' +
        rewrittenOriginals + ' do mod, ' + rewrittenLibraryDocs + ' da biblioteca); ' +
        reused + ' referência(s) repetida(s) reaproveitada(s); ' +
        localReferences + ' já presente(s) no ZIP; ' +
        uniqueMissing.size + ' arquivo(s) estrutural(is) sem correspondência segura; ' +
        optionalMissingTextures.size + ' textura(s) opcional(is) ausente(s); ' +
        (requiredDownloadErrors.length + requiredValidationErrors.length + integrityErrors.length + requiredStaleRefs.length) + ' erro(s) estrutural(is).');
    }
    if (uniqueMissing.size) {
      add('warn', 'Biblioteca de rodas: sem correspondência segura (caminho original mantido): ' +
        listItems([...uniqueMissing.values()], i => i.ref + ' (em ' + i.from + ')'));
    }
    if (requiredDownloadErrors.length) {
      add('warn', 'Biblioteca de rodas: falha ao baixar ' + requiredDownloadErrors.length + ' arquivo(s) estrutural(is) obrigatório(s): ' +
        listItems(requiredDownloadErrors, i => i.source + ' [' + i.reason + ']'));
    }
    if (optionalDownloadErrors.length) {
      add('warn', 'Texturas opcionais não baixadas (o download do mod continua liberado): ' +
        listItems(optionalDownloadErrors, i => i.source + ' [' + i.reason + ']'));
    }
    if (requiredStaleRefs.length) {
      add('warn', 'Referências estruturais de rodas que permaneceram sem substituição: ' +
        listItems(requiredStaleRefs, i => i.ref + ' (em ' + i.from + ')'));
    }
    if (optionalStaleRefs.length) {
      add('warn', 'Referências de texturas opcionais que permaneceram sem substituição: ' +
        listItems(optionalStaleRefs, i => i.ref + ' (em ' + i.from + ')'));
    }
    if (requiredValidationErrors.length) {
      add('warn', 'Arquivos estruturais citados e ausentes no ZIP: ' +
        listItems(requiredValidationErrors, i => i.ref + ' (em ' + i.from + ')'));
    }
    if (optionalValidationErrors.length) {
      add('warn', 'Texturas citadas e ausentes no ZIP (opcionais): ' +
        listItems(optionalValidationErrors, i => i.ref + ' (em ' + i.from + ')'));
    }
    if (optionalMissingTextures.size) {
      add('warn', 'A biblioteca não possui todas as texturas. O pacote pode ser baixado, mas algumas rodas poderão aparecer sem textura: ' +
        listItems([...optionalMissingTextures.values()], i => i.ref + ' (dependência de ' + i.from + ')'));
    }
    if (integrityErrors.length) {
      add('err', 'Biblioteca de rodas: ' + integrityErrors.length + ' documento(s) com alteração além dos caminhos: ' +
        listItems(integrityErrors, i => i.from));
    }
    if (wheelNodeAudit.issues.length) {
      add('warn', 'Verificação de nós de Hub/aro/pneu: ' + wheelNodeAudit.issues.length + ' pendência(s): ' +
        listItems(wheelNodeAudit.issues, i => i.kind + ' — ' + i.ref + ' (' + i.from + '): ' + i.detail));
    } else {
      add('ok', 'Verificação de nós de Hub/aro/pneu: ' + wheelNodeAudit.scannedXml +
        ' XML(s) analisados; nenhum atributo de nó vazio, nodeId inválido ou caminho malformado foi encontrado.');
    }
    if (nodeIntegrityErrors.length) {
      add('err', 'Proteção de nós: valores node="0>..." foram alterados em ' + nodeIntegrityErrors.length + ' documento(s): ' +
        listItems(nodeIntegrityErrors, i => i));
    }

    return {
      detected: detectedReferences,
      found: rootSources.size,
      missing: uniqueMissing.size,
      missingTextures: optionalMissingTextures.size + optionalDownloadErrors.length + optionalValidationErrors.length + optionalStaleRefs.length,
      requiredMissing: uniqueMissing.size,
      downloadable: true,
      copied: copied.size,
      componentsCopied,
      dependenciesCopied,
      reusedReferences: reused,
      downloadErrors: downloadErrors.length,
      scannedDocuments: visitedDocuments.size,
      unresolvedDependencies: unresolved.length,
      validationErrors: validationErrors.length,
      integrityErrors: integrityErrors.length,
      nodeIntegrityErrors: nodeIntegrityErrors.length,
      wheelNodeIssues: wheelNodeAudit.issues.length,
      rewrittenDocuments: rewrittenOriginals + rewrittenLibraryDocs,
      complete: pending === 0,
      wheelRadius
    };
  }

  installWheelOption();
  window.FS22WheelLibrary = { apply, inspectWheelDependencies, validateCompatibility, getCompatibilitySettings };
})();
