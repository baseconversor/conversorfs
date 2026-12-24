export default async function handler(req, res) {
  const allowedOrigins = new Set(['https://conversorfs.com.br', 'https://www.conversorfs.com.br']);
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) return res.status(403).json({ success: false, error: 'Origem não autorizada.' });
  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Método não permitido.' });

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
  const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !MP_ACCESS_TOKEN) {
    return res.status(500).json({ success: false, error: 'Configuração do servidor incompleta.' });
  }

  const authorization = req.headers.authorization || '';
  if (!authorization.startsWith('Bearer ')) return res.status(401).json({ success: false, error: 'Faça login novamente.' });
  const accessToken = authorization.slice(7);
  const headers = { apikey: SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' };

  try {
    const authResponse = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + accessToken }
    });
    if (!authResponse.ok) return res.status(401).json({ success: false, error: 'Sessão inválida ou expirada.' });
    const user = await authResponse.json();

    const OWNER_USER_ID = "fe3797a8-4754-4e51-abc3-113113afe207";
  if (user.id !== OWNER_USER_ID) {
  const ownerUrl = new URL(SUPABASE_URL + '/rest/v1/user_tags');
    ownerUrl.searchParams.set('user_id', 'eq.' + user.id);
    ownerUrl.searchParams.set('tag', 'eq.dono');
    ownerUrl.searchParams.set('select', 'id');
    ownerUrl.searchParams.set('limit', '1');
    const ownerResponse = await fetch(ownerUrl, { headers });
    if (!ownerResponse.ok) throw new Error('Não foi possível validar a permissão de proprietário.');
    const ownerTags = await ownerResponse.json();
    if (!Array.isArray(ownerTags) || !ownerTags.length) return res.status(403).json({ success: false, error: 'Acesso permitido somente para contas com a tag dono.' });
  }

    const pendingUrl = new URL(SUPABASE_URL + '/rest/v1/conversor_payments');
    pendingUrl.searchParams.set('select', 'id,user_id,plan_id,amount,status,cancellation_reason,expires_at,mp_preference_id,created_at');
    // Inclui pagamentos expirados para recuperar uma aprovação feita dentro dos 30 minutos
    // cujo webhook tenha chegado atrasado.
    pendingUrl.searchParams.set('or', '(status.eq.pending,and(status.eq.cancelled,cancellation_reason.eq.expired_30m))');
    pendingUrl.searchParams.set('order', 'created_at.asc');
    pendingUrl.searchParams.set('limit', '100');
    const pendingResponse = await fetch(pendingUrl, { headers });
    if (!pendingResponse.ok) throw new Error('Não foi possível carregar os pagamentos pendentes.');
    const pendingRows = await pendingResponse.json();

    let nextIndex = 0;
    const results = new Array(pendingRows.length);
    async function worker() {
      while (true) {
        const index = nextIndex++;
        if (index >= pendingRows.length) return;
        const payment = pendingRows[index];
        try {
          const searchUrl = new URL('https://api.mercadopago.com/v1/payments/search');
          searchUrl.searchParams.set('external_reference', payment.id);
          searchUrl.searchParams.set('sort', 'date_last_updated');
          searchUrl.searchParams.set('criteria', 'desc');
          searchUrl.searchParams.set('range', 'date_last_updated');
          searchUrl.searchParams.set('begin_date', 'NOW-90DAYS');
          searchUrl.searchParams.set('end_date', 'NOW');
          searchUrl.searchParams.set('limit', '10');
          const mpResponse = await fetch(searchUrl, { headers: { Authorization: 'Bearer ' + MP_ACCESS_TOKEN } });
          if (!mpResponse.ok) {
            results[index] = { payment_id: payment.id, market_status: 'error', synced: false, message: 'Falha na consulta ao Mercado Pago (' + mpResponse.status + ').' };
            continue;
          }
          const searchData = await mpResponse.json();
          const found = Array.isArray(searchData.results) ? searchData.results.filter(item => String(item.external_reference || '') === String(payment.id)) : [];
          if (!found.length) {
            results[index] = { payment_id: payment.id, market_status: 'not_found', synced: false, message: 'Nenhum pagamento localizado para esta referência.' };
            continue;
          }
          const mpPayment = found[0];
          const marketStatus = String(mpPayment.status || 'unknown');
          if (marketStatus !== 'approved') {
            results[index] = { payment_id: payment.id, market_status: marketStatus, mp_payment_id: String(mpPayment.id || ''), synced: false, message: 'O Mercado Pago ainda não confirmou este pagamento como aprovado.' };
            continue;
          }
          const amount = Number(mpPayment.transaction_amount);
          if (mpPayment.currency_id !== 'BRL' || !Number.isFinite(amount) || Math.abs(amount - Number(payment.amount)) > 0.001 || !mpPayment.date_approved) {
            results[index] = { payment_id: payment.id, market_status: 'mismatch', mp_payment_id: String(mpPayment.id || ''), synced: false, message: 'Pagamento aprovado, mas valor, moeda ou data de aprovação não conferem.' };
            continue;
          }
          const rpcResponse = await fetch(SUPABASE_URL + '/rest/v1/rpc/conversor_confirmar_pagamento_mp', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              p_payment_id: payment.id,
              p_mp_payment_id: String(mpPayment.id),
              p_amount: amount,
              p_paid_at: mpPayment.date_approved
            })
          });
          if (!rpcResponse.ok) {
            results[index] = { payment_id: payment.id, market_status: 'approved', mp_payment_id: String(mpPayment.id), synced: false, message: 'O Mercado Pago aprovou, mas a sincronização da assinatura falhou.' };
            continue;
          }
          const syncResult = await rpcResponse.json();
          results[index] = { payment_id: payment.id, market_status: 'approved', mp_payment_id: String(mpPayment.id), synced: true, already_processed: Boolean(syncResult?.already_processed), message: 'Pagamento aprovado e conferido com o banco.' };
        } catch (error) {
          results[index] = { payment_id: payment.id, market_status: 'error', synced: false, message: error instanceof Error ? error.message : 'Falha inesperada na consulta.' };
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(5, pendingRows.length) }, () => worker()));
    const summary = results.reduce((acc, item) => {
      const key = item.market_status || 'unknown';
      acc[key] = (acc[key] || 0) + 1;
      if (item.synced) acc.synced++;
      return acc;
    }, { synced: 0 });
    return res.status(200).json({ success: true, checked: pendingRows.length, summary, results });
  } catch (error) {
    console.error('mp-audit-payments:', error);
    return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Falha ao conferir pagamentos.' });
  }
}
