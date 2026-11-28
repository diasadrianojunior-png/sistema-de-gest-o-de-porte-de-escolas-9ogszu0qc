-- Cadastro de Excedentes da Distribuição (Cadastros Mestres)
-- Tabela: excedentes_distribuicao
-- Atributos: ano_letivo (obrigatório), profissional_id (obrigatório, vinculado a profissionais)
-- Unicidade: (ano_letivo, profissional_id) — não pode existir mais de um registro com o mesmo par
-- Identificador automático EXC-0001, EXC-0002, ...
-- RLS habilitado e políticas para usuários autenticados (mesmo padrão de especializacoes)
-- Permissões: menu 'excedentes_distribuicao' na matriz (Administrador e Operador) e para usuários existentes

-- 1. Tabela
create table if not exists public.excedentes_distribuicao (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  ano_letivo integer not null,
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint excedentes_distribuicao_ano_profissional_key unique (ano_letivo, profissional_id)
);

-- 2. Sequência e trigger para identificador EXC-0001
create sequence if not exists seq_excedentes_distribuicao_codigo start 1 increment 1;

create or replace function public.fn_generate_excedente_distribuicao_codigo()
returns trigger as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'EXC-' || lpad(nextval('seq_excedentes_distribuicao_codigo')::text, 4, '0');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_generate_excedente_distribuicao_codigo on public.excedentes_distribuicao;
create trigger trg_generate_excedente_distribuicao_codigo
  before insert on public.excedentes_distribuicao
  for each row
  execute function public.fn_generate_excedente_distribuicao_codigo();

-- 3. RLS e políticas (mesmo padrão de especializacoes)
alter table public.excedentes_distribuicao enable row level security;

drop policy if exists "authenticated_select_excedentes_distribuicao" on public.excedentes_distribuicao;
create policy "authenticated_select_excedentes_distribuicao" on public.excedentes_distribuicao
  for select to authenticated using (true);

drop policy if exists "authenticated_insert_excedentes_distribuicao" on public.excedentes_distribuicao;
create policy "authenticated_insert_excedentes_distribuicao" on public.excedentes_distribuicao
  for insert to authenticated with check (true);

drop policy if exists "authenticated_update_excedentes_distribuicao" on public.excedentes_distribuicao;
create policy "authenticated_update_excedentes_distribuicao" on public.excedentes_distribuicao
  for update to authenticated using (true) with check (true);

drop policy if exists "authenticated_delete_excedentes_distribuicao" on public.excedentes_distribuicao;
create policy "authenticated_delete_excedentes_distribuicao" on public.excedentes_distribuicao
  for delete to authenticated using (true);

create index if not exists idx_excedentes_distribuicao_profissional on public.excedentes_distribuicao(profissional_id);

-- 4. Matriz de permissões: perfis Administrador e Operador
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values
  ('Administrador', 'excedentes_distribuicao', 'Excedentes da Distribuição', true, true, true, 12),
  ('Operador', 'excedentes_distribuicao', 'Excedentes da Distribuição', true, true, true, 12)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

-- 5. Liberar também para usuários já existentes
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select u.id, 'excedentes_distribuicao', 'Excedentes da Distribuição', true, true, true, 12
from public.usuarios_sistema u
on conflict (usuario_id, menu_key) do nothing;
