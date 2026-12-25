-- Carteira de moedas FS e compra de assinaturas/combos com saldo.
create table if not exists public.conversor_coin_wallets (
 user_id uuid primary key references auth.users(id) on delete cascade,
 balance bigint not null default 0 check(balance>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.conversor_coin_transactions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 amount_delta bigint not null check(amount_delta<>0),
 balance_after bigint not null check(balance_after>=0),
 event_type text not null check(event_type in ('topup','purchase','auto_renewal','admin_adjustment','refund')),
 description text not null,
 reference_id uuid,
 metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create unique index if not exists conversor_coin_transactions_event_reference_uidx on public.conversor_coin_transactions(event_type,reference_id) where reference_id is not null;
create index if not exists conversor_coin_transactions_user_created_idx on public.conversor_coin_transactions(user_id,created_at desc);
create table if not exists public.conversor_coin_payments (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 client_request_id uuid unique,
 amount_brl numeric(12,2) not null check(amount_brl>0),
 coins bigint not null check(coins>0),
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled','refunded')),
 mp_payment_id text,
 mp_preference_id text,
 checkout_url text,
 created_at timestamptz not null default now(),
 paid_at timestamptz,
 expires_at timestamptz not null default(now()+interval '30 minutes'),
 cancellation_reason text
);
create unique index if not exists conversor_coin_payments_mp_payment_uidx on public.conversor_coin_payments(mp_payment_id) where mp_payment_id is not null;
create index if not exists conversor_coin_payments_user_created_idx on public.conversor_coin_payments(user_id,created_at desc);
alter table public.conversor_subscriptions add column if not exists renewal_group_id uuid,add column if not exists renewal_price_coins integer,add column if not exists renewal_days integer;
create or replace function public.conversor_create_coin_wallet() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.conversor_coin_wallets(user_id,balance) values(new.id,0) on conflict(user_id) do nothing; return new; end; $$;
revoke all on function public.conversor_create_coin_wallet() from public,anon,authenticated;
drop trigger if exists conversor_auth_user_coin_wallet on auth.users;
create trigger conversor_auth_user_coin_wallet after insert on auth.users for each row execute function public.conversor_create_coin_wallet();
insert into public.conversor_coin_wallets(user_id,balance) select id,0 from auth.users on conflict(user_id) do nothing;
alter table public.conversor_coin_wallets enable row level security;
alter table public.conversor_coin_transactions enable row level security;
alter table public.conversor_coin_payments enable row level security;
grant select on public.conversor_coin_wallets to authenticated;
grant select on public.conversor_coin_transactions to authenticated;
drop policy if exists "coin wallet read own" on public.conversor_coin_wallets;
create policy "coin wallet read own" on public.conversor_coin_wallets for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists "coin transactions read own" on public.conversor_coin_transactions;
create policy "coin transactions read own" on public.conversor_coin_transactions for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.conversor_coin_payments from anon,authenticated;
create or replace function public.conversor_confirmar_recarga_mp(p_payment_id uuid,p_mp_payment_id text,p_amount numeric,p_paid_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.conversor_coin_payments%rowtype; b bigint;
begin
 select * into v from public.conversor_coin_payments where id=p_payment_id for update;
 if not found then raise exception 'COIN_PAYMENT_NOT_FOUND'; end if;
 if v.status='approved' then select balance into b from public.conversor_coin_wallets where user_id=v.user_id; return jsonb_build_object('success',true,'already_processed',true,'balance',coalesce(b,0),'coins',v.coins); end if;
 if v.status<>'pending' then raise exception 'COIN_PAYMENT_NOT_PENDING'; end if;
 if p_amount is null or p_amount<>v.amount_brl or p_mp_payment_id is null or length(trim(p_mp_payment_id))=0 then raise exception 'COIN_PAYMENT_AMOUNT_MISMATCH'; end if;
 insert into public.conversor_coin_wallets(user_id,balance) values(v.user_id,0) on conflict(user_id) do nothing;
 update public.conversor_coin_wallets set balance=balance+v.coins,updated_at=now() where user_id=v.user_id returning balance into b;
 update public.conversor_coin_payments set status='approved',mp_payment_id=p_mp_payment_id,paid_at=coalesce(p_paid_at,now()),cancellation_reason=null where id=p_payment_id;
 insert into public.conversor_coin_transactions(user_id,amount_delta,balance_after,event_type,description,reference_id,metadata)
 values(v.user_id,v.coins,b,'topup','Compra de moedas FS confirmada pelo Mercado Pago',v.id,jsonb_build_object('mp_payment_id',p_mp_payment_id,'amount_brl',v.amount_brl));
 return jsonb_build_object('success',true,'already_processed',false,'balance',b,'coins',v.coins);
end; $$;
revoke all on function public.conversor_confirmar_recarga_mp(uuid,text,numeric,timestamptz) from public,anon,authenticated;
grant execute on function public.conversor_confirmar_recarga_mp(uuid,text,numeric,timestamptz) to service_role;
create or replace function public.conversor_comprar_produto_moedas(p_user_id uuid,p_product_key text,p_duration_days integer,p_auto_renew boolean,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c integer; ids text[]; pid text; part_cost integer; b bigint; old_b bigint; grp uuid:=gen_random_uuid(); st timestamptz; en timestamptz; existing_id uuid; renew text:=case when coalesce(p_auto_renew,false) then 'coins_auto' else 'manual' end;
begin
 if p_user_id is null or p_request_id is null then raise exception 'INVALID_REQUEST'; end if;
 select balance_after into old_b from public.conversor_coin_transactions where user_id=p_user_id and event_type='purchase' and reference_id=p_request_id;
 if found then select balance into b from public.conversor_coin_wallets where user_id=p_user_id; return jsonb_build_object('success',true,'already_processed',true,'balance',coalesce(b,old_b)); end if;
 case p_product_key
  when 'zip' then ids:=array['zip']; if p_duration_days=15 then c:=11; elsif p_duration_days=30 then c:=19; else raise exception 'INVALID_DURATION'; end if;
  when 'apk' then ids:=array['apk']; if p_duration_days=15 then c:=13; elsif p_duration_days=30 then c:=23; else raise exception 'INVALID_DURATION'; end if;
  when 'fs22' then ids:=array['fs22']; if p_duration_days=15 then c:=26; elsif p_duration_days=30 then c:=45; else raise exception 'INVALID_DURATION'; end if;
  when 'combo1' then ids:=array['zip','apk']; c:=24;
  when 'combo2' then ids:=array['zip','fs22']; c:=37;
  when 'combo3' then ids:=array['apk','fs22']; c:=39;
  when 'combo4' then ids:=array['zip','apk','fs22']; c:=50;
  else raise exception 'INVALID_PRODUCT';
 end case;
 if p_product_key like 'combo%' and p_duration_days<>15 then raise exception 'COMBO_ONLY_15_DAYS'; end if;
 insert into public.conversor_coin_wallets(user_id,balance) values(p_user_id,0) on conflict(user_id) do nothing;
 select balance into b from public.conversor_coin_wallets where user_id=p_user_id for update;
 if b<c then raise exception 'INSUFFICIENT_COINS'; end if;
 select greatest(now(),coalesce(max(expires_at),now())) into st from public.conversor_subscriptions where user_id=p_user_id and plan_id=any(ids) and status='active' and expires_at>now();
 en:=st+make_interval(days=>p_duration_days);
 update public.conversor_coin_wallets set balance=balance-c,updated_at=now() where user_id=p_user_id returning balance into b;
 insert into public.conversor_coin_transactions(user_id,amount_delta,balance_after,event_type,description,reference_id,metadata)
 values(p_user_id,-c,b,'purchase','Compra de '||p_product_key||' por moedas FS',p_request_id,jsonb_build_object('product_key',p_product_key,'duration_days',p_duration_days,'auto_renew',coalesce(p_auto_renew,false),'cost',c));
 foreach pid in array ids loop
  update public.conversor_subscriptions s set renewal_group_id=gen_random_uuid()
  where s.user_id=p_user_id and s.status='active' and s.plan_id<>pid and s.renewal_group_id in
   (select o.renewal_group_id from public.conversor_subscriptions o where o.user_id=p_user_id and o.plan_id=pid and o.status='active' and o.renewal_group_id is not null);
  select id into existing_id from public.conversor_subscriptions where user_id=p_user_id and plan_id=pid and status='active' order by created_at desc limit 1 for update;
  part_cost:=case when pid='zip' then case when p_duration_days=30 then 19 else 11 end when pid='apk' then case when p_duration_days=30 then 23 else 13 end else case when p_duration_days=30 then 45 else 26 end end;
  if existing_id is not null then
   update public.conversor_subscriptions set status='cancelled' where user_id=p_user_id and plan_id=pid and status='active' and id<>existing_id;
   update public.conversor_subscriptions set status='active',renewal_type=renew,starts_at=st,expires_at=en,renewal_group_id=grp,renewal_price_coins=part_cost,renewal_days=p_duration_days,updated_at=now() where id=existing_id;
  else
   insert into public.conversor_subscriptions(user_id,plan_id,status,renewal_type,starts_at,expires_at,renewal_group_id,renewal_price_coins,renewal_days,created_at,updated_at)
   values(p_user_id,pid,'active',renew,st,en,grp,part_cost,p_duration_days,now(),now());
  end if;
 end loop;
 return jsonb_build_object('success',true,'already_processed',false,'balance',b,'cost',c,'product_key',p_product_key,'duration_days',p_duration_days,'starts_at',st,'expires_at',en,'auto_renew',coalesce(p_auto_renew,false));
end; $$;
revoke all on function public.conversor_comprar_produto_moedas(uuid,text,integer,boolean,uuid) from public,anon,authenticated;
grant execute on function public.conversor_comprar_produto_moedas(uuid,text,integer,boolean,uuid) to service_role;
create or replace function public.conversor_process_coin_renewals()
returns jsonb language plpgsql security definer set search_path='' as $$
declare g record; b bigint; renewed integer:=0; expired integer:=0; ref uuid;
begin
 if not pg_try_advisory_xact_lock(hashtext('conversor-fs-coin-renewals')) then return jsonb_build_object('skipped',true); end if;
 for g in select user_id,renewal_group_id,sum(coalesce(renewal_price_coins,0))::bigint total_cost,max(coalesce(renewal_days,15)) duration_days,max(expires_at) due_at
  from public.conversor_subscriptions where status='active' and renewal_type='coins_auto' and renewal_group_id is not null and expires_at is not null
  group by user_id,renewal_group_id having max(expires_at)<=now()
 loop
  perform 1 from public.conversor_subscriptions where user_id=g.user_id and renewal_group_id=g.renewal_group_id and status='active' for update;
  insert into public.conversor_coin_wallets(user_id,balance) values(g.user_id,0) on conflict(user_id) do nothing;
  select balance into b from public.conversor_coin_wallets where user_id=g.user_id for update;
  if b>=g.total_cost and g.total_cost>0 then
   update public.conversor_coin_wallets set balance=balance-g.total_cost,updated_at=now() where user_id=g.user_id returning balance into b;
   ref:=gen_random_uuid();
   insert into public.conversor_coin_transactions(user_id,amount_delta,balance_after,event_type,description,reference_id,metadata)
   values(g.user_id,-g.total_cost,b,'auto_renewal','Renovação automática de assinatura com moedas FS',ref,jsonb_build_object('renewal_group_id',g.renewal_group_id,'duration_days',g.duration_days));
   update public.conversor_subscriptions set starts_at=now(),expires_at=now()+make_interval(days=>g.duration_days),updated_at=now()
   where user_id=g.user_id and renewal_group_id=g.renewal_group_id and status='active' and renewal_type='coins_auto';
   renewed:=renewed+1;
  else
   update public.conversor_subscriptions set status='expired',renewal_type='manual',updated_at=now()
   where user_id=g.user_id and renewal_group_id=g.renewal_group_id and status='active' and renewal_type='coins_auto';
   expired:=expired+1;
  end if;
 end loop;
 update public.conversor_subscriptions set status='expired',updated_at=now() where status='active' and expires_at<=now() and renewal_type<>'coins_auto';
 return jsonb_build_object('renewed_groups',renewed,'expired_groups',expired);
end; $$;
revoke all on function public.conversor_process_coin_renewals() from public,anon,authenticated;
grant execute on function public.conversor_process_coin_renewals() to service_role;
do $$ declare j bigint; begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  for j in select jobid from cron.job where jobname='conversor-fs-coin-renewals' loop perform cron.unschedule(j); end loop;
  perform cron.schedule('conversor-fs-coin-renewals','*/5 * * * *','select public.conversor_process_coin_renewals();');
 end if;
end $$;
