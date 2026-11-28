-- Cadastro de Distribuição (Cadastros Mestres)
-- Tabela: distribuicao
-- Atributos: ano_letivo (obrigatório), vaga_id (obrigatório, vinculado a vaga), profissional_id (obrigatório, vinculado a profissionais)
-- Chave lógica: Ano Letivo + Vaga — uma Distribuição por vaga em cada Ano Letivo
-- Identificador automático DIS-0001, DIS-0002, ...
-- RLS habilitado e políticas para usuários autenticados (mesmo padrão de excedentes_distribuicao)
-- Restrição de acesso por vínculo usuário–unidade é aplicada nos SERVIÇOS (padrão do projeto),
-- não via RLS — igual ao feito nos módulos Profissionais/Vagas/Excedentes.
-- Permissões: menu 'distribuicao' na matriz (Administrador e Operador) e para usuários existentes

-- 1. Tabela
create table if not exists public.distribuicao (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  ano_letivo integer not null check (ano_letivo >= 2020 and ano_letivo <= 2040),
  vaga_id uuid not null references public.vaga(id) on delete cascade,
  profissional_id uuid not null references public.profissionais(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint distribuicao_ano_vaga_key unique (ano_letivo, vaga_id)
);

-- 2. Sequência e trigger para identificador DIS-0001
create sequence if not exists seq_distribuicao_codigo start 1 increment 1;

create or replace function public.fn_generate_distribuicao_codigo()
returns trigger as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'DIS-' || lpad(nextval('seq_distribuicao_codigo')::text, 4, '0');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_generate_distribuicao_codigo on public.distribuicao;
create trigger trg_generate_distribuicao_codigo
  before insert on public.distribuicao
  for each row
  execute function public.fn_generate_distribuicao_codigo();

-- 3. RLS e políticas (mesmo padrão de excedentes_distribuicao)
alter table public.distribuicao enable row level security;

drop policy if exists "authenticated_select_distribuicao" on public.distribuicao;
create policy "authenticated_select_distribuicao" on public.distribuicao
  for select to authenticated using (true);

drop policy if exists "authenticated_insert_distribuicao" on public.distribuicao;
create policy "authenticated_insert_distribuicao" on public.distribuicao
  for insert to authenticated with check (true);

drop policy if exists "authenticated_update_distribuicao" on public.distribuicao;
create policy "authenticated_update_distribuicao" on public.distribuicao
  for update to authenticated using (true) with check (true);

drop policy if exists "authenticated_delete_distribuicao" on public.distribuicao;
create policy "authenticated_delete_distribuicao" on public.distribuicao
  for delete to authenticated using (true);

create index if not exists idx_distribuicao_vaga on public.distribuicao(vaga_id);
create index if not exists idx_distribuicao_profissional on public.distribuicao(profissional_id);

-- 4. Matriz de permissões: perfis Administrador e Operador
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values
  ('Administrador', 'distribuicao', 'Distribuição', true, true, true, 12),
  ('Operador', 'distribuicao', 'Distribuição', true, true, true, 12)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

-- 5. Liberar também para usuários já existentes
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select u.id, 'distribuicao', 'Distribuição', true, true, true, 12
from public.usuarios_sistema u
on conflict (usuario_id, menu_key) do nothing;
