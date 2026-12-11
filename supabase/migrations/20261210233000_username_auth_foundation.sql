create schema if not exists private_auth;
revoke all on schema private_auth from public, anon, authenticated;
grant usage on schema private_auth to service_role;

create table if not exists private_auth.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  used_at timestamptz,
  invalidated_at timestamptz,
  failed_attempts integer not null default 0 check (failed_attempts >= 0)
);
create index if not exists recovery_codes_user_active_idx
  on private_auth.recovery_codes(user_id, created_at desc)
  where used_at is null and invalidated_at is null;

create table if not exists private_auth.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_key_hash text not null unique,
  device_label text not null default 'Dispositivo',
  is_primary boolean not null default false,
  authorized_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists devices_user_active_idx
  on private_auth.devices(user_id, last_seen_at desc)
  where revoked_at is null;

create table if not exists private_auth.login_attempts (
  id bigint generated always as identity primary key,
  username_normalized text not null,
  source_hash text not null,
  succeeded boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_lookup_idx
  on private_auth.login_attempts(username_normalized, source_hash, created_at desc);

create table if not exists private_auth.device_authorizations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_key_hash text not null,
  device_label text not null default 'Dispositivo',
  authorized_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '15 minutes')
);
create index if not exists device_authorizations_user_pending_idx
  on private_auth.device_authorizations(user_id, expires_at)
  where consumed_at is null;

alter table private_auth.recovery_codes enable row level security;
alter table private_auth.devices enable row level security;
alter table private_auth.login_attempts enable row level security;
alter table private_auth.device_authorizations enable row level security;

revoke all on all tables in schema private_auth from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema private_auth to service_role;
grant usage, select on all sequences in schema private_auth to service_role;
