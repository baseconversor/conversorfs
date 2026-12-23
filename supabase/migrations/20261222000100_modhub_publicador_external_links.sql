-- Mod Hub: somente publicadores com tag explícita enviam mods; dono modera.
-- Helper privado: não expõe uma função SECURITY DEFINER no schema public.
create or replace function private.can_publish_mod()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1 from public.user_tags
       where user_id = (select auth.uid()) and tag = 'publicador'
     );
$$;
revoke all on function private.can_publish_mod() from public, anon;
grant execute on function private.can_publish_mod() to authenticated;

-- Remove políticas antigas permissivas que poderiam se combinar por OR.
drop policy if exists conversor_mods_insert_owner_only on public.conversor_mods;
drop policy if exists conversor_mods_insert_publishers on public.conversor_mods;
drop policy if exists conversor_mods_update_author_own on public.conversor_mods;
drop policy if exists conversor_mods_update_owner_only on public.conversor_mods;
drop policy if exists conversor_mods_approve_pending_owner on public.conversor_mods;
drop policy if exists conversor_mods_delete_own_or_owner on public.conversor_mods;
drop policy if exists conversor_mods_delete_owner_only on public.conversor_mods;

-- A função pública antiga aceitava dono e uma tag legada; não será mais usada.
revoke all on function public.can_publish_mod() from public, anon, authenticated;
drop function public.can_publish_mod();

create policy conversor_mods_insert_publishers on public.conversor_mods
for insert to authenticated
with check (
  (select private.can_publish_mod())
  and user_id = (select auth.uid())
  and status = 'pending'
  and link ~* '^https://(drive\.google\.com|docs\.google\.com|mediafire\.com|www\.mediafire\.com|mega\.nz|www\.mega\.nz)(/|$)'
  and (link_zip is null or link_zip ~* '^https://(drive\.google\.com|docs\.google\.com|mediafire\.com|www\.mediafire\.com|mega\.nz|www\.mega\.nz)(/|$)')
  and (link_apk is null or link_apk ~* '^https://(drive\.google\.com|docs\.google\.com|mediafire\.com|www\.mediafire\.com|mega\.nz|www\.mega\.nz)(/|$)')
);

create policy conversor_mods_approve_pending_owner on public.conversor_mods
for update to authenticated
using ((select private.is_owner()) and status = 'pending')
with check ((select private.is_owner()) and status in ('approved','rejected'));

create policy conversor_mods_delete_owner_only on public.conversor_mods
for delete to authenticated using ((select private.is_owner()));
