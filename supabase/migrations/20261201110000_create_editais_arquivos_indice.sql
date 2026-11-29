-- Índice de conteúdo do "Arquivo do Edital Oficial" do módulo Editais de Movimentação.
-- Espelha o padrão de profissionais_arquivos_indice (migração 20261124200000):
-- texto extraído do PDF (pdf.js via CDN) de até 25 milhões de caracteres,
-- coluna gerada `busca` (tsvector 'portuguese') com índice GIN para busca por palavras.
-- A tabela de comprovantes não pôde ser reaproveitada porque exige profissional_id NOT NULL.

create table if not exists public.editais_arquivos_indice (
  id uuid primary key default gen_random_uuid(),
  edital_id uuid not null references public.editais_movimentacao(id) on delete cascade,
  nome_arquivo text not null,
  caminho text not null unique,
  tipo_arquivo text not null,
  texto_indexado text not null default '',
  caracteres_indexados integer not null default 0,
  indexado_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  busca tsvector generated always as (to_tsvector('portuguese', coalesce(texto_indexado, ''))) stored
);

create index if not exists idx_editais_arquivos_indice_busca
  on public.editais_arquivos_indice using gin(busca);
create index if not exists idx_editais_arquivos_indice_edital
  on public.editais_arquivos_indice(edital_id);

alter table public.editais_arquivos_indice enable row level security;

drop policy if exists "authenticated_select_editais_arquivos_indice" on public.editais_arquivos_indice;
create policy "authenticated_select_editais_arquivos_indice" on public.editais_arquivos_indice
  for select to authenticated using (true);

drop policy if exists "authenticated_insert_editais_arquivos_indice" on public.editais_arquivos_indice;
create policy "authenticated_insert_editais_arquivos_indice" on public.editais_arquivos_indice
  for insert to authenticated with check (true);

drop policy if exists "authenticated_update_editais_arquivos_indice" on public.editais_arquivos_indice;
create policy "authenticated_update_editais_arquivos_indice" on public.editais_arquivos_indice
  for update to authenticated using (true) with check (true);

drop policy if exists "authenticated_delete_editais_arquivos_indice" on public.editais_arquivos_indice;
create policy "authenticated_delete_editais_arquivos_indice" on public.editais_arquivos_indice
  for delete to authenticated using (true);
