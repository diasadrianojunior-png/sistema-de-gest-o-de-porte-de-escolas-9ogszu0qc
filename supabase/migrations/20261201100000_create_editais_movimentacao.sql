-- Cadastro de Editais de Movimentação (Cadastros Mestres)
-- Tabela: editais_movimentacao + tabela de junção editais_movimentacao_cargos (N:N com cargos)
-- Atributos: ano_letivo (obrigatório), numero_edital (obrigatório), datas de inscrição
-- (educação especial e geral, início/término, todas obrigatórias), arquivo do edital oficial (PDF no storage)
-- Identificador automático EDI-0001, EDI-0002, ... via trigger (mesmo padrão dos Excedentes)
-- RLS habilitado e políticas para usuários autenticados (mesmo padrão de excedentes_distribuicao)
-- Permissões: menu 'editais_movimentacao' na matriz (Administrador e Operador) e para usuários existentes

-- 1. Tabela principal
create table if not exists public.editais_movimentacao (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  ano_letivo integer not null,
  numero_edital text not null,
  data_inicio_inscricao_educacao_especial date not null,
  data_termino_inscricao_educacao_especial date not null,
  data_inicio_inscricao_geral date not null,
  data_termino_inscricao_geral date not null,
  arquivo_nome text,
  arquivo_path text,
  arquivo_tamanho_bytes bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint editais_movimentacao_ano_numero_key unique (ano_letivo, numero_edital)
);

-- 2. Tabela de junção N:N com cargos
create table if not exists public.editais_movimentacao_cargos (
  id uuid primary key default gen_random_uuid(),
  edital_id uuid not null references public.editais_movimentacao(id) on delete cascade,
  cargo_id uuid not null references public.cargos(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint editais_movimentacao_cargos_unica unique (edital_id, cargo_id)
);

create index if not exists idx_editais_cargos_cargo on public.editais_movimentacao_cargos(cargo_id);
create index if not exists idx_editais_cargos_edital on public.editais_movimentacao_cargos(edital_id);

-- 3. Sequência e trigger para identificador EDI-XXXX
create sequence if not exists seq_editais_movimentacao_codigo start 1 increment 1;

create or replace function public.fn_generate_edital_movimentacao_codigo()
returns trigger as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'EDI-' || lpad(nextval('seq_editais_movimentacao_codigo')::text, 4, '0');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_generate_edital_movimentacao_codigo on public.editais_movimentacao;
create trigger trg_generate_edital_movimentacao_codigo
  before insert on public.editais_movimentacao
  for each row
  execute function public.fn_generate_edital_movimentacao_codigo();

-- 4. Validação de datas no banco: término nunca menor que o início
create or replace function public.fn_validate_edital_datas()
returns trigger as $$
begin
  if new.data_termino_inscricao_educacao_especial < new.data_inicio_inscricao_educacao_especial then
    raise exception 'Data de Término da Inscrição para Educação Especial não pode ser menor que a Data de Início.';
  end if;
  if new.data_termino_inscricao_geral < new.data_inicio_inscricao_geral then
    raise exception 'Data de Término da Inscrição Geral não pode ser menor que a Data de Início.';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_validate_edital_datas on public.editais_movimentacao;
create trigger trg_validate_edital_datas
  before insert or update on public.editais_movimentacao
  for each row
  execute function public.fn_validate_edital_datas();

-- 5. RLS e políticas (mesmo padrão de excedentes_distribuicao)
alter table public.editais_movimentacao enable row level security;
alter table public.editais_movimentacao_cargos enable row level security;

drop policy if exists "authenticated_select_editais_movimentacao" on public.editais_movimentacao;
create policy "authenticated_select_editais_movimentacao" on public.editais_movimentacao
  for select to authenticated using (true);

drop policy if exists "authenticated_insert_editais_movimentacao" on public.editais_movimentacao;
create policy "authenticated_insert_editais_movimentacao" on public.editais_movimentacao
  for insert to authenticated with check (true);

drop policy if exists "authenticated_update_editais_movimentacao" on public.editais_movimentacao;
create policy "authenticated_update_editais_movimentacao" on public.editais_movimentacao
  for update to authenticated using (true) with check (true);

drop policy if exists "authenticated_delete_editais_movimentacao" on public.editais_movimentacao;
create policy "authenticated_delete_editais_movimentacao" on public.editais_movimentacao
  for delete to authenticated using (true);

drop policy if exists "authenticated_select_editais_cargos" on public.editais_movimentacao_cargos;
create policy "authenticated_select_editais_cargos" on public.editais_movimentacao_cargos
  for select to authenticated using (true);

drop policy if exists "authenticated_insert_editais_cargos" on public.editais_movimentacao_cargos;
create policy "authenticated_insert_editais_cargos" on public.editais_movimentacao_cargos
  for insert to authenticated with check (true);

drop policy if exists "authenticated_update_editais_cargos" on public.editais_movimentacao_cargos;
create policy "authenticated_update_editais_cargos" on public.editais_movimentacao_cargos
  for update to authenticated using (true) with check (true);

drop policy if exists "authenticated_delete_editais_cargos" on public.editais_movimentacao_cargos;
create policy "authenticated_delete_editais_cargos" on public.editais_movimentacao_cargos
  for delete to authenticated using (true);

create index if not exists idx_editais_ano_letivo on public.editais_movimentacao(ano_letivo);

-- 6. Matriz de permissões: perfis Administrador e Operador
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values
  ('Administrador', 'editais_movimentacao', 'Editais de Movimentação', true, true, true, 12),
  ('Operador', 'editais_movimentacao', 'Editais de Movimentação', true, true, true, 12)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

-- 7. Liberar também para usuários já existentes
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select u.id, 'editais_movimentacao', 'Editais de Movimentação', true, true, true, 12
from public.usuarios_sistema u
on conflict (usuario_id, menu_key) do nothing;
