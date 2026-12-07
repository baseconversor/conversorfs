-- Web Push subscriptions for Conversor FS.
-- The VAPID keypair is stored separately in Supabase Vault and must never be committed.
create table if not exists public.conversor_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists conversor_push_subscriptions_user_id_idx
  on public.conversor_push_subscriptions(user_id);

alter table public.conversor_push_subscriptions enable row level security;
revoke all on table public.conversor_push_subscriptions from anon, authenticated;
grant select, insert, update, delete on table public.conversor_push_subscriptions to authenticated;
grant all on table public.conversor_push_subscriptions to service_role;

drop policy if exists "Users manage their own push subscriptions" on public.conversor_push_subscriptions;
create policy "Users manage their own push subscriptions"
  on public.conversor_push_subscriptions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.get_conversor_push_vapid()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret::jsonb
  from vault.decrypted_secrets
  where name = 'conversor_fs_webpush_vapid'
  limit 1
$$;

revoke all on function public.get_conversor_push_vapid() from public, anon, authenticated;
grant execute on function public.get_conversor_push_vapid() to service_role;
