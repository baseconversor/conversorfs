-- Permite que cada autor edite somente os próprios mods já publicados.
-- O ID do autor permanece imutável durante a edição.
drop policy if exists conversor_mods_update_publisher_or_owner on public.conversor_mods;
drop policy if exists conversor_mods_update_owner_only on public.conversor_mods;
drop policy if exists conversor_mods_update_author_own on public.conversor_mods;

create policy conversor_mods_update_author_own
on public.conversor_mods
for update
to authenticated
using (user_id = (select auth.uid()) and status = 'approved')
with check (user_id = (select auth.uid()) and status = 'approved');
