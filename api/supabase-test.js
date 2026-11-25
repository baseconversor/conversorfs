
module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      message: "Método não permitido"
    });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      success: false,
      message: "Variáveis do Supabase não configuradas"
    });
  }

  try {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/conversor_plans?select=*&limit=1`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`
        }
      }
    );

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: "Falha na consulta ao Supabase",
        status: response.status
      });
    }

    const data = await response.json();

    return res.status(200).json({
      success: true,
      service: "Conversor FS API",
      database: "connected",
      table: "conversor_plans",
      records_found: data.length
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Erro ao conectar ao Supabase"
    });
  }
};
