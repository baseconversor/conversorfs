create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create table if not exists public.conversor_account_deletion_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  email text,
  last_access_at timestamptz not null,
  deleted_at timestamptz,
  inactivity_days integer not null,
  status text not null default 'pending'
    check (status in ('pending', 'deleted', 'failed')),
  error_message text,
  created_at timestamptz not null default now()
);

alter table public.conversor_account_deletion_log enable row level security;
revoke all on public.conversor_account_deletion_log from anon, authenticated;
grant select on public.conversor_account_deletion_log to authenticated;

drop policy if exists "Owner can view account deletion log"
  on public.conversor_account_deletion_log;

create policy "Owner can view account deletion log"
  on public.conversor_account_deletion_log
  for select
  to authenticated
  using ((select private.is_owner()));

comment on table public.conversor_account_deletion_log is
  'Registro de contas removidas automaticamente após 20 dias sem login. Não contém credenciais.';
