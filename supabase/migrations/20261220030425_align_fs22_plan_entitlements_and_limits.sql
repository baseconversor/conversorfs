update public.conversor_plans
set max_mods_per_batch = 1
where id = 'fs22';

create or replace function public.fs22_reservar_credito()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_start timestamptz := public.fs22_daily_period_start(now());
  v_used integer := 0;
  v_pending integer := 0;
  v_operation uuid;
  v_unlimited boolean := false;
begin
  if v_uid is null then raise exception 'Usuário não autenticado'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':fs22',0));
  select coalesce(private.is_owner(),false) or exists(
    select 1 from public.conversor_subscriptions s
    join public.conversor_plans p on p.id=s.plan_id and p.active=true
    where s.user_id=v_uid and s.plan_id in ('fs22','unlimited')
      and s.status='active' and s.starts_at<=now()
      and (s.expires_at is null or s.expires_at>now())
  ) into v_unlimited;
  insert into private.fs22_daily_quota(user_id,day_start,used_count)
  values(v_uid,v_start,0)
  on conflict(user_id) do update
    set day_start=excluded.day_start,used_count=0,updated_at=now()
    where private.fs22_daily_quota.day_start < excluded.day_start;
  select used_count into v_used from private.fs22_daily_quota where user_id=v_uid for update;
  select count(*)::integer into v_pending from private.fs22_quota_operations
  where user_id=v_uid and day_start=v_start and status='pending'
    and created_at >= now()-interval '30 minutes';
  if not v_unlimited and coalesce(v_used,0)+v_pending >= 2 then
    raise exception 'Você já utilizou os 2 créditos FS22 de hoje. A renovação será às 06:00.';
  end if;
  insert into private.fs22_quota_operations(user_id,day_start)
  values(v_uid,v_start) returning operation_id into v_operation;
  return jsonb_build_object('authorized',true,'operation_id',v_operation,
    'remaining',case when v_unlimited then null else greatest(0,2-coalesce(v_used,0)-v_pending-1) end,
    'unlimited',v_unlimited);
end;
$function$;

create or replace function public.fs22_status_creditos()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_start timestamptz := public.fs22_daily_period_start(now());
  v_used integer := 0;
  v_pending integer := 0;
  v_unlimited boolean := false;
begin
  if v_uid is null then raise exception 'Usuário não autenticado'; end if;
  select coalesce(private.is_owner(),false) or exists(
    select 1 from public.conversor_subscriptions s
    join public.conversor_plans p on p.id=s.plan_id and p.active=true
    where s.user_id=v_uid and s.plan_id in ('fs22','unlimited')
      and s.status='active' and s.starts_at<=now()
      and (s.expires_at is null or s.expires_at>now())
  ) into v_unlimited;
  if v_unlimited then
    return jsonb_build_object('limit',null,'used',0,'pending',0,'remaining',null,
      'unlimited',true,'resets_at',null);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':fs22',0));
  insert into private.fs22_daily_quota(user_id,day_start,used_count)
  values(v_uid,v_start,0)
  on conflict(user_id) do update
    set day_start=excluded.day_start,used_count=0,updated_at=now()
    where private.fs22_daily_quota.day_start < excluded.day_start;
  select used_count into v_used from private.fs22_daily_quota where user_id=v_uid;
  select count(*)::integer into v_pending from private.fs22_quota_operations
  where user_id=v_uid and day_start=v_start and status='pending'
    and created_at >= now()-interval '30 minutes';
  return jsonb_build_object('limit',2,'used',coalesce(v_used,0),'pending',v_pending,
    'remaining',greatest(0,2-coalesce(v_used,0)-v_pending),
    'unlimited',false,'resets_at',v_start+interval '1 day');
end;
$function$;