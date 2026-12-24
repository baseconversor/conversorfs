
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
    // Assinaturas com início futuro ainda não liberam benefícios.
    subscriptionUrl.searchParams.set('starts_at', `lte.${now}`);
    subscriptionUrl.searchParams.set(
      'or',
      `(expires_at.is.null,expires_at.gt.${now})`
    );
    subscriptionUrl.searchParams.set('order', 'created_at.desc');
    subscriptionUrl.searchParams.set('limit', '100');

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

    // Carrega a matriz oficial de planos e mantém as assinaturas independentes.
    const plansUrl = new URL(`${SUPABASE_URL}/rest/v1/conversor_plans`);
    plansUrl.searchParams.set('select', 'id,name,price,max_mods_per_batch,max_file_size_mb,daily_mod_limit,allows_zip,allows_apk');
    plansUrl.searchParams.set('or', '(active.eq.true,id.eq.universal)'); // Mantém acesso de assinaturas Universal antigas renomeadas para FS25.
    const plansResponse = await fetch(plansUrl, {
      headers: {
        apikey: SUPABASE_SECRET_KEY,
        Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
      }
    });
    if (!plansResponse.ok) throw new Error('Falha ao consultar planos');
    const planRows = await plansResponse.json();
    const planMap = new Map(planRows.map(plan => [plan.id, plan]));

    const conversionType = String(req.query?.conversion_type || '').toLowerCase();
    const eligibleSubscriptions = subscriptions.filter(item => {
      const itemPlan = planMap.get(item.plan_id);
      if (!itemPlan) return false;
      if (conversionType === 'zip') return itemPlan.allows_zip === true;
      if (conversionType === 'apk') return itemPlan.allows_apk === true;
      return true;
    });
    const subscription = eligibleSubscriptions[0] || null;

    // Confirma o pagamento exato do checkout; assinatura antiga não conta.
    let paymentConfirmed = false;
    const paymentId = typeof req.query?.payment_id === 'string' ? req.query.payment_id : null;

    if (paymentId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId)) {
      const paymentUrl = new URL(`${SUPABASE_URL}/rest/v1/conversor_payments`);
      paymentUrl.searchParams.set('select', 'id,status,subscription_id');
      paymentUrl.searchParams.set('id', `eq.${paymentId}`);
      paymentUrl.searchParams.set('user_id', `eq.${user.id}`);
      paymentUrl.searchParams.set('status', 'eq.approved');
      paymentUrl.searchParams.set('subscription_id', 'not.is.null');
      paymentUrl.searchParams.set('limit', '1');

      const paymentResponse = await fetch(paymentUrl, {
        headers: {
          apikey: SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
        }
      });

      if (!paymentResponse.ok) {
        throw new Error('Falha ao consultar confirmação do pagamento');
      }

      const confirmedPayments = await paymentResponse.json();
      paymentConfirmed = confirmedPayments.length > 0 &&
        subscription?.status === 'active' &&
        confirmedPayments[0].subscription_id === subscription.id;
    }

    // 3. Determinar o plano do usuário
    const OWNER_USER_ID = "fe3797a8-4754-4e51-abc3-113113afe207";
    let isOwner = user.id === OWNER_USER_ID;
    if (!isOwner) {
      const ownerTagUrl = new URL(`${SUPABASE_URL}/rest/v1/user_tags`);
      ownerTagUrl.searchParams.set('select', 'id');
      ownerTagUrl.searchParams.set('user_id', `eq.${user.id}`);
      ownerTagUrl.searchParams.set('tag', 'eq.dono');
      ownerTagUrl.searchParams.set('limit', '1');
      const ownerTagResponse = await fetch(ownerTagUrl, {
        headers: {
          apikey: SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
        }
      });
      if (!ownerTagResponse.ok) throw new Error('Falha ao verificar permissões da conta');
      const ownerTags = await ownerTagResponse.json();
      isOwner = ownerTags.length > 0;
    }

    const planId = isOwner ? 'unlimited' : (subscription?.plan_id || 'free');
    const plan = planMap.get(planId);

    if (!plan) {
      throw new Error('Plano não encontrado ou inativo');
    }

    return res.status(200).json({
      success: true,
      user: {
        id: user.id
      },
      plan,
      subscription,
      is_owner: isOwner,
      subscriptions: subscriptions.map(item => ({ ...item, plan: planMap.get(item.plan_id) || null })),
      payment_confirmed: paymentConfirmed
    });

  } catch (error) {
    console.error('Erro em /api/account:', error);

    return res.status(500).json({
      success: false,
      error: 'Não foi possível consultar a conta'
    });
  }
}
