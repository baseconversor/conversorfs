-- Catálogo de metadados da biblioteca de rodas FS22.
-- A classificação é conservadora e baseada na pasta/família; não declara compatibilidade absoluta com um veículo.
create table if not exists public.fs22_wheel_catalog_metadata (
  path text primary key references public.fs22_wheel_catalog(path) on delete cascade,
  brand text not null,
  family text,
  model text not null,
  category text not null,
  classification_method text not null default 'path_family',
  confidence text not null default 'low' check (confidence in ('high','medium','low')),
  compatibility_note text,
  reviewed boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.fs22_wheel_catalog_metadata enable row level security;
revoke all on table public.fs22_wheel_catalog_metadata from anon, public;
grant select on public.fs22_wheel_catalog_metadata to authenticated;
drop policy if exists "FS22 wheel metadata readable by owner" on public.fs22_wheel_catalog_metadata;
create policy "FS22 wheel metadata readable by owner"
  on public.fs22_wheel_catalog_metadata
  for select to authenticated
  using (exists (
    select 1 from public.user_tags ut
    where ut.user_id = (select auth.uid()) and ut.tag = 'dono'
  ));
create index if not exists fs22_wheel_catalog_metadata_category_brand_idx
  on public.fs22_wheel_catalog_metadata(category, brand);
insert into public.fs22_wheel_catalog_metadata
  (path, brand, family, model, category, classification_method, confidence, compatibility_note, updated_at)
select
  c.path,
  lower(split_part(c.path, '/', 4)),
  split_part(c.path, '/', 5),
  regexp_replace(regexp_replace(c.path, '^.*/', ''), '\.xml$', '', 'i'),
  case
    when split_part(c.path, '/', 5) ~* '^(truck|lorry|lkw)$' then 'trucks'
    when split_part(c.path, '/', 5) ~* '^atv$' then 'utility'
    when split_part(c.path, '/', 5) ~* '^implement$' then 'implements'
    when split_part(c.path, '/', 5) ~* '^seedhawk$' then 'seeders'
    when split_part(c.path, '/', 5) ~* 'forestry' then 'forestry'
    when split_part(c.path, '/', 5) ~* '^(tm[0-9]+|sft|tri2|t404|t510|t421|agribib2?|axiobib2?|cerexbib2?|megaxbib|machxbib|cargoxbib(hf|hd)?|twinradial|aw[0-9]+|th[0-9]+|yieldbib|sk[0-9]+|fl[0-9]+|tr[0-9]+|superalltraction)$' then 'agricultural'
    else 'unclassified'
  end,
  'path_family',
  case
    when split_part(c.path, '/', 5) ~* '^(truck|lorry|lkw|atv|implement)$' then 'high'
    when split_part(c.path, '/', 5) ~* '^(seedhawk|.*forestry.*|tm[0-9]+|sft|tri2|t404|t510|t421|agribib2?|axiobib2?|cerexbib2?|megaxbib|machxbib|cargoxbib(hf|hd)?|twinradial|aw[0-9]+|th[0-9]+|yieldbib|sk[0-9]+|fl[0-9]+|tr[0-9]+|superalltraction)$' then 'medium'
    else 'low'
  end,
  'Inferido pelo diretório/família do XML. Não confirma sozinho compatibilidade com um veículo específico.',
  now()
from public.fs22_wheel_catalog c
on conflict (path) do update set
  brand = excluded.brand,
  family = excluded.family,
  model = excluded.model,
  category = excluded.category,
  classification_method = excluded.classification_method,
  confidence = excluded.confidence,
  compatibility_note = excluded.compatibility_note,
  updated_at = now();
