-- v0.0.235: atributo "Relativo a qual Ano Letivo" no Edital de Ocupação de Funções.
-- Padrão do sistema para Ano Letivo: coluna integer (como editais_movimentacao,
-- vaga, turmas, etapas). Editais pré-existentes recebem o ano corrente (2026)
-- no backfill — nenhum edital pode ficar sem ano — e depois a coluna vira NOT NULL.
-- Sem unique envolvendo o ano: o vínculo único já é o identificador EDT-XXXX.
-- Apenas índice simples em ano_letivo, no padrão das demais tabelas com ano_letivo.
--
-- Inclui teste sintético com asserções embutidas e limpeza total do rastro:
--   gravar edital com ano_letivo = 2026 → persistido;
--   gravar edital com ano_letivo nulo → recusado pelo NOT NULL;
--   editar o ano do edital → atualiza;
--   editais pré-existentes ficaram com 2026 após o backfill.

-- 1. Coluna nova (nullable primeiro, para o backfill).
ALTER TABLE public.editais_ocupacao_funcoes
  ADD COLUMN IF NOT EXISTS ano_letivo integer;

-- 2. Backfill: editais existentes ficam com o ano corrente (2026).
UPDATE public.editais_ocupacao_funcoes
SET ano_letivo = 2026
WHERE ano_letivo IS NULL;

-- 3. Obrigatório a partir de agora.
ALTER TABLE public.editais_ocupacao_funcoes
  ALTER COLUMN ano_letivo SET NOT NULL;

-- 4. Índice simples em ano_letivo (idempotente), padrão das demais tabelas.
CREATE INDEX IF NOT EXISTS idx_editais_ocupacao_ano_letivo
  ON public.editais_ocupacao_funcoes USING btree (ano_letivo);

-- 5. Teste sintético com asserções embutidas e limpeza total do rastro.
DO $$
DECLARE
  v_edital_id uuid;
  v_ano int;
BEGIN
  -- 5.1 Editais pré-existentes ficaram com 2026 após o backfill
  --     (o edital de teste abaixo ainda não existe aqui).
  SELECT count(*) INTO v_ano
  FROM public.editais_ocupacao_funcoes
  WHERE ano_letivo IS NULL OR ano_letivo <> 2026;
  IF v_ano > 0 THEN
    RAISE EXCEPTION 'FALHA: backfill deixou edital fora de 2026 (% linha(s))', v_ano;
  END IF;

  -- 5.2 Gravar edital com ano_letivo = 2026 → persistido.
  INSERT INTO public.editais_ocupacao_funcoes
    (titulo, data_inicio_inscricao, data_termino_inscricao, ano_letivo)
  VALUES
    ('TESTE SYNTH ANO LETIVO', '2099-01-01', '2099-12-31', 2026)
  RETURNING id INTO v_edital_id;

  SELECT ano_letivo INTO v_ano
  FROM public.editais_ocupacao_funcoes
  WHERE id = v_edital_id;
  IF v_ano IS DISTINCT FROM 2026 THEN
    RAISE EXCEPTION 'FALHA: ano_letivo gravado deveria ser 2026, veio %', v_ano;
  END IF;

  -- 5.3 Gravar edital com ano_letivo nulo → recusado pelo NOT NULL.
  BEGIN
    INSERT INTO public.editais_ocupacao_funcoes
      (titulo, data_inicio_inscricao, data_termino_inscricao, ano_letivo)
    VALUES
      ('TESTE SYNTH ANO LETIVO NULO', '2099-01-01', '2099-12-31', NULL);
    RAISE EXCEPTION 'FALHA: INSERT com ano_letivo nulo deveria ser recusado pelo NOT NULL';
  EXCEPTION
    WHEN not_null_violation THEN
      NULL; -- comportamento esperado
  END;

  -- 5.4 Editar o ano → atualiza.
  UPDATE public.editais_ocupacao_funcoes
  SET ano_letivo = 2027
  WHERE id = v_edital_id;

  SELECT ano_letivo INTO v_ano
  FROM public.editais_ocupacao_funcoes
  WHERE id = v_edital_id;
  IF v_ano IS DISTINCT FROM 2027 THEN
    RAISE EXCEPTION 'FALHA: ano_letivo editado deveria ser 2027, veio %', v_ano;
  END IF;

  -- 5.5 Limpa todo o rastro do teste.
  DELETE FROM public.editais_ocupacao_funcoes WHERE id = v_edital_id;

  IF EXISTS (
    SELECT 1 FROM public.editais_ocupacao_funcoes
    WHERE titulo LIKE 'TESTE SYNTH ANO LETIVO%'
  ) THEN
    RAISE EXCEPTION 'FALHA: resíduo de edital de teste';
  END IF;
END $$;
