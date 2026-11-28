-- Profissionais:
-- a) dias_afastado_sem_remuneracao: numeric -> integer (preserva valores existentes por arredondamento)
-- b) pares matrícula + data de admissão: nova coluna jsonb matriculas_admissoes, com migração dos dados
--    (a data de admissão atual passa a pertencer à PRIMEIRA matrícula; as demais ficam sem data)

-- ===== a) Dias afastado sem remuneração em dias INTEIROS =====
ALTER TABLE public.profissionais
  DROP CONSTRAINT IF EXISTS profissionais_dias_afastado_sem_remuneracao_check;

ALTER TABLE public.profissionais
  ALTER COLUMN dias_afastado_sem_remuneracao TYPE integer
  USING CASE
    WHEN dias_afastado_sem_remuneracao IS NULL THEN NULL
    ELSE ROUND(dias_afastado_sem_remuneracao)::integer
  END;

ALTER TABLE public.profissionais
  ADD CONSTRAINT profissionais_dias_afastado_sem_remuneracao_check
  CHECK (dias_afastado_sem_remuneracao IS NULL OR dias_afastado_sem_remuneracao >= 0);

COMMENT ON COLUMN public.profissionais.dias_afastado_sem_remuneracao IS
  'Número de dias afastado sem remuneração: inteiro não negativo; nulo = sem valor.';

-- ===== b) Pares Matrícula + Data de Admissão =====
ALTER TABLE public.profissionais
  ADD COLUMN IF NOT EXISTS matriculas_admissoes jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.profissionais.matriculas_admissoes IS
  'Pares [{matricula, data_admissao}]: cada matrícula do profissional com a sua própria data de admissão (data nula = sem valor).';

-- Migração dos dados existentes: a data de admissão atual é associada à primeira (mais antiga)
-- matrícula; as demais matrículas ficam sem data de admissão.
UPDATE public.profissionais p
SET matriculas_admissoes = COALESCE((
  SELECT jsonb_agg(
           CASE
             WHEN rn = 1 AND p.data_admissao IS NOT NULL
               THEN jsonb_build_object('matricula', m, 'data_admissao', to_char(p.data_admissao, 'YYYY-MM-DD'))
             ELSE jsonb_build_object('matricula', m, 'data_admissao', NULL)
           END
           ORDER BY rn
         )
  FROM unnest(p.matriculas) WITH ORDINALITY AS t(m, rn)
), '[]'::jsonb)
WHERE p.matriculas IS NOT NULL
  AND cardinality(p.matriculas) > 0
  AND (p.matriculas_admissoes IS NULL OR p.matriculas_admissoes = '[]'::jsonb);
