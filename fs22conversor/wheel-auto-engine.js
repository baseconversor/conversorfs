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
    if (!token) throw new Error("Entre na sua conta do Conversor FS para acessar a biblioteca privada de rodas.");
    const response = await fetch(LIBRARY_FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": "Bearer " + token },
      body: JSON.stringify(body)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Falha ao consultar a biblioteca (" + response.status + ").");
    return payload;
  }

  async function loadCatalog(report) {
    const items = [];
    let done = false, rounds = 0;
    while (!done && rounds++ < MAX_CATALOG_ROUNDS) {
      const page = await request({ action: "catalog" });
      if (Array.isArray(page.items)) items.push(...page.items);
      done = page.done === true;
      if (page.cached) done = true;
      if (typeof page.processed === "number" && typeof page.sourceTotal === "number") {
        report.push(["inf", "Biblioteca de rodas: indexação " + page.processed + "/" + page.sourceTotal + " XMLs analisados."]);
      }
      if (!page.cached && !page.done && !page.items?.length && !page.processed) {
        throw new Error("A indexação da biblioteca não avançou.");
      }
    }
    if (!done) throw new Error("A biblioteca é muito grande para indexar nesta sessão. Tente novamente.");
    const unique = new Map();
    for (const item of items) if (item && item.path && Number(item.radius) > 0 && Number(item.width) > 0) unique.set(item.path, item);
    return [...unique.values()];
  }

  async function downloadLibraryFile(path) {
    const signed = await request({ action: "signed-url", path });
    const response = await fetch(signed.signedUrl);
    if (!response.ok) throw new Error("Não foi possível baixar dependência da roda: " + path);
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
    if (pkg.missing?.length) {
      const first = pkg.missing[0];
      throw new Error("O pacote da roda tem " + pkg.missing.length +
        " dependência(s) ausente(s), por exemplo " + first.expected +
        " (referência em " + first.from + "). A substituição foi cancelada para não gerar um ZIP incompleto.");
    }
    const tireRef = data.parts.tire && data.parts.tire.filename;
    if (!tireRef) throw new Error("XML da roda não declara <tire filename>.");
    const found = FS.pkg.resolve(new Set(pkg.files.keys()), tireRef, ["", FS.zip.dirname(xmlPath)]);
    if (!found.path || !pkg.files.has(found.path) || FS.zip.ext(found.path) !== "i3d") {
      throw new Error("I3D do pneu não foi encontrado dentro do pacote da biblioteca.");
    }
    return { pkg, xmlPath, i3dPath: found.path, data };
  }

  function setStatus(message, level) {
    const el = document.getElementById("wheelAutoStatus");
    if (!el) return;
    el.textContent = message;
    el.className = level || "inf";
  }

  async function apply(conversion) {
    const report = conversion.report || (conversion.report = []);
    if (!global.FS || !FS.zip || !FS.scanner || !FS.vehicle || !FS.xmlswap) {
      report.push(["warn", "Motor automático de rodas não carregou. O mod foi mantido sem substituição de rodas."]);
      return { replaced: 0, skipped: 0 };
    }

    setStatus("Identificando as rodas do veículo e consultando a biblioteca FS19…", "inf");
    report.push(["inf", "Iniciando identificação automática de rodas e consulta à biblioteca FS19…"]);
    let catalog;
    try {
      catalog = await loadCatalog(report);
    } catch (error) {
      setStatus("Biblioteca indisponível. As rodas originais foram preservadas. " + error.message, "warn");
      report.push(["warn", "Biblioteca de rodas indisponível: " + error.message + " O mod foi mantido sem substituir as rodas."]);
      return { replaced: 0, skipped: 0 };
    }
    if (!catalog.length) {
      report.push(["warn", "A biblioteca não retornou rodas com medidas válidas. Nenhuma roda foi alterada."]);
      return { replaced: 0, skipped: 0 };
    }

    let workspace, scan;
    try {
      const bytes = await conversion.zip.generateAsync({ type: "uint8array" });
      workspace = await FS.zip.open(bytes, "FS22 convertido");
      scan = await FS.scanner.scan(workspace);
    } catch (error) {
      report.push(["warn", "Não foi possível analisar as rodas após a conversão: " + error.message]);
      return { replaced: 0, skipped: 0 };
    }

    const detected = FS.vehicle.identify(scan);

    // Em muitos mods FS22, o <wheel> do veículo só aponta para um XML externo.
    // As medidas reais ficam nesse XML, não no XML principal do veículo.
    for (const wheel of detected) {
      if (wheel.type !== "xml" || !wheel.filename) continue;
      const ref = scan.refs.find(item => item.from === wheel.file &&
        String(item.ref).trim() === String(wheel.filename).trim() && item.path && workspace.has(item.path));
      if (!ref) continue;
      try {
        const external = FS.wheelxml.parse(await workspace.text(ref.path));
        const configId = wheel.configId && external.ids.includes(wheel.configId) ? wheel.configId : "default";
        const data = FS.wheelxml.merged(external, configId);
        wheel.radius = number(wheel.radius) ? wheel.radius : data.physics.radius;
        wheel.width = number(wheel.width) ? wheel.width : data.physics.width;
        wheel.tireType = data.physics.tireType || data.parts.tire?.tireType || data.parts.tire?.type || null;
        wheel.externalXml = true;
        wheel.externalXmlPath = ref.path;
        wheel.externalConfigId = configId;
      } catch (error) {
        report.push(["warn", wheel.file + " · " + wheel.xpath +
          ": não foi possível ler as medidas do XML externo " + ref.path + ". " + error.message]);
      }
    }
    const eligible = detected.filter(w => w.type === "xml" && w.filename && number(w.radius) && number(w.width));
    const unsupported = detected.filter(w => !eligible.includes(w));
    let replaced = 0, skipped = unsupported.length;
    const oldRoots = new Set();
    if (!detected.length) {
      report.push(["warn", "Nenhuma configuração de roda foi identificada automaticamente nos XMLs do veículo."]);
      return { replaced: 0, skipped: 0 };
    }
    if (unsupported.length) report.push(["warn", unsupported.length + " configuração(ões) de roda não usam XML externo compatível; foram preservadas sem alteração."]);

    for (const wheel of eligible) {
      const track = isTrack(wheel);
      const pool = catalog.filter(c => (c.wheel_group === "crawler") === track);
      const ranked = pool.map(c => ({ item: c, score: compare(wheel, c) }))
        .filter(x => x.score !== null)
        .sort((a, b) => a.score - b.score);
      if (!ranked.length) {
        skipped++;
        report.push(["warn", wheel.file + " · " + wheel.xpath + ": nenhuma roda FS19 dentro da faixa de compatibilidade (raio/largura). Roda original preservada."]);
        continue;
      }

      const oldReference = scan.refs.find(ref => ref.from === wheel.file &&
        String(ref.ref).trim() === String(wheel.filename).trim() && ref.path && workspace.has(ref.path));
      if (oldReference) oldRoots.add(oldReference.path);

      let done = false, lastError = null;
      for (const match of ranked.slice(0, 5)) {
        try {
          const selected = await candidatePackage(match.item);
          const target = {
            file: wheel.file, from: wheel.file, id: wheel.id, nodeId: wheel.id,
            attr: "filename", ref: wheel.filename, xpath: wheel.xpath,
            type: "xml", nodeAttr: null, nodeValue: null,
            isLeft: wheel.isLeft, overrides: wheel.overrides || [],
            radius: wheel.radius, width: wheel.width, physicsId: wheel.physicsId,
            externalXml: wheel.externalXml === true, externalXmlPath: wheel.externalXmlPath || null
          };
          const plan = await FS.xmlswap.plan(workspace, scan, {
            pkg: selected.pkg,
            xmlPath: selected.xmlPath,
            i3dPath: selected.i3dPath,
            configId: "default",
            targets: [target],
            nodeMap: {},
            radius: selected.data.physics.radius,
            width: selected.data.physics.width,
            physicsMode: "atualizar",
            allowSubstitute: true,
            confirmSize: true
          });
          if (!plan.ok) throw new Error(plan.errors.join(" "));
          await FS.xmlswap.apply(workspace, plan);
          replaced++;
          report.push(["ok", "Roda substituída automaticamente: " + wheel.file + " · " + wheel.xpath + " → " + match.item.path +
            " (compatibilidade dimensional " + Math.max(0, 100 - Math.round(match.score * 100)) + "%)."]);
          for (const warning of plan.warnings || []) report.push(["warn", warning]);
          done = true;
          break;
        } catch (error) {
          lastError = error;
        }
      }
      if (!done) {
        skipped++;
        report.push(["warn", wheel.file + " · " + wheel.xpath + ": não foi possível aplicar uma substituição segura. " +
          (lastError ? lastError.message : "Nenhuma candidata válida.") + " A roda original foi preservada."]);
      }
    }

    if (replaced) {
      const finalScan = await FS.scanner.scan(workspace);
      const finalBytes = await workspace.build("uint8array");
      const finalZip = await JSZip.loadAsync(finalBytes);
      let removed = 0;
      for (const root of oldRoots) {
        const closure = new Set([root]), queue = [root];
        while (queue.length) {
          const current = queue.shift();
          for (const ref of scan.refs) {
            if (ref.from !== current || !ref.path || !workspace.has(ref.path) || closure.has(ref.path)) continue;
            closure.add(ref.path);
            queue.push(ref.path);
          }
        }
        const shared = finalScan.refs.some(ref => ref.path && closure.has(ref.path) && !closure.has(ref.from));
        if (!shared) {
          for (const path of closure) {
            if (finalZip.file(path)) { finalZip.remove(path); removed++; }
          }
        } else {
          report.push(["inf", "Arquivos antigos de roda preservados porque ainda são compartilhados por outra parte do mod: " + root]);
        }
      }
      conversion.zip = finalZip;
      if (removed) report.push(["ok", removed + " arquivo(s) antigos de roda removidos após confirmar que não eram mais utilizados."]);
    }
    setStatus("Concluído: " + replaced + " roda(s) substituída(s), " + skipped + " preservada(s). Confira os avisos no relatório.", replaced ? "ok" : "warn");
    report.push(["inf", "Substituição automática concluída: " + replaced + " roda(s) substituída(s), " + skipped + " preservada(s)."]);
    return { replaced, skipped };
  }

  global.FS22WheelAuto = { apply };
})(window);
