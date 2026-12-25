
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
      'id,user_id,plan_id,status,renewal_type,renewal_group_id,starts_at,expires_at'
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
    let subscription = eligibleSubscriptions[0] || null;
    let displayPlan = null;

    // No Perfil, apresenta uma concessão agrupada como um único combo.
    // Nas chamadas dos conversores (conversion_type informado), mantém a assinatura individual.
    if (!conversionType && subscription?.renewal_group_id) {
      const group = eligibleSubscriptions.filter(item => item.renewal_group_id === subscription.renewal_group_id);
      if (group.length > 1) {
        const ids = [...new Set(group.map(item => item.plan_id))].sort();
        const comboNames = {
          "apk|zip": "Combo FS ZIP + FS APK",
          "fs22|zip": "Combo FS ZIP + FS22 PRO",
          "apk|fs22": "Combo FS APK + FS22 PRO",
          "apk|fs22|zip": "Combo completo ZIP + APK + FS22 PRO"
        };
        const names = {zip:"FS ZIP",apk:"FS APK",fs22:"FS22 PRO",universal:"FS Universal",unlimited:"FS DONO"};
        const comboName = comboNames[ids.join("|")] || ("Combo " + ids.map(id => names[id] || id.toUpperCase()).join(" + "));
        const starts = group.map(item => item.starts_at).filter(Boolean).sort();
        const expiries = group.map(item => item.expires_at).filter(Boolean).sort();
        subscription = {
          ...subscription,
          plan_id: "combo",
          renewal_group_id: subscription.renewal_group_id,
          starts_at: starts[0] || subscription.starts_at,
          expires_at: expiries[expiries.length - 1] || null,
          included_plan_ids: ids,
          included_plans: ids.map(id => names[id] || id.toUpperCase())
        };
        displayPlan = {
          id: "combo",
          name: comboName,
          max_mods_per_batch: Math.max(...group.map(item => Number(planMap.get(item.plan_id)?.max_mods_per_batch) || 0)),
          max_file_size_mb: null,
          daily_mod_limit: null,
          allows_zip: ids.includes("zip"),
          allows_apk: ids.includes("apk")
        };
      }
    }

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
    // A função administrativa não concede benefícios de conversão.
    // Todo acesso aos conversores depende de uma assinatura ativa atribuída à conta.
    const isOwner = false;
    const planId = subscription?.plan_id || 'free';
    const plan = displayPlan || planMap.get(planId);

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
