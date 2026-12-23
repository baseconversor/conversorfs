create table if not exists public.conversor_update_notices (
 id smallint primary key default 1 check (id=1), version text not null, title text not null,
 subtitle text not null default '', notes text[] not null default '{}', active boolean not null default true,
 updated_at timestamptz not null default now(), updated_by uuid references auth.users(id) on delete set null
);
alter table public.conversor_update_notices enable row level security;
revoke all on table public.conversor_update_notices from public, anon, authenticated;
grant all on table public.conversor_update_notices to service_role;
create policy "service_role_manage_update_notice"
on public.conversor_update_notices
for all
to service_role
using (true)
with check (true);
insert into public.conversor_update_notices(id,version,title,subtitle,notes,active) values
(1,'1.1.0','Nova atualização disponível','Confira tudo o que chegou nesta nova versão do Conversor FS:',
array['Temas globais: modos claro e escuro e cores FS19, FS22 e FS25.','Conversores: melhorias de desempenho e estabilidade em ZIP, APK, FS22 e FS25.','Conversor de texturas: processamento em lote DDS, PNG e AST.','Editor 3D: melhorias na visualização de malhas, rodas e componentes.','Arquivos XML e i3D: ajustes nos caminhos de texturas e shaders.','ModHub: catálogo integrado e carregamento otimizado.','Aplicativo: melhorias na instalação e atualização do PWA.'],true)
on conflict(id) do nothing;