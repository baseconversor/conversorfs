function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).send("Método não permitido");
  }

  const id = String(req.query.mod || "").trim();
  if (!/^\d+$/.test(id)) {
    return res.status(400).send("Mod inválido");
  }

  const supabaseUrl = "https://piskplionlvgrthmpzai.supabase.co";
  const anonKey = "sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K";

  try {
    const endpoint = new URL("/rest/v1/conversor_mods", supabaseUrl);
    endpoint.searchParams.set("select", "id,title,description,image_urls,status");
    endpoint.searchParams.set("id", "eq." + id);
    endpoint.searchParams.set("status", "eq.approved");
    endpoint.searchParams.set("limit", "1");

    const response = await fetch(endpoint, {
      headers: { apikey: anonKey, Authorization: "Bearer " + anonKey }
    });
    if (!response.ok) throw new Error("Falha ao consultar o catálogo");
    const rows = await response.json();
    const mod = rows && rows[0];
    if (!mod) return res.status(404).send("Mod não encontrado ou ainda não aprovado.");

    const title = String(mod.title || "Mod do Conversor FS");
    const description = String(mod.description || "Confira este mod na Central de Mods do Conversor FS.");
    const images = Array.isArray(mod.image_urls) ? mod.image_urls : [];
    const image = images.find((item) => typeof item === "string" && /^https:\/\//i.test(item)) ||
      "https://placehold.co/1200x630/18181C/FF7714?text=Conversor+FS";
    const host = req.headers["x-forwarded-host"] || req.headers.host || "conversorfs.com.br";
    const protocol = req.headers["x-forwarded-proto"] || "https";
    const origin = protocol + "://" + String(host).split(",")[0].trim();
    const destination = origin + "/modhub/mod?id=" + encodeURIComponent(id);
    const safeTitle = escapeHtml(title);
    const safeDescription = escapeHtml(description);
    const safeImage = escapeHtml(image);
    const safeUrl = escapeHtml(origin + "/mod/" + encodeURIComponent(id));
    const safeDestination = escapeHtml(destination);

    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Robots-Tag", "noindex, follow");

    return res.status(200).send(`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<meta name="description" content="${safeDescription}">
<link rel="canonical" href="${safeUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Central de Mods • FS20">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
<meta property="og:image" content="${safeImage}">
<meta property="og:image:secure_url" content="${safeImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${safeUrl}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${safeDescription}">
<meta name="twitter:image" content="${safeImage}">

</head>
<body>
<main style="max-width:720px;margin:12vh auto;padding:24px;font:16px/1.6 system-ui;color:#222">
<h1>${safeTitle}</h1>
<p>${safeDescription}</p>
<p>Esta é uma prévia de compartilhamento do Mod Hub. Confira os detalhes e as informações da publicação antes de baixar.</p>
<p><a href="${safeDestination}" rel="nofollow">Ver publicação no Mod Hub</a></p>
</main>
</body>
</html>`);
  } catch (error) {
    console.error("Erro ao gerar prévia do ModHub:", error);
    return res.status(500).send("Não foi possível carregar este mod agora.");
  }
}
