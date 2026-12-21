-- O plano gratuito compartilha quatro créditos entre ZIP e APK; este ajuste limita cada arquivo a 70 MB.
update public.conversor_plans set max_file_size_mb = 70 where id = 'free';

CREATE OR REPLACE FUNCTION public.conversor_reservar_operacao(p_conversion_type text, p_file_sizes_mb numeric[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_plan public.conversor_plans%rowtype;
  v_subscription_id uuid;
  v_operation_id uuid;
  v_count integer;
  v_pending integer := 0;
  v_used integer := 0;
  v_cycle_started_at timestamptz;
  v_cooldown_until timestamptz;
  v_is_owner boolean := false;
begin
  if v_user_id is null then raise exception 'Usuário não autenticado'; end if;
  if p_conversion_type not in ('zip','apk') then raise exception 'Tipo de conversão inválido'; end if;
  if p_file_sizes_mb is null or cardinality(p_file_sizes_mb)=0
     or array_position(p_file_sizes_mb,null) is not null
     or exists(select 1 from unnest(p_file_sizes_mb) s where s <= 0) then
    raise exception 'Tamanhos dos arquivos inválidos';
  end if;
  v_count := cardinality(p_file_sizes_mb);
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text,0));

  v_is_owner := private.is_owner();
  if v_is_owner then
    select * into v_plan from public.conversor_plans where id='universal' and active=true;
  else
    select s.id, s.plan_id into v_subscription_id, v_plan.id
    from public.conversor_subscriptions s
    join public.conversor_plans eligible on eligible.id=s.plan_id and eligible.active=true
    where s.user_id=v_user_id and s.status='active'
      and s.starts_at <= now() and (s.expires_at is null or s.expires_at > now())
      and s.plan_id <> 'free'
      and ((p_conversion_type='zip' and eligible.allows_zip) or (p_conversion_type='apk' and eligible.allows_apk))
    order by s.expires_at desc nulls last limit 1;

    if v_subscription_id is not null then
      select * into v_plan from public.conversor_plans where id=v_plan.id and active=true;
      if v_plan.id is null
         or (p_conversion_type='zip' and not v_plan.allows_zip)
         or (p_conversion_type='apk' and not v_plan.allows_apk) then
        v_subscription_id := null;
        select * into v_plan from public.conversor_plans where id='free' and active=true;
      end if;
    else
      select * into v_plan from public.conversor_plans where id='free' and active=true;
    end if;
  end if;

  if v_plan.id is null then raise exception 'Plano não encontrado'; end if;
  if p_conversion_type='zip' and not v_plan.allows_zip then raise exception 'Seu plano não permite conversões ZIP'; end if;
  if p_conversion_type='apk' and not v_plan.allows_apk then raise exception 'Seu plano não permite conversões APK'; end if;
  if v_plan.max_mods_per_batch is not null and v_count > v_plan.max_mods_per_batch then
    raise exception 'Limite de mods por operação excedido';
  end if;
  if v_plan.max_file_size_mb is not null and exists (
    select 1 from unnest(p_file_sizes_mb) s where s > v_plan.max_file_size_mb
  ) then raise exception 'Cada mod do plano gratuito pode ter no máximo 70 MB'; end if;

  if v_plan.id='free' then
    insert into private.conversor_free_quota(user_id) values(v_user_id)
    on conflict(user_id) do nothing;

    select used_count, cycle_started_at, cooldown_until
      into v_used, v_cycle_started_at, v_cooldown_until
    from private.conversor_free_quota where user_id=v_user_id for update;

    if v_cooldown_until is not null and v_cooldown_until > now() then
      raise exception 'Limite gratuito esgotado. A renovação ocorrerá em %',
        to_char(v_cooldown_until at time zone 'America/Campo_Grande','DD/MM/YYYY HH24:MI');
    elsif v_cooldown_until is not null then
      update private.conversor_free_quota
      set used_count=0, cycle_started_at=now(), cooldown_until=null, updated_at=now()
      where user_id=v_user_id;
      v_used := 0;
      v_cycle_started_at := now();
    elsif v_cycle_started_at is null then
      update private.conversor_free_quota
      set cycle_started_at=now(), updated_at=now()
      where user_id=v_user_id;
      v_cycle_started_at := now();
    end if;

    select count(*)::integer into v_pending
    from public.conversor_usage
    where user_id=v_user_id and subscription_id is null
      and status='pending' and created_at >= v_cycle_started_at
      and created_at >= now()-interval '30 minutes';

    if v_used + v_pending >= 4 then
      raise exception 'Você já utilizou seus 4 créditos gratuitos compartilhados entre ZIP e APK. Aguarde a renovação de 20 horas.';
    end if;
  end if;

  insert into public.conversor_usage(user_id,subscription_id,mods_count,conversion_type,status)
  values(v_user_id,v_subscription_id,v_count,p_conversion_type,'pending')
  returning operation_id into v_operation_id;

  return jsonb_build_object(
    'authorized',true,'operation_id',v_operation_id,'plan_id',v_plan.id,
    'mods_count',v_count,'used_operations',v_used,'pending_operations',v_pending,
    'remaining',case when v_plan.id='free' then greatest(0,4-v_used-v_pending-1) else null end,
    'unlimited',v_is_owner or v_plan.id <> 'free'
  );
end;
$function$
;
