export default async function handler(req,res) {
  if (req.method !== 'POST') return res.status(405).json({success:false,error:'Método não permitido'});
  return res.status(410).json({
    success:false,
    code:'COIN_WALLET_REQUIRED',
    error:'A compra direta de planos foi desativada. Adicione moedas FS à carteira e use o saldo para comprar sua assinatura ou combo.'
  });
}
