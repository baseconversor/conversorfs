
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({
      success: false,
      error: 'Método não permitido'
    });
  }

  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return res.status(500).json({
      success: false,
      error: 'Configuração do servidor incompleta'
    });
  }

  const authorization = req.headers.authorization;

  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Token não informado'
    });
  }

  const accessToken = authorization.slice(7);

  try {
    // 1. Validar a identidade do usuário no Supabase Auth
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
        error: 'Sessão inválida ou expirada'
      });
    }

    const user = await authResponse.json();

    // 2. Consultar assinatura ativa do usuário
    const now = new Date().toISOString();

    const subscriptionUrl = new URL(
      `${SUPABASE_URL}/rest/v1/conversor_subscriptions`
    );

    subscriptionUrl.searchParams.set(
      'select',
      'id,user_id,plan_id,status,renewal_type,starts_at,expires_at'
    );
    subscriptionUrl.searchParams.set('user_id', `eq.${user.id}`);
    subscriptionUrl.searchParams.set('status', 'eq.active');
    subscriptionUrl.searchParams.set(
      'or',
      `(expires_at.is.null,expires_at.gt.${now})`
    );
    subscriptionUrl.searchParams.set('order', 'created_at.desc');
    subscriptionUrl.searchParams.set('limit', '1');

    const subscriptionResponse = await fetch(subscriptionUrl, {
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
      }
    });

    if (!subscriptionResponse.ok) {
      throw new Error('Falha ao consultar assinatura');
    }

    const subscriptions = await subscriptionResponse.json();
    const subscription = subscriptions[0] || null;

    // 3. Determinar o plano do usuário
    const planId = subscription?.plan_id || 'free';

    const planUrl = new URL(
      `${SUPABASE_URL}/rest/v1/conversor_plans`
    );

    planUrl.searchParams.set('select', '*');
    planUrl.searchParams.set('id', `eq.${planId}`);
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

    if (!plan) {
      throw new Error('Plano não encontrado ou inativo');
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user.id,
        email: user.email
      },
      plan,
      subscription
    });

  } catch (error) {
    console.error('Erro em /api/account:', error);

    return res.status(500).json({
      success: false,
      error: 'Não foi possível consultar a conta'
    });
  }
}
