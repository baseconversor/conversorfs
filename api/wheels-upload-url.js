
module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      message: "Método não permitido"
    });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;
  const uploadToken = process.env.WHEELS_UPLOAD_TOKEN;

  if (!supabaseUrl || !supabaseKey || !uploadToken) {
    return res.status(500).json({
      success: false,
      message: "Configurações não encontradas"
    });
  }

  if (req.headers["x-admin-token"] !== uploadToken) {
    return res.status(401).json({
      success: false,
      message: "Acesso não autorizado"
    });
  }

  const path = req.body?.path;

  if (
    typeof path !== "string" ||
    !path.startsWith("data/shared/wheels/") ||
    path.includes("..") ||
    path.startsWith("/") ||
    path.length > 500
  ) {
    return res.status(400).json({
      success: false,
      message: "Caminho inválido"
    });
  }

  try {
    const response = await fetch(
      `${supabaseUrl}/storage/v1/object/upload/sign/biblioteca-rodas/${path.split("/").map(encodeURIComponent).join("/")}`,
      {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({})
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: "Não foi possível gerar o envio",
        details: data.message || data.error || "Erro no Supabase"
      });
    }

    return res.status(200).json({
      success: true,
      signedUrl: `${supabaseUrl}/storage/v1${data.url}`
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Erro interno ao gerar envio"
    });
  }
};
