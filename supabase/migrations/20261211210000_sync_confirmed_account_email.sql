-- Sincroniza o e-mail real confirmado do Supabase Auth com o identificador
-- utilizado pelo sistema legado de perfis, sem alterar o UUID da conta.
CREATE OR REPLACE FUNCTION public.sync_account_auth_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email
     AND NEW.email IS NOT NULL
     AND NEW.email !~* '@accounts\.conversorfs\.app$'
     AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE private_auth.account_profiles
       SET auth_email = NEW.email,
           updated_at = now()
     WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS on_auth_email_confirmed_sync_account ON auth.users;
CREATE TRIGGER on_auth_email_confirmed_sync_account
AFTER UPDATE OF email, email_confirmed_at ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.sync_account_auth_email();

REVOKE ALL ON FUNCTION public.sync_account_auth_email() FROM PUBLIC, anon, authenticated;
