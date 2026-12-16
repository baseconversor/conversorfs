-- Conversor FS support chat (executed in production on 2026-12-16)
create table if not exists public.conversor_support_tickets (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 subject text not null default 'Atendimento', category text not null default 'suporte' check(category in ('suporte','reclamacao','erro_conversor','pagamento','conta','outro')),
 status text not null default 'open' check(status in ('open','in_progress','resolved','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_message_at timestamptz not null default now()
);
create table if not exists public.conversor_support_messages (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.conversor_support_tickets(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade, body text not null check(char_length(body) between 1 and 5000), created_at timestamptz not null default now()
);
create index if not exists conversor_support_tickets_user_last_idx on public.conversor_support_tickets(user_id,last_message_at desc);
create index if not exists conversor_support_messages_ticket_created_idx on public.conversor_support_messages(ticket_id,created_at);
alter table public.conversor_support_tickets enable row level security;
alter table public.conversor_support_messages enable row level security;
grant select,insert,update on public.conversor_support_tickets to authenticated;
grant select,insert on public.conversor_support_messages to authenticated;
create or replace function public.conversor_is_support_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_tags t where t.user_id=(select auth.uid()) and lower(t.tag)='dono')
 or exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and lower(r.role) in ('owner','admin'));
$$;
revoke all on function public.conversor_is_support_admin() from public,anon;
grant execute on function public.conversor_is_support_admin() to authenticated;
drop policy if exists "support tickets read own or admin" on public.conversor_support_tickets;
create policy "support tickets read own or admin" on public.conversor_support_tickets for select to authenticated using(user_id=(select auth.uid()) or (select public.conversor_is_support_admin()));
drop policy if exists "support tickets create own" on public.conversor_support_tickets;
create policy "support tickets create own" on public.conversor_support_tickets for insert to authenticated with check(user_id=(select auth.uid()));
drop policy if exists "support tickets admin update" on public.conversor_support_tickets;
create policy "support tickets admin update" on public.conversor_support_tickets for update to authenticated using((select public.conversor_is_support_admin())) with check((select public.conversor_is_support_admin()));
drop policy if exists "support messages read ticket participants" on public.conversor_support_messages;
create policy "support messages read ticket participants" on public.conversor_support_messages for select to authenticated using((select public.conversor_is_support_admin()) or exists(select 1 from public.conversor_support_tickets t where t.id=ticket_id and t.user_id=(select auth.uid())));
drop policy if exists "support messages insert participants" on public.conversor_support_messages;
create policy "support messages insert participants" on public.conversor_support_messages for insert to authenticated with check(sender_id=(select auth.uid()) and ((select public.conversor_is_support_admin()) or exists(select 1 from public.conversor_support_tickets t where t.id=ticket_id and t.user_id=(select auth.uid()) and t.status<>'closed')));
revoke update on public.conversor_support_messages from authenticated;
create or replace function public.conversor_support_touch_ticket() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.conversor_support_tickets set last_message_at=new.created_at,updated_at=now() where id=new.ticket_id; return new; end; $$;
revoke all on function public.conversor_support_touch_ticket() from public,anon,authenticated;
drop trigger if exists conversor_support_message_touch on public.conversor_support_messages;
create trigger conversor_support_message_touch after insert on public.conversor_support_messages for each row execute function public.conversor_support_touch_ticket();
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversor_support_messages') then alter publication supabase_realtime add table public.conversor_support_messages; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversor_support_tickets') then alter publication supabase_realtime add table public.conversor_support_tickets; end if;
end $$;