-- Manifestação de Interesse (grupo Processamento)
-- Tabela: manifestacao_interesse — o usuário (perfil Profissional Candidato)
-- manifesta interesse em até 3 vagas abertas do SEU cargo, em um edital em que
-- está inscrito e com período de inscrição aberto, definindo a prioridade
-- (1 = maior prioridade) de cada escolha.
-- Identificador automático MAN-0001, MAN-0002, ... via trigger (mesmo padrão INS-XXXX).
-- UNIQUE (usuario_id, edital_id, vaga_id): a mesma vaga não pode ser escolhida duas vezes.
-- UNIQUE (usuario_id, edital_id, prioridade): cada prioridade é única por usuário/edital.
-- RLS habilitado: o usuário só vê/opera as PRÓPRIAS linhas (usuario_id = auth.uid()).
-- Permissões: menu 'manifestacao_interesse' na matriz (Administrador, Operador e
-- Profissional Candidato) e para usuários já existentes (regra permanente).

-- 1. Tabela
create table if not exists public.manifestacao_interesse (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  edital_id uuid not null references public.editais_movimentacao(id) on delete cascade,
  vaga_id uuid not null references public.vaga(id) on delete cascade,
  prioridade integer not null check (prioridade between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint manifestacao_interesse_uma_por_vaga unique (usuario_id, edital_id, vaga_id),
  constraint manifestacao_interesse_prioridade_unica unique (usuario_id, edital_id, prioridade)
);

create index if not exists idx_manifestacao_interesse_edital on public.manifestacao_interesse(edital_id);
create index if not exists idx_manifestacao_interesse_usuario on public.manifestacao_interesse(usuario_id);
create index if not exists idx_manifestacao_interesse_vaga on public.manifestacao_interesse(vaga_id);

-- 2. Sequência e trigger para identificador MAN-0001, MAN-0002, ...
create sequence if not exists seq_manifestacao_interesse_codigo start 1 increment 1;

create or replace function public.fn_generate_manifestacao_interesse_codigo()
returns trigger as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'MAN-' || lpad(nextval('seq_manifestacao_interesse_codigo')::text, 4, '0');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_generate_manifestacao_interesse_codigo on public.manifestacao_interesse;
create trigger trg_generate_manifestacao_interesse_codigo
  before insert on public.manifestacao_interesse
  for each row
  execute function public.fn_generate_manifestacao_interesse_codigo();

-- 3. RLS e políticas: o usuário só vê e opera as PRÓPRIAS linhas
alter table public.manifestacao_interesse enable row level security;

drop policy if exists "usuario_select_proprias_manifestacoes" on public.manifestacao_interesse;
create policy "usuario_select_proprias_manifestacoes" on public.manifestacao_interesse
  for select to authenticated using (usuario_id = auth.uid());

drop policy if exists "usuario_insert_proprias_manifestacoes" on public.manifestacao_interesse;
create policy "usuario_insert_proprias_manifestacoes" on public.manifestacao_interesse
  for insert to authenticated with check (usuario_id = auth.uid());

drop policy if exists "usuario_update_proprias_manifestacoes" on public.manifestacao_interesse;
create policy "usuario_update_proprias_manifestacoes" on public.manifestacao_interesse
  for update to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

drop policy if exists "usuario_delete_proprias_manifestacoes" on public.manifestacao_interesse;
create policy "usuario_delete_proprias_manifestacoes" on public.manifestacao_interesse
  for delete to authenticated using (usuario_id = auth.uid());

-- 4. Matriz de permissões: perfis Administrador, Operador e Profissional Candidato
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values
  ('Administrador', 'manifestacao_interesse', 'Manifestação de Interesse', true, true, true, 13),
  ('Operador', 'manifestacao_interesse', 'Manifestação de Interesse', true, true, true, 13),
  ('Profissional Candidato', 'manifestacao_interesse', 'Manifestação de Interesse', true, true, true, 13)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = excluded.pode_editar,
      suporta_edicao = true;

-- 5. Liberar também para usuários já existentes (regra permanente).
--    Operadores/Administradores: Pode Ver/Editar; Profissional Candidato: Pode Ver.
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select
  u.id,
  'manifestacao_interesse',
  'Manifestação de Interesse',
  true,
  (u.perfil <> 'Profissional Candidato'::text),
  true,
  13
from public.usuarios_sistema u
on conflict (usuario_id, menu_key) do nothing;
