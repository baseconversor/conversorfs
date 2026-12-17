-- Restringe transições feitas pelo cliente: ele só pode encerrar o próprio chamado.
drop policy if exists "support tickets user resolve own" on public.conversor_support_tickets;
create policy "support tickets user resolve own"
on public.conversor_support_tickets for update to authenticated
using (user_id=(select auth.uid()) and status in ('open','in_progress'))
with check (user_id=(select auth.uid()) and status='resolved');

-- Mensagens de usuário só podem entrar em chamados ainda ativos.
drop policy if exists "support messages insert participants" on public.conversor_support_messages;
create policy "support messages insert participants"
on public.conversor_support_messages for insert to authenticated
with check (
  sender_id=(select auth.uid())
  and (
    (select public.conversor_is_support_admin())
    or exists (
      select 1 from public.conversor_support_tickets t
      where t.id=ticket_id and t.user_id=(select auth.uid())
        and t.status in ('open','in_progress')
    )
  )
);

-- Anexos só podem ser enviados enquanto o chamado estiver ativo.
drop policy if exists "support attachments upload participant" on storage.objects;
create policy "support attachments upload participant"
on storage.objects for insert to authenticated
with check (
  bucket_id='conversor-support'
  and array_length(storage.foldername(name),1)>=2
  and (
    (
      (storage.foldername(name))[1]=(select auth.uid())::text
      and exists(select 1 from public.conversor_support_tickets t
        where t.id::text=(storage.foldername(name))[2]
          and t.user_id=(select auth.uid()) and t.status in ('open','in_progress'))
    )
    or (
      (select public.conversor_is_support_admin())
      and exists(select 1 from public.conversor_support_tickets t
        where t.id::text=(storage.foldername(name))[2]
          and t.user_id::text=(storage.foldername(name))[1])
    )
  )
);
