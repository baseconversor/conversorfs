export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Método não permitido'
    });
  }

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
  const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN;

  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !MP_ACCESS_TOKEN) {
    return res.status(500).json({
      success: false,
      error: 'Configuração do servidor incompleta'
    });
  }

  const authorization = req.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Faça login novamente'
    });
  }

  try {
    const accessToken = authorization.slice(7);
    const { plan_id } = req.body || {};

    if (!['zip', 'apk', 'fs22'].includes(plan_id)) {
      return res.status(400).json({
        success: false,
        error: 'Plano inválido'
      });
    }

    // 1. Validar usuário
    const authResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          apikey: SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    if (!authResponse.ok) {
      return res.status(401).json({
        success: false,
        error: 'Sessão inválida'
      });
    }

    const user = await authResponse.json();

    // 2. Consultar plano e preço no banco
    const planUrl = new URL(
      `${SUPABASE_URL}/rest/v1/conversor_plans`
    );

    planUrl.searchParams.set('select', 'id,name,price');
    planUrl.searchParams.set('id', `eq.${plan_id}`);
    planUrl.searchParams.set('active', 'eq.true');
    planUrl.searchParams.set('limit', '1');

    const planResponse = await fetch(planUrl, {
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
      }
    });

    if (!planResponse.ok) {
      throw new Error('Falha ao consultar plano');
    }

    const plans = await planResponse.json();
    const plan = plans[0];

    if (!plan || Number(plan.price) <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Plano indisponível'
      });
    }

    // 3. Registrar pagamento pendente por 30 minutos
    const paymentCreatedAt = new Date();
    const paymentExpiresAt = new Date(paymentCreatedAt.getTime() + 30 * 60 * 1000);

    const paymentResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/conversor_payments`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({
          user_id: user.id,
          plan_id: plan.id,
          amount: plan.price,
          status: 'pending',
          expires_at: paymentExpiresAt.toISOString(),
          payment_method: 'mercadopago_checkout'
        })
      }
    );

    if (!paymentResponse.ok) {
      throw new Error('Não foi possível registrar o pagamento');
    }

    const payments = await paymentResponse.json();
    const payment = payments[0];

    if (!payment?.id) {
      throw new Error('Registro de pagamento não retornou ID');
    }

    // 4. Criar preferência no Mercado Pago
    const siteUrl = 'https://conversorfs.com.br';

    const preferenceResponse = await fetch(
      'https://api.mercadopago.com/checkout/preferences',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          expires: true,
          expiration_date_from: new Date(paymentCreatedAt.getTime() - 5000).toISOString(),
          expiration_date_to: paymentExpiresAt.toISOString(),
          items: [
            {
              id: plan.id,
              title: `Conversor FS - Plano ${plan.name}`,
              description: 'Acesso por 15 dias + 15 dias de bônus na promoção até 25/12/2026',
              quantity: 1,
              currency_id: 'BRL',
              unit_price: Number(plan.price)
            }
          ],
          payer: {
            email: user.email
          },
          external_reference: payment.id,
          metadata: {
            payment_id: payment.id,
            user_id: user.id,
            plan_id: plan.id
          },
          back_urls: {
            success: `${siteUrl}/planos.html?payment=success&payment_id=${encodeURIComponent(payment.id)}`,
            failure: `${siteUrl}/planos.html?payment=failure`,
            pending: `${siteUrl}/planos.html?payment=pending`
          },
          auto_return: 'approved',
          notification_url: `${siteUrl}/api/mp-webhook`
        })
      }
    );

    const preference = await preferenceResponse.json();

    if (!preferenceResponse.ok || !preference.id) {
      throw new Error(
        preference.message || 'Erro ao criar pagamento no Mercado Pago'
      );
    }

    // 5. Salvar ID da preferência
    const updateUrl = new URL(
      `${SUPABASE_URL}/rest/v1/conversor_payments`
    );

    updateUrl.searchParams.set('id', `eq.${payment.id}`);

    const updateResponse = await fetch(updateUrl, {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({
        mp_preference_id: preference.id
      })
    });

    if (!updateResponse.ok) {
      throw new Error('Falha ao salvar preferência de pagamento');
    }

    return res.status(200).json({
      success: true,
      payment_id: payment.id,
      checkout_url: preference.init_point
    });

  } catch (error) {
    console.error('Erro ao criar pagamento:', error);

    return res.status(500).json({
      success: false,
      error: 'Não foi possível iniciar o pagamento'
    });
  }
}
