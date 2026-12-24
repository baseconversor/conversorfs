alter table public.conversor_redeem_codes
  add column if not exists redeemed_expires_at timestamptz;

-- Backfill existing redeemed codes from the user's current subscription for that plan.
update public.conversor_redeem_codes c
set redeemed_expires_at = coalesce((
  select s.expires_at
  from public.conversor_subscriptions s
  where s.user_id = c.redeemed_by
    and s.plan_id = c.plan_id
    and s.status = 'active'
    and (s.starts_at is null or s.starts_at <= c.redeemed_at + interval '5 minutes')
  order by
    case when s.starts_at is not null and abs(extract(epoch from (s.starts_at - c.redeemed_at))) <= 300 then 0 else 1 end,
    s.updated_at desc,
    s.created_at desc
  limit 1
), c.redeemed_at)
where c.redeemed_at is not null
  and c.redeemed_by is not null
  and c.redeemed_expires_at is null;

create or replace function public.redeem_conversor_code(p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_code public.conversor_redeem_codes%rowtype;
  v_now timestamptz := clock_timestamp();
  v_expires timestamptz;
  v_subscription_id uuid;
begin
  if v_user_id is null then
    raise exception 'Faça login para resgatar um código.';
  end if;
  if p_code_hash is null or length(p_code_hash) <> 64 then
    raise exception 'Código inválido.';
  end if;

  -- Serialize all redemption attempts from this account, even when codes differ.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  -- A previously redeemed code blocks another redemption until its benefit ends.
  if exists (
    select 1
    from public.conversor_redeem_codes active_code
    where active_code.redeemed_by = v_user_id
      and active_code.redeemed_at is not null
      and (
        active_code.redeemed_expires_at is null
        or active_code.redeemed_expires_at > v_now
      )
  ) then
    raise exception 'Você já possui um código ativo. Aguarde o término do benefício atual para resgatar outro.';
  end if;

  select * into v_code
  from public.conversor_redeem_codes
  where code_hash = lower(p_code_hash)
  for update;

  if not found then raise exception 'Código não encontrado.'; end if;
  if v_code.canceled_at is not null then raise exception 'Este código foi cancelado.'; end if;
  if v_code.redeemed_at is not null then raise exception 'Este código já foi utilizado.'; end if;

  select id, expires_at into v_subscription_id, v_expires
  from public.conversor_subscriptions
  where user_id = v_user_id
    and plan_id = v_code.plan_id
    and status = 'active'
    and (expires_at is null or expires_at > v_now)
  order by expires_at desc nulls first, created_at desc
  limit 1
  for update;

  if v_subscription_id is not null then
    if v_expires is not null then
      v_expires := v_expires + make_interval(days => v_code.duration_days);
      update public.conversor_subscriptions
        set expires_at = v_expires, updated_at = v_now
        where id = v_subscription_id;
    else
      update public.conversor_subscriptions
        set updated_at = v_now
        where id = v_subscription_id;
    end if;
  else
    v_expires := v_now + make_interval(days => v_code.duration_days);
    insert into public.conversor_subscriptions
      (user_id, plan_id, status, renewal_type, starts_at, expires_at)
    values
      (v_user_id, v_code.plan_id, 'active', 'manual', v_now, v_expires)
    returning id into v_subscription_id;
  end if;

  update public.conversor_redeem_codes
    set redeemed_by = v_user_id,
        redeemed_at = v_now,
        redeemed_expires_at = v_expires
    where id = v_code.id;

  return jsonb_build_object(
    'success', true,
    'plan_id', v_code.plan_id,
    'duration_days', v_code.duration_days,
    'expires_at', v_expires
  );
end;
$function$;

revoke all on function public.redeem_conversor_code(text) from public, anon;
grant execute on function public.redeem_conversor_code(text) to authenticated;
