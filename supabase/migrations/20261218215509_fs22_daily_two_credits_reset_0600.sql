create table if not exists private.fs22_daily_quota (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day_start timestamptz not null,
  used_count integer not null default 0 check (used_count between 0 and 2),
  updated_at timestamptz not null default now()
);
create table if not exists private.fs22_quota_operations (
  operation_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_start timestamptz not null,
  status text not null default 'pending' check (status in ('pending','completed','failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists fs22_quota_operations_user_day_idx on private.fs22_quota_operations(user_id,day_start,status,created_at);
alter table private.fs22_daily_quota enable row level security;
alter table private.fs22_quota_operations enable row level security;
revoke all on private.fs22_daily_quota from public,anon,authenticated;
revoke all on private.fs22_quota_operations from public,anon,authenticated;

create or replace function public.fs22_daily_period_start(p_now timestamptz default now())
returns timestamptz language sql immutable set search_path='' as $$
select ((case when (p_now at time zone 'America/Sao_Paulo')::time >= time '06:00'
then (p_now at time zone 'America/Sao_Paulo')::date else (p_now at time zone 'America/Sao_Paulo')::date-1 end)::timestamp+time '06:00') at time zone 'America/Sao_Paulo'; $$;

create or replace function public.fs22_status_creditos()
returns jsonb language plpgsql security definer set search_path='public','private','pg_temp' as $$
declare v_uid uuid:=auth.uid(); v_start timestamptz:=public.fs22_daily_period_start(now()); v_used integer:=0; v_pending integer:=0;
begin
if v_uid is null then raise exception 'Usuário não autenticado'; end if;
perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':fs22',0));
insert into private.fs22_daily_quota(user_id,day_start,used_count) values(v_uid,v_start,0)
on conflict(user_id) do update set day_start=excluded.day_start,used_count=0,updated_at=now()
where private.fs22_daily_quota.day_start<excluded.day_start;
select used_count into v_used from private.fs22_daily_quota where user_id=v_uid;
select count(*)::integer into v_pending from private.fs22_quota_operations
where user_id=v_uid and day_start=v_start and status='pending' and created_at>=now()-interval '30 minutes';
return jsonb_build_object('limit',2,'used',coalesce(v_used,0),'pending',v_pending,'remaining',greatest(0,2-coalesce(v_used,0)-v_pending),'resets_at',v_start+interval '1 day');
end; $$;

create or replace function public.fs22_reservar_credito()
returns jsonb language plpgsql security definer set search_path='public','private','pg_temp' as $$
declare v_uid uuid:=auth.uid(); v_start timestamptz:=public.fs22_daily_period_start(now()); v_used integer:=0; v_pending integer:=0; v_operation uuid;
begin
if v_uid is null then raise exception 'Usuário não autenticado'; end if;
perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':fs22',0));
insert into private.fs22_daily_quota(user_id,day_start,used_count) values(v_uid,v_start,0)
on conflict(user_id) do update set day_start=excluded.day_start,used_count=0,updated_at=now()
where private.fs22_daily_quota.day_start<excluded.day_start;
select used_count into v_used from private.fs22_daily_quota where user_id=v_uid for update;
select count(*)::integer into v_pending from private.fs22_quota_operations
where user_id=v_uid and day_start=v_start and status='pending' and created_at>=now()-interval '30 minutes';
if coalesce(v_used,0)+v_pending>=2 then raise exception 'Você já utilizou os 2 créditos FS22 de hoje. A renovação será às 06:00.'; end if;
insert into private.fs22_quota_operations(user_id,day_start) values(v_uid,v_start) returning operation_id into v_operation;
return jsonb_build_object('authorized',true,'operation_id',v_operation,'remaining',greatest(0,2-coalesce(v_used,0)-v_pending-1));
end; $$;

create or replace function public.fs22_finalizar_credito(p_operation_id uuid,p_success boolean)
returns jsonb language plpgsql security definer set search_path='public','private','pg_temp' as $$
declare v_uid uuid:=auth.uid(); v_op private.fs22_quota_operations%rowtype;
begin
if v_uid is null then raise exception 'Usuário não autenticado'; end if;
if p_operation_id is null or p_success is null then raise exception 'Operação inválida'; end if;
perform pg_advisory_xact_lock(hashtextextended(v_uid::text||':fs22',0));
select * into v_op from private.fs22_quota_operations where operation_id=p_operation_id and user_id=v_uid and created_at>=now()-interval '30 minutes' for update;
if not found then raise exception 'Reserva FS22 não encontrada ou expirada'; end if;
if v_op.status<>'pending' then
if (v_op.status='completed')=p_success then return jsonb_build_object('success',true,'already_finalized',true,'status',v_op.status); end if;
raise exception 'Reserva já finalizada'; end if;
if p_success then
update private.fs22_daily_quota set used_count=least(2,used_count+1),updated_at=now() where user_id=v_uid and day_start=v_op.day_start;
update private.fs22_quota_operations set status='completed',completed_at=now() where operation_id=p_operation_id;
else update private.fs22_quota_operations set status='failed',completed_at=now() where operation_id=p_operation_id; end if;
return jsonb_build_object('success',true,'already_finalized',false,'status',case when p_success then 'completed' else 'failed' end);
end; $$;

revoke all on function public.fs22_daily_period_start(timestamptz) from public,anon,authenticated;
revoke all on function public.fs22_status_creditos() from public,anon;
revoke all on function public.fs22_reservar_credito() from public,anon;
revoke all on function public.fs22_finalizar_credito(uuid,boolean) from public,anon;
grant execute on function public.fs22_status_creditos() to authenticated;
grant execute on function public.fs22_reservar_credito() to authenticated;
grant execute on function public.fs22_finalizar_credito(uuid,boolean) to authenticated;