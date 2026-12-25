do $$
declare
  v_name text;
  v_def text;
  v_names text[] := array[
    'public.conversor_reservar_operacao(text,numeric[])',
    'public.conversor_status_limite_gratuito(text)',
    'public.conversor_finalizar_operacao(uuid,integer)',
    'public.fs22_reservar_credito(numeric)',
    'public.fs22_status_creditos()'
  ];
begin
  foreach v_name in array v_names loop
    v_def := pg_get_functiondef(v_name::regprocedure);
    v_def := replace(v_def, 'v_is_owner := private.is_owner();', 'v_is_owner := false;');
    v_def := replace(v_def, 'if private.is_owner() then return jsonb_build_object', 'if false then return jsonb_build_object');
    v_def := replace(v_def, 'not private.is_owner()', 'not false');
    v_def := replace(v_def, 'coalesce(private.is_owner(),false)', 'false');
    execute v_def;
  end loop;
end $$;