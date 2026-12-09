/* FS22 → FS19: substituição automática e conservadora de rodas usando a biblioteca privada do Supabase. */
(function (global) {
  "use strict";

  const SUPABASE_URL = "https://piskplionlvgrthmpzai.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K";
  const LIBRARY_FN = SUPABASE_URL + "/functions/v1/fsmm-wheel-library";
  const MAX_CATALOG_ROUNDS = 24;
  const RADIUS_LIMIT = 0.16;
  const WIDTH_LIMIT = 0.32;

  let client = null;
  function getClient() {
    if (client) return client;
    if (!global.supabase || !global.supabase.createClient) throw new Error("Cliente Supabase não carregou.");
    client = global.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: global.conversorFsAuthStorage || global.localStorage,
        storageKey: "fs20-conversor-auth"
      }
    });
    return client;
  }

  async function request(body) {
    const c = getClient();
    const { data, error } = await c.auth.getSession();
    if (error) throw error;
    const token = data.session && data.session.access_token;
    if (!token) {
      const e = new Error("Entre na sua conta do Conversor FS para acessar a biblioteca privada de rodas.");
      e.code = "NO_SESSION";
      throw e;
    }
    const response = await fetch(LIBRARY_FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": "Bearer " + token },
      body: JSON.stringify(body)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const e = new Error(payload.error || "Falha ao consultar a biblioteca (" + response.status + ").");
      e.status = response.status;
      throw e;
    }
    return payload;
  }

  /* Indexação resumável: cada chamada processa um lote e o servidor guarda o progresso. */
  async function loadCatalog(report, onProgress) {
    const items = [];
    let done = false, rounds = 0, lastProcessed = -1;
    while (!done && rounds++ < MAX_CATALOG_ROUNDS) {
      const page = await request({ action: "catalog" });
      if (Array.isArray(page.items)) items.push(...page.items);
      done = page.done === true || page.cached === true;
      if (typeof page.processed === "number" && typeof page.sourceTotal === "number") {
        const msg = "Biblioteca de rodas: indexação " + page.processed + "/" + page.sourceTotal + " XMLs analisados.";
        if (report) report.push(["inf", msg]);
        if (onProgress) onProgress(msg);
        if (!done && page.processed <= lastProcessed) throw new Error("A indexação da biblioteca não avançou.");
        lastProcessed = page.processed;
      }
    }
    if (!done) throw new Error("A indexação ainda não terminou; ela continua de onde parou na próxima tentativa.");
  function fallbackMetadata(path) {
    const parts = String(path || "").split("/");
    const family = parts[4] || "";
    const lower = family.toLowerCase();
    let category = "unclassified", confidence = "low";
    if (/^(truck|lorry|lkw)$/.test(lower)) { category = "trucks"; confidence = "high"; }
    else if (lower === "atv") { category = "utility"; confidence = "high"; }
    else if (lower === "implement") { category = "implements"; confidence = "high"; }
    else if (lower === "seedhawk") { category = "seeders"; confidence = "medium"; }
    else if (/forestry/.test(lower)) { category = "forestry"; confidence = "medium"; }
    else if (/^(tm[0-9]+|sft|tri2|t404|t510|t421|agribib2?|axiobib2?|cerexbib2?|megaxbib|machxbib|cargoxbib(hf|hd)?|twinradial|aw[0-9]+|th[0-9]+|yieldbib|sk[0-9]+|fl[0-9]+|tr[0-9]+|superalltraction)$/.test(lower)) {
      category = "agricultural"; confidence = "medium";
    }
    const filename = parts[parts.length - 1] || "";
    return {
      brand: parts[3] || "unknown", family, model: filename.replace(/\.xml$/i, ""),
      category, confidence,
      compatibility_note: "Categoria inferida pelo caminho da biblioteca; não confirma sozinha compatibilidade com um veículo."
    };
  }

    const unique = new Map();
    for (const item of items) if (item && item.path && Number(item.radius) > 0 && Number(item.width) > 0) unique.set(item.path, item);
    const catalog = [...unique.values()];
    try {
      const { data, error } = await getClient().from("fs22_wheel_catalog_metadata")
        .select("path,brand,family,model,category,confidence,compatibility_note");
      if (error) throw error;
      const metadata = new Map((data || []).map(item => [item.path, item]));
      return catalog.map(item => Object.assign({}, item, metadata.get(item.path) || fallbackMetadata(item.path)));
    } catch (error) {
      if (report) report.push(["warn", "Não foi possível carregar as categorias detalhadas da biblioteca; será usada a classificação pelo caminho dos arquivos."]);
      return catalog.map(item => Object.assign({}, item, fallbackMetadata(item.path)));
    }
  }

  async function downloadLibraryFile(path) {
    const c = getClient();
    const { data, error } = await c.auth.getSession();
    if (error) throw error;
    const token = data.session && data.session.access_token;
    if (!token) {
      const e = new Error("Entre na sua conta do Conversor FS para acessar a biblioteca privada de rodas.");
      e.code = "NO_SESSION";
      throw e;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let response;
    try {
      response = await fetch(LIBRARY_FN, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": "Bearer " + token },
        body: JSON.stringify({ action: "download", path }),
        signal: controller.signal
      });
    } catch (fetchError) {
      if (fetchError && fetchError.name === "AbortError") {
        throw new Error("Tempo esgotado ao baixar dependência da biblioteca: " + path);
      }
      throw new Error("Falha de rede ao baixar dependência da biblioteca (" + path + "): " + (fetchError.message || fetchError));
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const e = new Error(payload.error || "Não foi possível baixar da biblioteca: " + path + " (" + response.status + ")");
      e.status = response.status;
      throw e;
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  function number(value) {
    const n = Number(String(value ?? "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function isTrack(wheel) {
    return /crawler|track|esteira/i.test([wheel.filename, wheel.file, wheel.xpath].join(" "));
  }

  function compare(original, candidate) {
    const r0 = number(original.radius), w0 = number(original.width);
    const r1 = number(candidate.radius), w1 = number(candidate.width);
    if (!r0 || !w0 || !r1 || !w1) return null;
    const radiusDelta = Math.abs(r1 - r0) / r0;
    const widthDelta = Math.abs(w1 - w0) / w0;
    if (radiusDelta > RADIUS_LIMIT || widthDelta > WIDTH_LIMIT) return null;
    const typePenalty = original.tireType && candidate.tire_type && original.tireType !== candidate.tire_type ? 0.025 : 0;
    return radiusDelta * 0.62 + widthDelta * 0.38 + typePenalty;
  }

  async function candidatePackage(candidate) {
    const pkg = await FS.wheels.packageFromStorage(candidate.path, downloadLibraryFile);
    const xmlPath = pkg.entry;
    const parsed = FS.wheelxml.parse(FS.pkg.decodeText(pkg.files.get(xmlPath)));
    const data = FS.wheelxml.merged(parsed, "default");
    const tireRef = data.parts.tire && data.parts.tire.filename;
    const found = tireRef ? FS.pkg.resolve(new Set(pkg.files.keys()), tireRef, ["", FS.zip.dirname(xmlPath)]) : { path: null };
    const i3dPath = found.path && pkg.files.has(found.path) && FS.zip.ext(found.path) === "i3d" ? found.path :
      (pkg.i3ds && pkg.i3ds[0]) || null;
    if (!i3dPath) throw new Error("A biblioteca não forneceu nenhum arquivo I3D para esta roda.");
    // Dependências ausentes não bloqueiam a escolha manual: todos os arquivos encontrados serão inseridos.
    return { pkg, xmlPath, i3dPath, data };
  }

  function setStatus(message, level) {
    const el = document.getElementById("wheelAutoStatus");
    if (!el) return;
    el.textContent = message;
    el.className = level || "inf";
  }

  /* ---------- regra principal: só roda ORIGINAL do jogo ($data/shared/wheels/...xml) é substituída ---------- */
  const NATIVE_RE = /^\$data\/shared\/wheels\/.+\.xml$/i;
  const clean = ref => String(ref == null ? "" : ref).trim().replace(/\\/g, "/");
  const isNativeWheel = ref => NATIVE_RE.test(clean(ref));
  /* $data/shared/wheels/a/b.xml  →  data/shared/wheels/a/b.xml (mesmo caminho dentro do bucket) */
  const nativeLibraryPath = ref => FS.zip.norm("data/" + clean(ref).slice(6));

  /* Confere cada referência dos XMLs/I3Ds que serão gravados. Corrige só a extensão de textura (.dds/.png/.ast)
     para o arquivo que realmente existe; qualquer outra falta bloqueia a substituição daquela roda. */
  function verifyOutputs(plan, workspace) {
    const known = new Set([...workspace.list(), ...plan.outputs.keys()]);
    const problems = [], fixes = [], nativeKept = [];
    const dec = FS.pkg.decodeText;
    for (const [dest, bytes] of [...plan.outputs]) {
      const ext = FS.zip.ext(dest);
      if (ext !== "xml" && ext !== "i3d") continue;
      let src;
      try { src = dec(bytes); } catch (e) { problems.push(dest + ": arquivo de texto ilegível."); continue; }
      const edits = [];
      try {
        if (ext === "xml") {
          const doc = FS.xml.parse(src);
          for (const node of doc.nodes) for (const attr of node.attrs) {
            if (!FS.pkg.REF.test(attr.value.trim())) continue;
            const r = FS.pkg.resolve(known, attr.value, ["", FS.zip.dirname(dest)]);
            if (r.status === "ok") continue;
            if (r.status === "game") { nativeKept.push(dest + " → " + attr.value); continue; }
            if (r.status === "extensao") { edits.push({ id: node.id, attr: attr.name, value: r.path }); fixes.push(dest + ": " + attr.value + " → " + r.path); continue; }
            problems.push(dest + ": referência " + r.status + " → " + attr.value);
          }
        } else {
          const i3d = FS.i3d.parse(src);
          const dir = FS.zip.dirname(dest);
          for (const f of i3d.files) {
            if (!f.filename) continue;
            const r = FS.pkg.resolve(known, f.filename, [dir]);
            if (r.status === "ok") continue;
            if (r.status === "game") { nativeKept.push(dest + " → " + f.filename); continue; }
            if (r.status === "extensao") {
              const value = FS.pkg.relative(dir, r.path);
              edits.push({ id: f.nodeId, attr: "filename", value });
              fixes.push(dest + ": " + f.filename + " → " + value);
              continue;
            }
            problems.push(dest + ": textura/arquivo " + r.status + " → " + f.filename);
          }
          const shapesRef = i3d.externalShapes || (i3d.needsExternal ? FS.zip.basename(dest) + ".shapes" : null);
          if (shapesRef) {
            const r = FS.pkg.resolve(known, shapesRef, [dir]);
            if (r.status !== "ok") problems.push(dest + ": arquivo .shapes " + r.status + " → " + shapesRef);
          }
        }
      } catch (e) { problems.push(dest + ": " + e.message); continue; }
      if (edits.length) plan.outputs.set(dest, new TextEncoder().encode(FS.xml.apply(src, edits)));
    }
    return { problems, fixes, nativeKept };
  }

  function countKinds(paths) {
    const k = { xml: 0, i3d: 0, shapes: 0, texturas: 0, outros: 0 };
    for (const p of paths) {
      const e = FS.zip.ext(p);
      if (e === "xml") k.xml++; else if (e === "i3d") k.i3d++; else if (e === "shapes") k.shapes++;
      else if (/^(dds|png|ast|jpe?g)$/.test(e)) k.texturas++; else k.outros++;
    }
    return k;
  }

  async function apply(conversion) {
    const report = conversion.report || (conversion.report = []);
    const outcome = { replaced: 0, preserved: 0, details: [] };
    if (!global.FS || !FS.zip || !FS.scanner || !FS.vehicle || !FS.xmlswap) {
      report.push(["warn", "Motor automático de rodas não carregou. O mod foi mantido sem substituição de rodas."]);
      return outcome;
    }

    setStatus("Procurando rodas originais do jogo ($data/shared/wheels) no veículo…", "inf");
    let workspace, scan;
    try {
      const bytes = await conversion.zip.generateAsync({ type: "uint8array" });
      workspace = await FS.zip.open(bytes, "FS22 convertido");
      scan = await FS.scanner.scan(workspace);
    } catch (error) {
      report.push(["warn", "Não foi possível analisar as rodas após a conversão: " + error.message]);
      return outcome;
    }

    const detected = FS.vehicle.identify(scan);
    if (!detected.length) {
      report.push(["inf", "Nenhuma configuração de roda foi identificada. Nenhuma roda foi alterada."]);
      setStatus("Nenhuma roda identificada. Nada foi alterado.", "inf");
      return outcome;
    }

    // A troca AUTOMÁTICA só pode começar quando existir uma roda XML que puxe
    // a biblioteca original do jogo ($data/shared/wheels). Rodas personalizadas
    // com arquivos dentro do próprio ZIP ficam intactas nesta etapa.
    const allXmlWheels = detected.filter(w => w.type === "xml");
    const automaticWheels = allXmlWheels.filter(w => isNativeWheel(w.filename));
    const manualOnly = automaticWheels.length === 0;
    // Sem rodas nativas: não roda o algoritmo automático. Se houver XMLs de rodas
    // personalizados, oferece a seleção manual usando um deles como ponto de entrada.
    const wheelCandidates = manualOnly ? allXmlWheels.slice(0, 1) : automaticWheels;
    const embedded = detected.filter(w => w.type !== "xml");
    outcome.preserved = detected.length - wheelCandidates.length;
    if (!allXmlWheels.length) {
      report.push(["inf", "Nenhuma configuração de roda XML foi identificada. A troca automática e a inserção manual por XML não podem ser iniciadas; geometria incorporada foi preservada."]);
      setStatus("Nenhuma roda XML identificada. Nada foi alterado.", "inf");
      return outcome;
    }
    if (embedded.length) report.push(["warn", embedded.length + " configuração(ões) com geometria incorporada no I3D foram preservadas; a inserção manual atual atua sobre rodas declaradas por XML."]);
    if (manualOnly) {
      report.push(["inf", "Nenhuma roda nativa $data/shared/wheels/ foi encontrada no veículo. A troca automática foi ignorada; escolha uma roda da biblioteca para ADICIONAR ao caminhão e aplicar a todas as configurações XML identificadas."]);
      setStatus("Sem roda nativa disponível: escolha uma roda para adicionar ao caminhão…", "inf");
    } else {
      const customCount = allXmlWheels.length - automaticWheels.length;
      if (customCount) report.push(["inf", customCount + " configuração(ões) de rodas personalizadas do próprio mod serão preservadas durante a troca automática."]);
      report.push(["inf", automaticWheels.length + " roda(s) original(is) com referência $data/shared/wheels/ serão analisadas para substituição automática. Se houver escolha manual, ela será aplicada a todas as configurações XML do veículo."]);
    }

    let catalogPromise = null;
    const getCatalog = () => catalogPromise || (catalogPromise = loadCatalog(report, m => setStatus(m, "inf")));
    const packages = new Map();   // caminho da biblioteca → Promise<pacote validado> (também guarda falhas)
    const loadPackage = path => {
      if (!packages.has(path)) packages.set(path, candidatePackage({ path }).then(v => v, e => ({ error: e })));
      return packages.get(path);
    };

    const applied = new Map();    // biblioteca|configId → newRef (reaproveita a cópia já inserida no ZIP)
    const manualChoiceCache = new Map(); // evita perguntar novamente para rodas com a mesma origem e medidas
    let manualAppliedAll = false;
    for (const wheel of wheelCandidates) {
      if (manualAppliedAll) continue;
      const label = wheel.file + " · " + wheel.xpath;
      let chosen = null, mode = null, lastError = null, noSession = false;

      // 1) Mesma roda na biblioteca: data/shared/wheels/... (o $data original, agora com os arquivos reais).
      const exactPath = !manualOnly && isNativeWheel(wheel.filename) ? nativeLibraryPath(wheel.filename) : null;
      if (manualOnly) {
        lastError = new Error("nenhuma roda original $data/ encontrada; aguardando escolha manual.");
      } else if (exactPath) {
        try {
          const pkg = await loadPackage(exactPath);
          if (pkg.error) throw pkg.error;
          chosen = { path: exactPath, selected: pkg }; mode = "mesma roda";
        } catch (error) {
          lastError = error;
          if (error.code === "NO_SESSION") noSession = true;
        }
      } else {
        lastError = new Error("roda personalizada do mod: escolha manual necessária para padronizar todas as rodas.");
      }

      // 2) Roda equivalente por medidas (só se o veículo informar raio e largura).
      if (!manualOnly && !chosen && !noSession && !(number(wheel.radius) && number(wheel.width))) {
        lastError = new Error("a roda original não existe na biblioteca (" + exactPath + ") e o veículo não informa raio/largura para buscar equivalente.");
      }
      if (!manualOnly && !chosen && !noSession && exactPath && number(wheel.radius) && number(wheel.width)) {
        try {
          const catalog = await getCatalog();
          const track = isTrack(wheel);
          const ranked = catalog.filter(c => (c.wheel_group === "crawler") === track)
            .map(c => ({ item: c, score: compare(wheel, c) })).filter(x => x.score !== null)
            .sort((a, b) => a.score - b.score);
          for (const match of ranked.slice(0, 5)) {
            const pkg = await loadPackage(match.item.path);
            if (pkg.error) { lastError = pkg.error; continue; }
            chosen = { path: match.item.path, selected: pkg, score: match.score }; mode = "compatível por medidas";
            break;
          }
          if (!chosen) lastError = new Error("a roda original não existe na biblioteca (" + exactPath + ") e nenhuma roda equivalente por raio/largura foi encontrada.");
        } catch (error) {
          lastError = error;
          if (error.code === "NO_SESSION") noSession = true;
        }
      }

      if (!chosen && !noSession && global.FS22WheelPicker && typeof global.FS22WheelPicker.choose === "function") {
        try {
          const catalog = await getCatalog();
          const manualKey = [wheel.filename, wheel.radius || "", wheel.width || "", wheel.tireType || ""].join("|");
          if (manualChoiceCache.has(manualKey)) {
            const cached = manualChoiceCache.get(manualKey);
            if (cached) { chosen = cached; mode = "seleção manual"; }
            else lastError = new Error("a escolha manual foi cancelada pelo usuário.");
          } else {
            report.push(["inf", manualOnly
              ? "ADICIONAR RODAS: escolha a categoria, marca e modelo. A roda selecionada será instalada no ZIP e vinculada às configurações de rodas do caminhão."
              : label + ": não encontramos uma roda automática válida. Escolha manualmente uma categoria, marca e modelo para substituir."]);
            const manual = await global.FS22WheelPicker.choose(Object.assign({ modName: conversion.modName || "Mod enviado", action: manualOnly ? "add" : "replace" }, wheel), catalog, async candidate => {
              const pkg = await loadPackage(candidate.path);
              if (pkg.error) throw pkg.error;
              return pkg;
            });
            manualChoiceCache.set(manualKey, manual || null);
            if (manual) { chosen = manual; mode = "seleção manual"; }
            else lastError = new Error("a escolha manual foi cancelada pelo usuário.");
          }
        } catch (error) {
          lastError = error;
          if (error.code === "NO_SESSION") noSession = true;
        }
      }

      if (!chosen) {
        outcome.preserved++;
        const why = noSession ? "é preciso entrar na conta do Conversor FS para consultar a biblioteca." : (lastError ? lastError.message : "sem roda compatível.");
        report.push(["warn", label + " (" + wheel.filename + "): NÃO houve substituição — " + why + " Roda original preservada."]);
        outcome.details.push({ wheel: label, original: wheel.filename, replaced: false, reason: why });
        continue;
      }

      try {
        const sel = chosen.selected;
        const ids = FS.wheelxml.parse(FS.pkg.decodeText(sel.pkg.files.get(sel.xmlPath))).ids;
        const configId = wheel.configId && ids.includes(wheel.configId) ? wheel.configId : "default";
        const reuseKey = chosen.path + "|" + configId;
        if (applied.has(reuseKey)) {
          const newRef = applied.get(reuseKey);
          const cfg = FS.xml.attr(scan.xmls.get(wheel.file).nodes[wheel.id], "configId");
          const edits = [{ id: wheel.id, attr: "filename", value: newRef }];
          if (cfg !== null && cfg !== configId) edits.push({ id: wheel.id, attr: "configId", value: configId });
          workspace.write(wheel.file, FS.xml.apply(await workspace.text(wheel.file), edits));
          outcome.replaced++;
          outcome.details.push({ wheel: label, original: wheel.filename, replaced: true, library: chosen.path, newRef, reused: true });
          report.push(["ok", "Roda substituída (" + mode + "): " + label + " — " + wheel.filename + " → " + newRef + " (arquivos já inseridos por outra roda igual)."]);
          continue;
        }
        const toTarget = w => ({
        file: w.file, from: w.file, id: w.id, nodeId: w.id,
        attr: "filename", ref: w.filename, xpath: w.xpath,
        type: "xml", nodeAttr: null, nodeValue: null,
        isLeft: w.isLeft, sideAssumed: w.sideAssumed, overrides: w.overrides || [],
        radius: w.radius, width: w.width, physicsId: w.physicsId, configId: w.configId
      });
      // Se a pessoa precisou escolher manualmente, a escolha dela passa a ser aplicada
      // em TODAS as rodas declaradas por XML no veículo, inclusive rodas personalizadas.
      const allXmlWheels = chosen.manual ? detected.filter(w => w.type === "xml") : [wheel];
      const targets = allXmlWheels.map(toTarget);
      const plan = await FS.xmlswap.plan(workspace, scan, {
          pkg: sel.pkg, xmlPath: sel.xmlPath, i3dPath: sel.i3dPath, configId,
          targets, nodeMap: {},
          radius: sel.data.physics.radius, width: sel.data.physics.width,
          physicsMode: mode === "mesma roda" ? "manter" : "atualizar",
          allowSubstitute: true, confirmSize: true,
          forceInsert: chosen.manual === true
        });
        if (!plan.ok) throw new Error(plan.errors.join(" "));
        const check = chosen.manual ? { problems: [], fixes: [], nativeKept: [] } : verifyOutputs(plan, workspace);
        if (check.problems.length) throw new Error("referências inconsistentes: " + check.problems.slice(0, 3).join("; "));
        await FS.xmlswap.apply(workspace, plan);
        const copied = [...plan.outputs.keys()], kinds = countKinds(copied);
        if (chosen.manual) {
          manualAppliedAll = true;
          outcome.replaced = allXmlWheels.length;
          outcome.details = outcome.details.filter(d => !d.replaced).concat(allXmlWheels.map(w => ({
            wheel: w.file + " · " + w.xpath, original: w.filename, replaced: true, manual: true,
            library: chosen.path, newRef: plan.newRef, folder: plan.folder, files: copied.length
          })));
          report.push(["ok", (manualOnly ? "Roda ADICIONADA" : "Substituição manual aplicada") + " a todas as " + allXmlWheels.length + " entradas de rodas XML do veículo: " + plan.newRef + "."]);
        } else {
          outcome.replaced++;
          outcome.details.push({ wheel: label, original: wheel.filename, replaced: true, library: chosen.path, newRef: plan.newRef, folder: plan.folder, files: copied.length });
        }
        applied.set(reuseKey, plan.newRef);
        report.push(["ok", "Roda substituída (" + mode + "): " + label + " — " + wheel.filename + " → " + plan.newRef +
          ". Arquivos copiados: " + copied.length + " (" + kinds.xml + " XML, " + kinds.i3d + " I3D, " + kinds.shapes + " shapes, " + kinds.texturas + " texturas, " + kinds.outros + " outros)."]);
        for (const f of check.fixes) report.push(["inf", "Extensão de textura ajustada: " + f]);
        for (const n of check.nativeKept) report.push(["inf", "Dependência nativa do jogo mantida como referência $data: " + n]);
        for (const w of plan.warnings || []) report.push(["inf", w]);
      } catch (error) {
        outcome.preserved++;
        report.push(["warn", label + " (" + wheel.filename + "): NÃO houve substituição — " + error.message + " Roda original preservada."]);
        outcome.details.push({ wheel: label, original: wheel.filename, replaced: false, reason: error.message });
      }
    }

    if (outcome.replaced) {
      // Confere o resultado final no ZIP: cada referência alterada precisa apontar para um arquivo existente.
      const finalScan = await FS.scanner.scan(workspace);
      const broken = finalScan.refs.filter(r => /^wheelReplacement\//.test(r.from) || /wheelReplacement\//.test(r.ref))
        .filter(r => r.status === "faltando" || r.status === "caixa");
      if (!outcome.details.some(d => d.manual)) {
        for (const b of broken) report.push(["warn", "Referência não resolvida após a substituição: " + b.from + " → " + b.ref]);
      }
      outcome.unresolved = broken.length;
      conversion.zip = await JSZip.loadAsync(await workspace.build("uint8array"));
    }
    conversion.wheelReplacement = outcome;
    setStatus("Concluído: " + outcome.replaced + " roda(s) substituída(s), " + outcome.preserved + " preservada(s). Confira o relatório.", outcome.replaced ? "ok" : "warn");
    report.push(["inf", "Substituição de rodas concluída: " + outcome.replaced + " substituída(s), " + outcome.preserved + " preservada(s)."]);
    return outcome;
  }

  /* Botão da interface: indexa a biblioteca (resumível) sem converter nada. */
  async function indexLibrary() {
    setStatus("Indexando a biblioteca de rodas…", "inf");
    try {
      const items = await loadCatalog(null, m => setStatus(m, "inf"));
      setStatus("Biblioteca indexada: " + items.length + " rodas catalogadas.", "ok");
      return items.length;
    } catch (error) {
      setStatus("Indexação não concluída: " + error.message, "warn");
      throw error;
    }
  }

  global.FS22WheelAuto = { apply, indexLibrary, _t: { isNativeWheel, nativeLibraryPath, verifyOutputs, compare } };
})(window);
