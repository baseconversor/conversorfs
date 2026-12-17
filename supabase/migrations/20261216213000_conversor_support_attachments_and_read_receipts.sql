-- Integração do atendimento: anexos privados, dados do solicitante e recibos de leitura.
alter table public.conversor_support_tickets
  add column if not exists customer_name text,
  add column if not exists customer_email text;

alter table public.conversor_support_messages
  add column if not exists attachment jsonb;

grant update(status) on public.conversor_support_tickets to authenticated;
drop policy if exists "support tickets user resolve own" on public.conversor_support_tickets;
create policy "support tickets user resolve own"
on public.conversor_support_tickets for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and status in ('open','resolved'));

grant update(read_at) on public.conversor_support_messages to authenticated;
drop policy if exists "support messages mark received as read" on public.conversor_support_messages;
create policy "support messages mark received as read"
on public.conversor_support_messages for update to authenticated
using (
  sender_id <> (select auth.uid())
  and (
    (select public.conversor_is_support_admin())
    or exists (
      select 1 from public.conversor_support_tickets t
      where t.id = ticket_id and t.user_id = (select auth.uid())
    )
  )
)
with check (
  sender_id <> (select auth.uid())
  and (
    (select public.conversor_is_support_admin())
    or exists (
      select 1 from public.conversor_support_tickets t
      where t.id = ticket_id and t.user_id = (select auth.uid())
    )
  )
);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values (
  'conversor-support','conversor-support',false,20971520,
  array['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/zip','application/x-zip-compressed','application/octet-stream','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;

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
          and t.user_id=(select auth.uid()) and t.status<>'closed')
    )
    or (
      (select public.conversor_is_support_admin())
      and exists(select 1 from public.conversor_support_tickets t
        where t.id::text=(storage.foldername(name))[2]
          and t.user_id::text=(storage.foldername(name))[1])
    )
  )
);

drop policy if exists "support attachments read participant" on storage.objects;
create policy "support attachments read participant"
on storage.objects for select to authenticated
using (
  bucket_id='conversor-support'
  and array_length(storage.foldername(name),1)>=2
  and (
    (
      (storage.foldername(name))[1]=(select auth.uid())::text
      and exists(select 1 from public.conversor_support_tickets t
        where t.id::text=(storage.foldername(name))[2] and t.user_id=(select auth.uid()))
    )
    or (
      (select public.conversor_is_support_admin())
      and exists(select 1 from public.conversor_support_tickets t
        where t.id::text=(storage.foldername(name))[2]
          and t.user_id::text=(storage.foldername(name))[1])
    )
  )
);
