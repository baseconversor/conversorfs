-- Security hardening applied directly to the production database on 2026-12-11.
-- The legacy FS22 password RPC was not referenced by the current application.
-- Disable it and remove the embedded credential rather than leaving a public verifier.
CREATE OR REPLACE FUNCTION public.verificar_senha_fs22(senha_digitada text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT false;
$function$;

REVOKE ALL ON FUNCTION public.verificar_senha_fs22(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_conversor_mod_downloads(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.conversor_finalizar_operacao(uuid, integer) FROM PUBLIC, anon;
