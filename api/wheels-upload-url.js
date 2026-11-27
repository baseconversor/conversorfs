
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Método não permitido" });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const adminToken = process.env.WHEELS_UPLOAD_TOKEN;

  if (!url || !key || !adminToken) {
    return res.status(500).json({ success: false, message: "Configuração ausente na Vercel" });
  }

  if (req.headers["x-admin-token"] !== adminToken) {
    return res.status(401).json({ success: false, message: "Token inválido" });
  }

  const path = req.body?.path;

  if (
    typeof path !== "string" ||
    !path.startsWith("data/shared/wheels/") ||
    path.split("/").some(part => !part || part === "." || part === "..") ||
    path.includes("\\") ||
    path.length > 500
  ) {
    return res.status(400).json({ success: false, message: "Caminho inválido" });
  }

  try {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");

    const response = await fetch(
      `${url}/storage/v1/object/upload/sign/biblioteca-rodas/${encodedPath}`,
      {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "x-upsert": "true"
        },
        body: JSON.stringify({})
      }
    );

    const data = await response.json();

    if (!response.ok || !data.url) {
      return res.status(502).json({
        success: false,
        message: "Falha ao gerar autorização de envio",
        details: data.message || data.error || "Erro no Supabase"
      });
    }

    return res.status(200).json({
      success: true,
      signedUrl: `${url}/storage/v1${data.url}`
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Erro interno ao gerar autorização"
    });
  }
};
