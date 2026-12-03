-- Módulo "Inscrição e Manifestação de Interesse na Ocupação de Funções"
-- Modelo das migrações de Editais de Movimentação (20261201100000) e
-- Inscrições de Movimentação (20261202100000): identificadores automáticos
-- (EDT-/INS-), RLS por role e permissões por menuKey.

-- ============================================================
-- 1. EDITAIS DE INSCRIÇÃO PARA OCUPAÇÃO DE FUNÇÃO
-- ============================================================
create table if not exists public.editais_ocupacao_funcoes (
  id uuid primary key default gen_random_uuid(),
  identificador text unique,
  titulo text not null,
  data_inicio_inscricao date not null,
  data_termino_inscricao date not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint editais_ocupacao_datas_validas check (data_termino_inscricao >= data_inicio_inscricao)
);

create index if not exists idx_editais_ocupacao_datas
  on public.editais_ocupacao_funcoes (data_inicio_inscricao, data_termino_inscricao);

create sequence if not exists edital_ocupacao_seq start 1;

create or replace function public.fn_generate_edital_ocupacao_codigo()
returns trigger language plpgsql as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'EDT-' || lpad(nextval('edital_ocupacao_seq')::text, 4, '0');
  end if;
  return new;
end $$;

drop trigger if exists trg_generate_edital_ocupacao_codigo on public.editais_ocupacao_funcoes;
create trigger trg_generate_edital_ocupacao_codigo
  before insert on public.editais_ocupacao_funcoes
  for each row execute function public.fn_generate_edital_ocupacao_codigo();

-- ============================================================
-- 2. VÍNCULO EDITAL ↔ FUNÇÃO
-- ============================================================
create table if not exists public.editais_ocupacao_funcoes_vinculos (
  id uuid primary key default gen_random_uuid(),
  edital_id uuid not null references public.editais_ocupacao_funcoes(id) on delete cascade,
  funcao_id uuid not null references public.funcoes(id) on delete cascade,
  created_at timestamp with time zone default now() not null,
  constraint uq_edital_ocupacao_funcao unique (edital_id, funcao_id)
);

create index if not exists idx_edital_ocupacao_vinc_edital
  on public.editais_ocupacao_funcoes_vinculos (edital_id);
create index if not exists idx_edital_ocupacao_vinc_funcao
  on public.editais_ocupacao_funcoes_vinculos (funcao_id);

-- ============================================================
-- 3. INSCRIÇÕES / MANIFESTAÇÕES DE INTERESSE NA OCUPAÇÃO DE FUNÇÃO
-- ============================================================
create table if not exists public.inscricoes_ocupacao_funcoes (
  id uuid primary key default gen_random_uuid(),
  identificador text unique,
  edital_id uuid not null references public.editais_ocupacao_funcoes(id),
  user_id uuid not null references auth.users(id),
  -- Programas da Educação Especial
  nota_ficha_avaliacao numeric,
  faltas_injustificadas_ano integer,
  pos_graduacao_eja boolean not null default false,
  -- Certificado de Pós-Graduação Lato Sensu em EJA
  carga_horaria_pos_eja integer,
  instituicao_credenciada_mec text,
  -- Processo de Ocupação de Vagas (regime de adaptação)
  regime_adaptacao boolean not null default false,
  status text not null default 'ATIVA',
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint inscricao_ocupacao_uma_por_edital unique (edital_id, user_id),
  constraint faltas_nao_negativas check (faltas_injustificadas_ano is null or faltas_injustificadas_ano >= 0),
  constraint carga_horaria_minima check (carga_horaria_pos_eja is null or carga_horaria_pos_eja >= 360)
);

create index if not exists idx_inscricoes_ocupacao_edital on public.inscricoes_ocupacao_funcoes (edital_id);
create index if not exists idx_inscricoes_ocupacao_usuario on public.inscricoes_ocupacao_funcoes (user_id);

create sequence if not exists inscricao_ocupacao_seq start 1;

create or replace function public.fn_generate_inscricao_ocupacao_codigo()
returns trigger language plpgsql as $$
begin
  if new.identificador is null or new.identificador = '' then
    new.identificador := 'INS-' || lpad(nextval('inscricao_ocupacao_seq')::text, 4, '0');
  end if;
  return new;
end $$;

drop trigger if exists trg_generate_inscricao_ocupacao_codigo on public.inscricoes_ocupacao_funcoes;
create trigger trg_generate_inscricao_ocupacao_codigo
  before insert on public.inscricoes_ocupacao_funcoes
  for each row execute function public.fn_generate_inscricao_ocupacao_codigo();

-- Processos seletivos selecionados por inscrição
create table if not exists public.inscricoes_ocupacao_processos (
  id uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null references public.inscricoes_ocupacao_funcoes(id) on delete cascade,
  processo text not null check (processo in (
    'SALA_RECURSOS_MULTIFUNCIONAIS',
    'CLASSE_ESPECIAL',
    'NAEE',
    'APOIO_PEDAGOGICO'
  )),
  created_at timestamp with time zone default now() not null,
  constraint uq_inscricao_ocupacao_processo unique (inscricao_id, processo)
);

-- Funções selecionadas por inscrição (entre as vinculadas ao edital)
create table if not exists public.inscricoes_ocupacao_funcoes_escolhidas (
  id uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null references public.inscricoes_ocupacao_funcoes(id) on delete cascade,
  funcao_id uuid not null references public.funcoes(id),
  created_at timestamp with time zone default now() not null,
  constraint uq_inscricao_ocupacao_escolha unique (inscricao_id, funcao_id)
);

-- Anexos da inscrição (padrão de metadados do sistema: nome, caminho, tamanho)
create table if not exists public.inscricoes_ocupacao_anexos (
  id uuid primary key default gen_random_uuid(),
  inscricao_id uuid not null references public.inscricoes_ocupacao_funcoes(id) on delete cascade,
  tipo text not null check (tipo in (
    'CERTIFICADO_FORMACAO_CONTINUADA',
    'CERTIFICADO_POS_EJA',
    'HISTORICO_ESCOLAR',
    'LAUDO_MEDICO',
    'INSPECAO_MEDICA'
  )),
  nome text not null,
  caminho text not null,
  tamanho_bytes bigint not null default 0,
  created_at timestamp with time zone default now() not null,
  constraint uq_inscricao_ocupacao_anexo unique (inscricao_id, tipo)
);

-- ============================================================
-- 4. RLS
-- ============================================================
alter table public.editais_ocupacao_funcoes enable row level security;
alter table public.editais_ocupacao_funcoes_vinculos enable row level security;
alter table public.inscricoes_ocupacao_funcoes enable row level security;
alter table public.inscricoes_ocupacao_processos enable row level security;
alter table public.inscricoes_ocupacao_funcoes_escolhidas enable row level security;
alter table public.inscricoes_ocupacao_anexos enable row level security;

-- Padrão do projeto (20261022120500): administrador ativo identificado em usuarios_sistema
create or replace function public.eh_admin_sistema() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios_sistema u
    where (u.user_id = auth.uid() or u.email = auth.jwt()->>'email')
      and u.perfil = 'Administrador'
      and u.estado = 'Ativo'
  );
$$;

-- Editais: qualquer autenticado lê; escrever exige papel administrativo
create policy "authenticated_select_editais_ocupacao" on public.editais_ocupacao_funcoes
  for select to authenticated using (true);
create policy "admin_insert_editais_ocupacao" on public.editais_ocupacao_funcoes
  for insert to authenticated with check (public.eh_admin_sistema());
create policy "admin_update_editais_ocupacao" on public.editais_ocupacao_funcoes
  for update to authenticated using (public.eh_admin_sistema());
create policy "admin_delete_editais_ocupacao" on public.editais_ocupacao_funcoes
  for delete to authenticated using (public.eh_admin_sistema());

create policy "authenticated_select_edital_ocupacao_vinculos" on public.editais_ocupacao_funcoes_vinculos
  for select to authenticated using (true);
create policy "admin_write_edital_ocupacao_vinculos" on public.editais_ocupacao_funcoes_vinculos
  for all to authenticated using (public.eh_admin_sistema()) with check (public.eh_admin_sistema());

-- Inscrições: o candidato gerencia as próprias; admin vê tudo
create policy "usuario_select_proprias_inscricoes_ocupacao" on public.inscricoes_ocupacao_funcoes
  for select to authenticated
  using (user_id = auth.uid() or public.eh_admin_sistema());
create policy "usuario_insert_proprias_inscricoes_ocupacao" on public.inscricoes_ocupacao_funcoes
  for insert to authenticated with check (user_id = auth.uid());
create policy "usuario_update_proprias_inscricoes_ocupacao" on public.inscricoes_ocupacao_funcoes
  for update to authenticated
  using (user_id = auth.uid() or public.eh_admin_sistema());
create policy "usuario_delete_proprias_inscricoes_ocupacao" on public.inscricoes_ocupacao_funcoes
  for delete to authenticated
  using (user_id = auth.uid() or public.eh_admin_sistema());

create policy "inscricao_select_processos_ocupacao" on public.inscricoes_ocupacao_processos
  for select to authenticated using (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  );
create policy "inscricao_write_processos_ocupacao" on public.inscricoes_ocupacao_processos
  for all to authenticated using (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  ) with check (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  );

create policy "inscricao_select_escolhas_ocupacao" on public.inscricoes_ocupacao_funcoes_escolhidas
  for select to authenticated using (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  );
create policy "inscricao_write_escolhas_ocupacao" on public.inscricoes_ocupacao_funcoes_escolhidas
  for all to authenticated using (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  ) with check (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  );

create policy "inscricao_select_anexos_ocupacao" on public.inscricoes_ocupacao_anexos
  for select to authenticated using (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  );
create policy "inscricao_write_anexos_ocupacao" on public.inscricoes_ocupacao_anexos
  for all to authenticated using (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  ) with check (
    exists (
      select 1 from public.inscricoes_ocupacao_funcoes i
      where i.id = inscricao_id and (i.user_id = auth.uid() or public.eh_admin_sistema())
    )
  );

-- ============================================================
-- 5. PERMISSÕES (matriz) — liberado para operadores já existentes
-- ============================================================
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select v.perfil, v.menu_key, v.menu_label, v.pode_ver, v.pode_editar, true, v.ordem
from (values
  ('Administrador', 'editais_ocupacao_funcoes', 'Editais de Ocupação de Funções', true, true, 11),
  ('Administrador', 'inscricao_ocupacao_funcoes', 'Inscrição e Manifestação de Interesse na Ocupação de Funções', true, true, 13),
  ('Operador', 'editais_ocupacao_funcoes', 'Editais de Ocupação de Funções', true, true, 11),
  ('Operador', 'inscricao_ocupacao_funcoes', 'Inscrição e Manifestação de Interesse na Ocupação de Funções', true, true, 13)
) as v(perfil, menu_key, menu_label, pode_ver, pode_editar, ordem)
where not exists (
  select 1 from public.permissoes_perfil p
  where p.perfil = v.perfil and p.menu_key = v.menu_key
);

-- Para usuários existentes (permissoes_usuario): insere a nova entrada espelhando
-- o acesso que o usuário já tem à Inscrição para Processo de Movimentação.
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select base.usuario_id, v.menu_key, v.menu_label, base.pode_ver, base.pode_editar, true, v.ordem
from (values
  ('editais_ocupacao_funcoes', 'Editais de Ocupação de Funções', 11),
  ('inscricao_ocupacao_funcoes', 'Inscrição e Manifestação de Interesse na Ocupação de Funções', 13)
) as v(menu_key, menu_label, ordem)
join (
  select pu.usuario_id, pu.pode_ver, pu.pode_editar
  from public.permissoes_usuario pu
  join public.usuarios_sistema us on us.id = pu.usuario_id
  where pu.menu_key = 'inscricao_movimentacao'
    and us.perfil = 'Operador'
) base on true
where not exists (
  select 1 from public.permissoes_usuario pu
  where pu.usuario_id = base.usuario_id and pu.menu_key = v.menu_key
);

-- Perfil "Profissional Candidato": matriz restrita — apenas os módulos de inscrição
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select 'Profissional Candidato', v.menu_key, v.menu_label, true, true, true, v.ordem
from (values
  ('inscricao_ocupacao_funcoes', 'Inscrição e Manifestação de Interesse na Ocupação de Funções', 13)
) as v(menu_key, menu_label, ordem)
where not exists (
  select 1 from public.permissoes_perfil p
  where p.perfil = 'Profissional Candidato' and p.menu_key = v.menu_key
);
