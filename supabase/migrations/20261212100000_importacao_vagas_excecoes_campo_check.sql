-- ============================================================================
-- CORREÇÃO 1 — alinhar os valores de `campo` das exceções com o frontend.
-- A tela de Importação de Vagas (src/services/vagas-importacao.ts, tipo
-- CampoExcecaoVaga) classifica exceções como ESCOLA, TITULAR e OCUPANTE —
-- valores que o check importacoes_vagas_excecoes_campo_check não aceitava,
-- derrubando o lote inteiro na gravação ("violates check constraint").
-- O check passa a aceitar também esses três valores (e GENERO/GERAL, do mesmo
-- tipo do frontend), mantendo os aceitos antes. Rótulos na tela não mudam.
-- ============================================================================

ALTER TABLE public.importacoes_vagas_excecoes
  DROP CONSTRAINT importacoes_vagas_excecoes_campo_check;

ALTER TABLE public.importacoes_vagas_excecoes
  ADD CONSTRAINT importacoes_vagas_excecoes_campo_check
  CHECK (campo = ANY (ARRAY[
    'CARGO'::text, 'FUNCAO'::text, 'ESCOLA'::text, 'TURMA'::text,
    'UNIDADE'::text, 'ANO'::text, 'PROFISSIONAL'::text, 'GENERO'::text,
    'TITULAR'::text, 'OCUPANTE'::text, 'GERAL'::text, ''::text
  ]));
