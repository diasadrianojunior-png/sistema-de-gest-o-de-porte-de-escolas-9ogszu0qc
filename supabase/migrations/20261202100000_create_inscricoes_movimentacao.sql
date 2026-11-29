-- Inscrição para Processo de Movimentação (grupo Processamento)
-- Tabela: inscricoes_movimentacao — um usuário logado se inscreve em um edital
-- aberto (fase Educação Especial ou Inscrição Geral, validada pela data atual).
-- Identificador automático INS-0001, INS-0002, ... via trigger (mesmo padrão EDI-XXXX).
-- unique (edital_id, user_id): um usuário só se inscreve UMA vez por edital.
-- RLS habilitado e políticas para usuários autenticados (mesmo padrão de editais_movimentacao).
-- Permissões: menu 'inscricao_movimentacao' na matriz (Administrador e Operador)
-- e para usuários já existentes (regra permanente).

-- 1. Tabela
create table if not exists public.inscricoes_movimentacao (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  edital_id uuid not null references public.editais_movimentacao(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  fase text not null check (fase in ('educacao_especial', 'geral')),
  concordou_termos boolean not null default true,
  created_at timestamptz not null default now(),
  constraint inscricoes_movimentacao_uma_por_edital unique (edital_id, user_id)
);

create index if not exists idx_inscricoes_mov_edital on public.inscricoes_movimentacao(edital_id);
create index if not exists idx_inscricoes_mov_usuario on public.inscricoes_movimentacao(user_id);

-- 2. Sequência e trigger para identificador INS-0001, INS-0002, ...
create sequence if not exists seq_inscricoes_movimentacao_codigo start 1 increment 1;

create or replace function public.fn_generate_inscricao_movimentacao_codigo()
returns trigger as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'INS-' || lpad(nextval('seq_inscricoes_movimentacao_codigo')::text, 4, '0');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_generate_inscricao_movimentacao_codigo on public.inscricoes_movimentacao;
create trigger trg_generate_inscricao_movimentacao_codigo
  before insert on public.inscricoes_movimentacao
  for each row
  execute function public.fn_generate_inscricao_movimentacao_codigo();

-- 3. RLS e políticas (mesmo padrão de editais_movimentacao)
alter table public.inscricoes_movimentacao enable row level security;

drop policy if exists "authenticated_select_inscricoes_movimentacao" on public.inscricoes_movimentacao;
create policy "authenticated_select_inscricoes_movimentacao" on public.inscricoes_movimentacao
  for select to authenticated using (true);

drop policy if exists "authenticated_insert_inscricoes_movimentacao" on public.inscricoes_movimentacao;
create policy "authenticated_insert_inscricoes_movimentacao" on public.inscricoes_movimentacao
  for insert to authenticated with check (true);

drop policy if exists "authenticated_update_inscricoes_movimentacao" on public.inscricoes_movimentacao;
create policy "authenticated_update_inscricoes_movimentacao" on public.inscricoes_movimentacao
  for update to authenticated using (true) with check (true);

drop policy if exists "authenticated_delete_inscricoes_movimentacao" on public.inscricoes_movimentacao;
create policy "authenticated_delete_inscricoes_movimentacao" on public.inscricoes_movimentacao
  for delete to authenticated using (true);

-- 4. Matriz de permissões: perfis Administrador e Operador
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values
  ('Administrador', 'inscricao_movimentacao', 'Inscrição para Processo de Movimentação', true, true, true, 13),
  ('Operador', 'inscricao_movimentacao', 'Inscrição para Processo de Movimentação', true, true, true, 13)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

-- 5. Liberar também para usuários já existentes (regra permanente)
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select u.id, 'inscricao_movimentacao', 'Inscrição para Processo de Movimentação', true, true, true, 13
from public.usuarios_sistema u
on conflict (usuario_id, menu_key) do nothing;
