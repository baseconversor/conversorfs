/* Seletor manual de rodas do Conversor FS22 → FS19.
   A classificação vem do catálogo privado e é apresentada com seu nível de confiança. */
(function (global) {
  "use strict";
  const CATEGORY_LABELS = {
    trucks: "Caminhões",
    agricultural: "Tratores e máquinas agrícolas",
    implements: "Implementos e reboques",
    seeders: "Plantadeiras",
    forestry: "Máquinas florestais",
    utility: "Utilitários",
    unclassified: "Não classificadas"
  };
  const BRAND_LABELS = {
    trelleborg: "Trelleborg",
    michelin: "Michelin",
    mitas: "Mitas",
    nokian: "Nokian",
    lizard: "Lizard",
    horsch: "Horsch"
  };
  const confidenceLabel = value => value === "high" ? "Classificação explícita no diretório" :
    value === "medium" ? "Classificação provável pelo modelo/família" : "Classificação ainda não confirmada";
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  };
  const brandLabel = value => BRAND_LABELS[String(value || "").toLowerCase()] ||
    (value ? String(value).charAt(0).toUpperCase() + String(value).slice(1) : "Marca não identificada");
  const formatNumber = value => value === null || value === undefined || String(value).trim() === "" ? "—" : (Number.isFinite(Number(value)) ? Number(value).toFixed(3).replace(".", ",") : "—");
  function inferCategory(wheel) {
    const source = [wheel.file, wheel.filename, wheel.xpath].join(" ").toLowerCase();
    if (/truck|lorry|lkw|caminh/.test(source)) return "trucks";
    if (/tractor|trator|combine|harvest|colheit/.test(source)) return "agricultural";
    if (/trailer|implement|reboque/.test(source)) return "implements";
    if (/atv|quad|utility/.test(source)) return "utility";
    return null;
  }
  function choose(wheel, catalog, validate) {
    const items = (catalog || []).filter(item => item && item.path && Number(item.radius) > 0 && Number(item.width) > 0);
    if (!items.length) return Promise.resolve(null);
    return new Promise(resolve => {
      const backdrop = el("div", "fs22-wheel-modal-backdrop");
      const dialog = el("section", "fs22-wheel-modal");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", "fs22-wheel-modal-title");
      const title = el("h2", "", "Escolha manualmente a roda");
      title.id = "fs22-wheel-modal-title";
      const intro = el("p", "", "O conversor não encontrou uma substituição automática segura. Selecione a categoria do veículo, a marca e o modelo da roda.");
      const vehicle = el("p", "", "Mod enviado: " + (wheel.modName || "Mod enviado") + "\nArquivo do veículo: " + (wheel.file || "não identificado") +
        "\nRoda original: " + (wheel.filename || "não identificada") +
        "\nMedidas atuais — raio: " + formatNumber(wheel.radius) + " m | largura: " + formatNumber(wheel.width) + " m");
      const categoryLabel = el("label", "", "1. Categoria do veículo");
      const category = el("select");
      const brandLabelNode = el("label", "", "2. Marca da roda");
      const brand = el("select");
      const modelLabelNode = el("label", "", "3. Modelo da roda");
      const model = el("select");
      const details = el("div", "wheel-details", "Selecione uma roda para ver os detalhes.");
      const warning = el("div", "wheel-warning", "A categoria é uma classificação inicial da biblioteca. Confira as medidas e a compatibilidade antes de confirmar.");
      const ackLabel = el("label", "wheel-ack");
      const ack = el("input");
      ack.type = "checkbox";
      const ackText = el("span", "", "Entendi que as medidas são diferentes e quero utilizar esta roda mesmo assim.");
      ackLabel.append(ack, ackText);
      ackLabel.style.display = "none";
      const status = el("div", "wheel-error", "");
      const actions = el("div", "wheel-actions");
      const cancel = el("button", "secondary", "Cancelar");
      cancel.type = "button";
      const confirm = el("button", "primary", "Validar e usar esta roda");
      confirm.type = "button";
      actions.append(cancel, confirm);
      dialog.append(title, intro, vehicle, categoryLabel, category, brandLabelNode, brand, modelLabelNode, model, details, warning, ackLabel, status, actions);
      backdrop.append(dialog);
      document.body.append(backdrop);

      let visible = [];
      let selected = null;
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        backdrop.remove();
        resolve(value);
      };
      const setOptions = (select, rows, labelOf) => {
        while (select.firstChild) select.removeChild(select.firstChild);
        for (const row of rows) {
          const option = el("option", "", labelOf(row));
          option.value = row.value;
          select.append(option);
        }
      };
      const categories = [...new Set(items.map(item => item.category || "unclassified"))]
        .sort((a, b) => (CATEGORY_LABELS[a] || a).localeCompare(CATEGORY_LABELS[b] || b));
      const preferred = inferCategory(wheel);
      setOptions(category, categories.map(value => ({ value })), row => {
        const count = items.filter(item => (item.category || "unclassified") === row.value).length;
        return (CATEGORY_LABELS[row.value] || row.value) + " (" + count + ")";
      });
      if (preferred && categories.includes(preferred)) category.value = preferred;

      function updateBrands() {
        const inCategory = items.filter(item => (item.category || "unclassified") === category.value);
        const brands = [...new Set(inCategory.map(item => item.brand || String(item.path).split("/")[3] || "unknown"))].sort();
        setOptions(brand, brands.map(value => ({ value })), row => brandLabel(row.value) +
          " (" + inCategory.filter(item => (item.brand || String(item.path).split("/")[3] || "unknown") === row.value).length + ")");
        updateModels();
      }
      function updateModels() {
        visible = items.filter(item =>
          (item.category || "unclassified") === category.value &&
          (item.brand || String(item.path).split("/")[3] || "unknown") === brand.value
        ).sort((a, b) => String(a.family || "").localeCompare(String(b.family || "")) ||
          String(a.model || a.path).localeCompare(String(b.model || b.path)));
        setOptions(model, visible.map((item, index) => ({ value: String(index), item })), row => {
          const item = row.item;
          return (item.family ? item.family + " · " : "") + (item.model || String(item.path).split("/").pop()) +
            " — " + formatNumber(item.radius) + " m / " + formatNumber(item.width) + " m";
        });
        updateDetails();
      }
      function updateDetails() {
        selected = visible[Number(model.value)] || null;
        ack.checked = false;
        if (!selected) {
          details.textContent = "Nenhuma roda disponível nesta combinação.";
          ackLabel.style.display = "none";
          confirm.disabled = true;
          return;
        }
        const radiusDelta = Number(wheel.radius) > 0 ? Math.abs(Number(selected.radius) - Number(wheel.radius)) / Number(wheel.radius) : 0;
        const widthDelta = Number(wheel.width) > 0 ? Math.abs(Number(selected.width) - Number(wheel.width)) / Number(wheel.width) : 0;
        const largeDifference = radiusDelta > 0.10 || widthDelta > 0.10;
        details.textContent = "Marca: " + brandLabel(selected.brand) +
          "\nFamília: " + (selected.family || "—") +
          "\nModelo: " + (selected.model || "—") +
          "\nRaio: " + formatNumber(selected.radius) + " m" +
          "\nLargura: " + formatNumber(selected.width) + " m" +
          "\nTipo de pneu: " + (selected.tire_type || "não informado") +
          "\nClassificação: " + confidenceLabel(selected.confidence) +
          "\nArquivo: " + selected.path +
          (selected.compatibility_note ? "\nObservação: " + selected.compatibility_note : "");
        warning.textContent = largeDifference ?
          "ATENÇÃO: esta roda difere mais de 10% nas medidas em relação à roda original. A escolha pode alterar a altura ou a largura do veículo." :
          "A categoria é uma classificação inicial da biblioteca. Confira as medidas e a compatibilidade antes de confirmar.";
        ackLabel.style.display = largeDifference ? "flex" : "none";
        confirm.disabled = largeDifference && !ack.checked;
      }
      category.addEventListener("change", updateBrands);
      brand.addEventListener("change", updateModels);
      model.addEventListener("change", updateDetails);
      ack.addEventListener("change", () => { confirm.disabled = !!(selected &&
        ((Number(wheel.radius) > 0 && Math.abs(Number(selected.radius) - Number(wheel.radius)) / Number(wheel.radius) > 0.10) ||
         (Number(wheel.width) > 0 && Math.abs(Number(selected.width) - Number(wheel.width)) / Number(wheel.width) > 0.10))) && !ack.checked; });
      cancel.addEventListener("click", () => finish(null));
      backdrop.addEventListener("click", event => { if (event.target === backdrop) finish(null); });
      confirm.addEventListener("click", async () => {
        if (!selected || confirm.disabled) return;
        confirm.disabled = true;
        cancel.disabled = true;
        status.textContent = "Validando XML, I3D, SHAPES e texturas da roda escolhida…";
        let validationTimer;
        try {
          const timeout = new Promise((_, reject) => {
            validationTimer = setTimeout(() => reject(new Error(
              "A validação demorou mais de 90 segundos. Verifique a conexão e tente novamente; a roda não foi aplicada."
            )), 90000);
          });
          const packageData = await Promise.race([validate(selected), timeout]);
          finish({ path: selected.path, selected: packageData, item: selected });
        } catch (error) {
          status.textContent = "Esta roda não passou na validação: " + (error && error.message ? error.message : String(error)) +
            "\nEscolha outro modelo ou cancele.";
          confirm.disabled = false;
          cancel.disabled = false;
        } finally {
          clearTimeout(validationTimer);
        }
      });
      updateBrands();
    });
  }
  global.FS22WheelPicker = { choose };
})(window);
