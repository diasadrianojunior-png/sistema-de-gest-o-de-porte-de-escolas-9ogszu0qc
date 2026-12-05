-- Migração: Emprego do Tipo de Documento passa a ter SOMENTE a opção 'Ocupação de Função'
-- Tabela: tipos_documento (coluna emprego: text NULL — segue opcional; nulo = não informado)
-- 'Sim' e 'Não' deixam de ser válidos: registros pré-existentes com esses valores são convertidos
-- para NULL (o campo é opcional — nada é perdido). RLS, trigger TDO-XXXX e índice único de nome intactos.

-- 1. Tratamento defensivo: converter 'Sim'/'Não' pré-existentes para NULL antes de restringir o CHECK
UPDATE public.tipos_documento SET emprego = NULL WHERE emprego IN ('Sim', 'Não');

-- 2. CHECK restritivo ao único valor válido (mais nulo, campo opcional)
ALTER TABLE public.tipos_documento DROP CONSTRAINT IF EXISTS chk_tipos_documento_emprego_valores;
ALTER TABLE public.tipos_documento ADD CONSTRAINT chk_tipos_documento_emprego_valores
  CHECK (emprego IS NULL OR emprego = 'Ocupação de Função');

-- 3. Comentário da coluna para documentação
COMMENT ON COLUMN public.tipos_documento.emprego IS
  'Emprego do Tipo de Documento (OPCIONAL): única opção ''Ocupação de Função''; nulo = não informado';

-- ---------------------------------------------------------------------------
-- 4. Teste sintético (asserções embutidas + limpeza total de todo rastro)
--    Padrão da migração 20261211000000.
-- ---------------------------------------------------------------------------
DO $teste$
DECLARE
  v_id uuid;
  v_id_ocu uuid;
  v_emprego text;
  v_restos_ok boolean;
BEGIN
  -- Cenário 1: inserir com 'Ocupação de Função' → aceito e persistido
  INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Ocupacao', 'Ocupação de Função')
  RETURNING id INTO v_id_ocu;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id_ocu;
  IF v_emprego IS DISTINCT FROM 'Ocupação de Função' THEN
    RAISE EXCEPTION 'TESTE 1 FALHOU: emprego deveria ser Ocupação de Função, veio %', coalesce(v_emprego, '(nulo)');
  END IF;

  -- Cenário 2: inserir SEM emprego (nulo) → aceito (campo opcional)
  INSERT INTO public.tipos_documento (nome) VALUES ('Tipo QA Emprego Nulo')
  RETURNING id INTO v_id;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id;
  IF v_emprego IS NOT NULL THEN
    RAISE EXCEPTION 'TESTE 2 FALHOU: emprego sem valor gravado deveria ser nulo, veio %', coalesce(v_emprego, '(nulo)');
  END IF;

  -- Cenário 3: inserir 'Sim' → recusado pelo CHECK
  BEGIN
    INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Sim', 'Sim');
    RAISE EXCEPTION 'TESTE 3 FALHOU: emprego ''Sim'' foi aceito';
  EXCEPTION
    WHEN check_violation THEN NULL; -- esperado
  END;

  -- Cenário 4: inserir 'Não' → recusado pelo CHECK
  BEGIN
    INSERT INTO public.tipos_documento (nome, emprego) VALUES ('Tipo QA Emprego Nao', 'Não');
    RAISE EXCEPTION 'TESTE 4 FALHOU: emprego ''Não'' foi aceito';
  EXCEPTION
    WHEN check_violation THEN NULL; -- esperado
  END;

  -- Cenário 5: nenhum registro restante com valor fora do permitido (pré-existentes convertidos)
  SELECT COUNT(*) = 0 INTO v_restos_ok
    FROM public.tipos_documento
    WHERE emprego IS NOT NULL AND emprego <> 'Ocupação de Função';
  IF NOT v_restos_ok THEN
    RAISE EXCEPTION 'TESTE 5 FALHOU: existe registro com emprego fora de ''Ocupação de Função''/nulo';
  END IF;

  -- Limpeza total do rastro de teste
  DELETE FROM public.tipos_documento WHERE id IN (v_id, v_id_ocu);
  IF EXISTS (SELECT 1 FROM public.tipos_documento WHERE nome LIKE 'Tipo QA Emprego%') THEN
    RAISE EXCEPTION 'LIMPEZA FALHOU: registro de teste ainda presente';
  END IF;
END;
$teste$;
