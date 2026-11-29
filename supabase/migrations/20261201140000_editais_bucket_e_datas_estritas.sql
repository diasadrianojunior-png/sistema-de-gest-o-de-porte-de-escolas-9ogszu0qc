-- Editais de Movimentação: corrige dois problemas relatados pelo administrador.
--
-- 1) Bucket de Storage "editais-movimentacao" não existia (erro "Bucket not found"
--    ao salvar edital com PDF). Criado aqui: privado, limite de 10 MB, somente PDF,
--    com policy de acesso (todas as operações) para usuários autenticados — mesmo
--    padrão do bucket "profissionais-comprobantes".
--
-- 2) Regra de datas ajustada: a Data de Início da Inscrição Geral deve ser
--    SEMPRE ESTRICTAMENTE MAIOR que a Data de Término da Inscrição para Educação
--    Especial (nem igual é permitido). As demais regras se mantêm: as 4 datas
--    obrigatórias e, em cada par, término nunca menor que o início.
--    O trigger trg_validate_edital_datas é recriado com a regra estrita.

-- 1. Bucket privado dos editais (idempotente)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'editais-movimentacao',
  'editais-movimentacao',
  false,
  10485760,
  '{application/pdf}'
)
on conflict (id) do update
  set file_size_limit = 10485760,
      allowed_mime_types = '{application/pdf}',
      public = false;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'editais_movimentacao_acesso'
  ) then
    create policy editais_movimentacao_acesso on storage.objects
      for all to authenticated
      using (bucket_id = 'editais-movimentacao')
      with check (bucket_id = 'editais-movimentacao');
  end if;
end $$;

-- 2. Regra estrita de datas (CREATE OR REPLACE mantém o trigger existente)
create or replace function public.fn_validate_edital_datas()
returns trigger as $$
begin
  if new.data_termino_inscricao_educacao_especial < new.data_inicio_inscricao_educacao_especial then
    raise exception 'Data de Término da Inscrição para Educação Especial não pode ser menor que a Data de Início.';
  end if;
  if new.data_termino_inscricao_geral < new.data_inicio_inscricao_geral then
    raise exception 'Data de Término da Inscrição Geral não pode ser menor que a Data de Início.';
  end if;
  if new.data_inicio_inscricao_geral <= new.data_termino_inscricao_educacao_especial then
    raise exception 'A Data de Início da Inscrição Geral deve ser posterior (dia seguinte ou mais) à Data de Término da Inscrição para Educação Especial.';
  end if;
  return new;
end;
$$ language plpgsql;
