-- Mantém a matriz de benefícios do FS22 PRO coerente com o conversor:
-- 5 mods por operação, sem limite de tamanho no plano pago.
update public.conversor_plans
set max_mods_per_batch = 5
where id = 'fs22';
