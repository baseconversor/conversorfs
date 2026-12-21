(() => {
  const URL = 'https://piskplionlvgrthmpzai.supabase.co';
  const KEY = 'sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K';
  if (!window.supabase || !window.supabase.createClient) {
    console.error('Biblioteca Supabase não carregada.');
    return;
  }
  window.atendimentoSupabase = window.supabase.createClient(URL, KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.conversorFsAuthStorage,
      storageKey: 'fs20-conversor-auth'
    }
  });
})();