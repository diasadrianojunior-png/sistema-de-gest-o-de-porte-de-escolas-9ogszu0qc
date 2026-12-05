-- Migração: Emprego do Tipo de Documento passa a ser OPCIONAL, com 3 valores
-- Tabela: tipos_documento (coluna emprego: boolean NOT NULL → text NULL)
-- Valores exatos gravados (iguais entre banco, tela e auditoria): 'Sim', 'Não', 'Ocupação de Função'
-- Nulo passa a ser permitido ("não informado"). RLS, trigger TDO-XXXX e índice único de nome intactos.

-- 1. Migração de dados ANTES da troca de tipo: true → 'Sim', false → 'Não'
DO $migra$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tipos_documento' AND column_name = 'emprego' AND data_type = 'boolean') THEN
    EXECUTE 'CREATE TEMP TABLE _td_migra AS SELECT id, CASE WHEN emprego THEN ''Sim'' ELSE ''Não'' END AS emprego_txt FROM public.tipos_documento';
    ALTER TABLE public.tipos_documento ADD COLUMN emprego_new TEXT;
    UPDATE public.tipos_documento t SET emprego_new = m.emprego_txt FROM _td_migra m WHERE t.id = m.id;
    ALTER TABLE public.tipos_documento DROP COLUMN emprego;
    ALTER TABLE public.tipos_documento RENAME COLUMN emprego_new TO emprego;
    DROP TABLE _td_migra;
  END IF;
END;
$migra$;

-- 2. Remover a constraint booleana antiga (não existe CHECK com nome — a coluna era boolean
--    NOT NULL; nada a remover além do próprio NOT NULL na troca de tipo)

-- 3. Troca de tipo: boolean → text NULL (nulo permitido a partir de agora)
ALTER TABLE public.tipos_documento ALTER COLUMN emprego TYPE text USING emprego::text;

-- 4. CHECK restritivo aos 3 valores exatos
ALTER TABLE public.tipos_documento DROP CONSTRAINT IF EXISTS chk_tipos_documento_emprego_valores;
ALTER TABLE public.tipos_documento ADD CONSTRAINT chk_tipos_documento_emprego_valores
  CHECK (emprego IS NULL OR emprego IN ('Sim', 'Não', 'Ocupação de Função'));

-- 5. Comentário da coluna para documentação
COMMENT ON COLUMN public.tipos_documento.emprego IS
  'Emprego do Tipo de Documento (OPCIONAL): ''Sim'', ''Não'' ou ''Ocupação de Função''; nulo = não informado';

-- ---------------------------------------------------------------------------
-- 6. Teste sintético (asserções embutidas + limpeza total de todo rastro)
--    Padrão da migração 20261211000000.
-- ---------------------------------------------------------------------------
DO $teste$
DECLARE
  v_id uuid;
  v_id_sim uuid;
  v_id_nao uuid;
  v_id_ocu uuid;
  v_emprego text;
  v_migrados_ok boolean;
BEGIN
  -- Cenário 1: inserir SEM emprego (nulo) → aceito
  INSERT INTO public.tipos_documento (nome) VALUES ('Tipo QA Emprego Nulo')
  RETURNING id INTO v_id;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id;
  IF v_emprego IS NOT NULL THEN
    RAISE EXCEPTION 'TESTE 1 FALHOU: emprego sem valor gravado deveria ser nulo, veio %', coalesce(v_emprego, '(nulo)');
  END IF;

  -- Cenário 2: inserir 'Sim' → aceito e persistido
  INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Sim', 'Sim')
  RETURNING id INTO v_id_sim;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id_sim;
  IF v_emprego IS DISTINCT FROM 'Sim' THEN
    RAISE EXCEPTION 'TESTE 2 FALHOU: emprego deveria ser Sim, veio %', coalesce(v_emprego, '(nulo)');
  END IF;

  -- Cenário 3: inserir 'Não' → aceito e persistido
  INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Nao', 'Não')
  RETURNING id INTO v_id_nao;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id_nao;
  IF v_emprego IS DISTINCT FROM 'Não' THEN
    RAISE EXCEPTION 'TESTE 3 FALHOU: emprego deveria ser Não, veio %', coalesce(v_emprego, '(nulo)');
  END IF;

  -- Cenário 4: inserir 'Ocupação de Função' → aceito e persistido
  INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Ocupacao', 'Ocupação de Função')
  RETURNING id INTO v_id_ocu;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id_ocu;
  IF v_emprego IS DISTINCT FROM 'Ocupação de Função' THEN
    RAISE EXCEPTION 'TESTE 4 FALHOU: emprego deveria ser Ocupação de Função, veio %', coalesce(v_emprego, '(nulo)');
  END IF;

  -- Cenário 5: valor fora da lista → recusado pelo CHECK
  BEGIN
    INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Invalido', 'Talvez');
    RAISE EXCEPTION 'TESTE 5 FALHOU: emprego fora da lista foi aceito';
  EXCEPTION
    WHEN check_violation THEN NULL; -- esperado
  END;

  -- Cenário 6: registros pré-existentes migrados (nenhum emprego fora da lista e não nulo restante)
  SELECT COUNT(*) = 0 INTO v_migrados_ok
    FROM public.tipos_documento
    WHERE emprego IS NOT NULL
      AND emprego NOT IN ('Sim', 'Não', 'Ocupação de Função');
  IF NOT v_migrados_ok THEN
    RAISE EXCEPTION 'TESTE 6 FALHOU: existe registro pre-existente com emprego fora dos valores migrados';
  END IF;

  -- Limpeza total do rastro de teste
  DELETE FROM public.tipos_documento
    WHERE id IN (v_id, v_id_sim, v_id_nao, v_id_ocu);
  IF EXISTS (SELECT 1 FROM public.tipos_documento WHERE nome LIKE 'Tipo QA Emprego%') THEN
    RAISE EXCEPTION 'LIMPEZA FALHOU: registro de teste ainda presente';
  END IF;
END;
$teste$;
