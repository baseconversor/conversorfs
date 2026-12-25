-- Permitir renovação automática debitada da carteira de moedas FS.
alter table public.conversor_subscriptions
  drop constraint if exists conversor_renewal_type_check;
alter table public.conversor_subscriptions
  add constraint conversor_renewal_type_check
  check (renewal_type = any (array['manual'::text,'automatic'::text,'coins_auto'::text]));

-- A tabela de ordens de recarga é acessível somente pelo servidor (service_role).
drop policy if exists "coin payments deny client access" on public.conversor_coin_payments;
create policy "coin payments deny client access"
on public.conversor_coin_payments
for all to anon, authenticated
using (false)
with check (false);
