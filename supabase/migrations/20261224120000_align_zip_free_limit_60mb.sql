-- Alinha o limite gratuito ZIP/APK com a regra oficial de 60 MB por arquivo.
-- Planos pagos FS ZIP e FS Universal mantêm max_file_size_mb NULL (sem limite de tamanho).
update public.conversor_plans
set max_file_size_mb = 60
where id = 'free';

-- Atualiza a mensagem emitida pela validação central, evitando informar 100 MB.
do $$
declare
  v_definition text;
begin
  select pg_get_functiondef('public.conversor_reservar_operacao(text,numeric[])'::regprocedure)
    into v_definition;

  v_definition := replace(
    v_definition,
    'Cada mod do plano gratuito pode ter no máximo 100 MB',
    'Cada mod do plano gratuito pode ter no máximo 60 MB'
  );

  execute v_definition;
end $$;
