
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      message: "Método não permitido"
    });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;
  const bucket = "biblioteca-rodas";

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      success: false,
      message: "Variáveis do Supabase não configuradas"
    });
  }

  try {
    const path = req.query.path || "";

    const response = await fetch(
      `${supabaseUrl}/storage/v1/object/list/${bucket}`,
      {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          prefix: path,
          limit: 1000,
          offset: 0,
          sortBy: {
            column: "name",
            order: "asc"
          }
        })
      }
    );

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: "Erro ao consultar a biblioteca de rodas",
        status: response.status
      });
    }

    const files = await response.json();

    return res.status(200).json({
      success: true,
      bucket,
      path,
      total: files.length,
      files: files.map(file => ({
        name: file.name,
        id: file.id || null,
        metadata: file.metadata || null
      }))
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Erro interno ao consultar a biblioteca"
    });
  }
};
