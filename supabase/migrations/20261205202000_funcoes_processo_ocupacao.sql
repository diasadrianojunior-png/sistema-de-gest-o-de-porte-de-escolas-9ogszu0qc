-- Atributo opcional "Processo de Ocupação de Funções" no cadastro de Funções.
-- O valor gravado é um código estável (enum), nunca texto livre.
-- Nulo = não participa / não informado (atributo opcional). Nenhuma linha existente é alterada.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'processo_ocupacao_funcao') THEN
    CREATE TYPE public.processo_ocupacao_funcao AS ENUM (
      'EJA',
      'SRM',
      'CLASSE_ESPECIAL',
      'NAEE',
      'APOIO_PEDAGOGICO',
      'READAPTADO'
    );
  END IF;
END $$;

ALTER TABLE public.funcoes
  ADD COLUMN IF NOT EXISTS processo_ocupacao public.processo_ocupacao_funcao NULL;
