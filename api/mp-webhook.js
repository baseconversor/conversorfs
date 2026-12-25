
import crypto from 'node:crypto';

function validarAssinatura(req, secret, dataId) {
  const signature = req.headers['x-signature'];
  const requestId = req.headers['x-request-id'];

  if (!signature || !requestId || !dataId) {
    return false;
  }

  const parts = {};

  signature.split(',').forEach(part => {
    const [key, value] = part.trim().split('=');
    if (key && value) parts[key] = value;
  });

  if (
    !parts.ts ||
    !/^\d+$/.test(parts.ts) ||
    !parts.v1 ||
    !/^[a-f0-9]{64}$/i.test(parts.v1)
  ) {
    return false;
  }

  const manifest =
    `id:${String(dataId).toLowerCase()};` +
    `request-id:${requestId};` +
    `ts:${parts.ts};`;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(manifest)
    .digest('hex');

  const receivedBuffer = Buffer.from(parts.v1, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');

  if (
    receivedBuffer.length !== expectedBuffer.length ||
    receivedBuffer.length === 0
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    receivedBuffer,
    expectedBuffer
  );
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Método não permitido'
    });
  }

  const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN;
  const MP_WEBHOOK_SECRET = process.env.MP_WEBHOOK_SECRET;
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

  if (
    !MP_ACCESS_TOKEN ||
    !MP_WEBHOOK_SECRET ||
    !SUPABASE_URL ||
    !SUPABASE_SECRET_KEY
  ) {
    console.error('Configuração do webhook incompleta');

    return res.status(500).json({
      success: false,
      error: 'Configuração incompleta'
    });
  }

  try {
    const dataId =
      req.query?.['data.id'] ||
      req.query?.data_id ||
      req.body?.data?.id;

    const eventType =
      req.query?.type ||
      req.body?.type;

    // Ignorar notificações que não sejam de pagamentos
    if (eventType !== 'payment') {
      return res.status(200).json({
        success: true,
        ignored: true
      });
    }

    if (!dataId || !/^\d+$/.test(String(dataId))) {
      return res.status(400).json({
        success: false,
        error: 'ID do pagamento inválido'
      });
    }

    // 1. Validar assinatura HMAC
    if (!validarAssinatura(
      req,
      MP_WEBHOOK_SECRET,
      dataId
    )) {
      console.error('Assinatura de webhook inválida');

      return res.status(401).json({
        success: false,
        error: 'Assinatura inválida'
      });
    }

    // 2. Consultar pagamento diretamente no Mercado Pago
    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`,
      {
        headers: {
          Authorization: `Bearer ${MP_ACCESS_TOKEN}`
        }
      }
    );

    if (!mpResponse.ok) {
      console.error(
        'Falha ao consultar pagamento no Mercado Pago:',
        mpResponse.status
      );

      return res.status(502).json({
        success: false,
        error: 'Não foi possível consultar o pagamento'
      });
    }

    const mpPayment = await mpResponse.json();

    // 3. Só processar pagamentos aprovados
    if (
      String(mpPayment.id) !== String(dataId) ||
      mpPayment.status !== 'approved'
    ) {
      return res.status(200).json({
        success: true,
        processed: false,
        status: mpPayment.status || 'unknown'
      });
    }

    // 4. Conferir referência, valor e moeda
    const paymentId = mpPayment.external_reference;
    const amount = Number(mpPayment.transaction_amount);

    if (
      !paymentId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(paymentId)) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      mpPayment.currency_id !== 'BRL' ||
      !mpPayment.date_approved ||
      !mpPayment.transaction_amount
    ) {
      console.error('Dados do pagamento inválidos');

      return res.status(400).json({
        success: false,
        error: 'Dados do pagamento inválidos'
      });
    }

    // Recarga de moedas FS: a ordem e o valor são conferidos no banco antes do crédito.
    const coinUrl = new URL(`${SUPABASE_URL}/rest/v1/conversor_coin_payments`);
    coinUrl.searchParams.set('select','id,user_id,coins,amount_brl,status,expires_at');
    coinUrl.searchParams.set('id',`eq.${paymentId}`);
    coinUrl.searchParams.set('limit','1');
    const coinLookup = await fetch(coinUrl,{headers:{apikey:SUPABASE_SECRET_KEY,Authorization:`Bearer ${SUPABASE_SECRET_KEY}`}});
    if(!coinLookup.ok) throw new Error('Falha ao consultar recarga FS');
    const coinRows = await coinLookup.json();
    if(coinRows.length){
      const order=coinRows[0],meta=mpPayment.metadata||{};
      const approvedAt=Date.parse(mpPayment.date_approved),expiresAt=Date.parse(order.expires_at);
      if(meta.kind!=='coin_topup'||String(meta.coin_payment_id)!==String(order.id)||String(meta.user_id)!==String(order.user_id)||Number(meta.coins)!==Number(order.coins)||Number(order.amount_brl)!==amount||Number(order.coins)!==amount||mpPayment.payment_method_id!=='pix'||!Number.isFinite(approvedAt)||approvedAt>expiresAt||!['pending','approved'].includes(order.status)){
        return res.status(400).json({success:false,error:'Dados da recarga Pix não conferem ou o prazo expirou'});
      }
      const credit=await fetch(`${SUPABASE_URL}/rest/v1/rpc/conversor_confirmar_recarga_mp`,{method:'POST',headers:{apikey:SUPABASE_SECRET_KEY,Authorization:`Bearer ${SUPABASE_SECRET_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({p_payment_id:paymentId,p_mp_payment_id:String(mpPayment.id),p_amount:amount,p_paid_at:mpPayment.date_approved})});
      if(!credit.ok){console.error('Falha ao creditar moedas:',await credit.text());return res.status(500).json({success:false,error:'Falha ao confirmar recarga'});}
      const credited=await credit.json();
      return res.status(200).json({success:true,processed:true,coin_topup:true,already_processed:credited.already_processed||false});
    }

    // 5. Confirmar pagamento no banco através da função protegida
    const rpcResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/conversor_confirmar_pagamento_mp`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SECRET_KEY,
          Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          p_payment_id: paymentId,
          p_mp_payment_id: String(mpPayment.id),
          p_amount: amount,
          p_paid_at: mpPayment.date_approved
        })
      }
    );

    if (!rpcResponse.ok) {
      const errorText = await rpcResponse.text();

      console.error(
        'Falha ao confirmar pagamento no Supabase:',
        errorText
      );

      return res.status(500).json({
        success: false,
        error: 'Falha ao confirmar pagamento'
      });
    }

    const result = await rpcResponse.json();

    return res.status(200).json({
      success: true,
      processed: true,
      already_processed: result.already_processed || false
    });

  } catch (error) {
    console.error('Erro no webhook Mercado Pago:', error);

    return res.status(500).json({
      success: false,
      error: 'Erro interno ao processar notificação'
    });
  }
}
