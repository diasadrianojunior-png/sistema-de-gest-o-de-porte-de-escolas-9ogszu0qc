-- Migração: vínculo N:N entre funções e tipos de documento
-- Tabela public.funcoes_tipos_documento — funcao_id -> funcoes(id) ON DELETE CASCADE,
-- tipo_documento_id -> tipos_documento(id) ON DELETE CASCADE, PK composta (funcao_id, tipo_documento_id)
-- para nunca duplicar vínculo — no padrão da tabela funcao_cargos existente.
-- RLS no padrão de funcao_cargos (todas as operações para authenticated).
-- Teste sintético com asserções embutidas + limpeza total de rastro (padrão 20261211000000/20261212100000).

-- 1. Tabela de vínculo N:N
CREATE TABLE IF NOT EXISTS public.funcoes_tipos_documento (
  funcao_id UUID NOT NULL REFERENCES public.funcoes(id) ON DELETE CASCADE,
  tipo_documento_id UUID NOT NULL REFERENCES public.tipos_documento(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT funcoes_tipos_documento_pkey PRIMARY KEY (funcao_id, tipo_documento_id)
);

-- 2. RLS no padrão de funcao_cargos
ALTER TABLE public.funcoes_tipos_documento ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_funcoes_tipos_documento" ON public.funcoes_tipos_documento;
CREATE POLICY "authenticated_select_funcoes_tipos_documento" ON public.funcoes_tipos_documento
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_funcoes_tipos_documento" ON public.funcoes_tipos_documento;
CREATE POLICY "authenticated_insert_funcoes_tipos_documento" ON public.funcoes_tipos_documento
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_funcoes_tipos_documento" ON public.funcoes_tipos_documento;
CREATE POLICY "authenticated_update_funcoes_tipos_documento" ON public.funcoes_tipos_documento
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_funcoes_tipos_documento" ON public.funcoes_tipos_documento;
CREATE POLICY "authenticated_delete_funcoes_tipos_documento" ON public.funcoes_tipos_documento
  FOR DELETE TO authenticated USING (true);

-- 3. Índices de performance (PK já cobre funcao_id; índice para busca por tipo de documento)
CREATE INDEX IF NOT EXISTS idx_ftd_tipo_documento_id ON public.funcoes_tipos_documento(tipo_documento_id);

-- ---------------------------------------------------------------------------
-- 4. Teste sintético (asserções embutidas + limpeza total de todo rastro)
--    Cenários: vínculo aceito; duplicado recusado (PK); tipo inexistente recusado (FK);
--    excluir função → vínculos somem (cascade). Também valida o cascade do próprio tipo.
-- ---------------------------------------------------------------------------
DO $teste$
DECLARE
  v_funcao_id uuid;
  v_tipo_id uuid;
  v_tipo_outro_id uuid;
  v_qtd int;
BEGIN
  -- Base de teste: função + 2 tipos de documento
  INSERT INTO public.funcoes (nome) VALUES ('Funcao QA Docs Necessarios')
  RETURNING id INTO v_funcao_id;
  INSERT INTO public.tipos_documento (nome) VALUES ('Tipo QA Funcao Docs A')
  RETURNING id INTO v_tipo_id;
  INSERT INTO public.tipos_documento (nome) VALUES ('Tipo QA Funcao Docs B')
  RETURNING id INTO v_tipo_outro_id;

  -- Cenário 1: inserir vínculo → aceito
  INSERT INTO public.funcoes_tipos_documento (funcao_id, tipo_documento_id)
  VALUES (v_funcao_id, v_tipo_id);
  SELECT COUNT(*) INTO v_qtd FROM public.funcoes_tipos_documento WHERE funcao_id = v_funcao_id;
  IF v_qtd <> 1 THEN
    RAISE EXCEPTION 'TESTE 1 FALHOU: vínculo deveria estar gravado, count = %', v_qtd;
  END IF;

  -- Cenário 2: vínculo duplicado (mesma função + mesmo tipo) → recusado pela PK composta
  BEGIN
    INSERT INTO public.funcoes_tipos_documento (funcao_id, tipo_documento_id)
    VALUES (v_funcao_id, v_tipo_id);
    RAISE EXCEPTION 'TESTE 2 FALHOU: vínculo duplicado foi aceito';
  EXCEPTION
    WHEN unique_violation THEN NULL; -- esperado
  END;

  -- Cenário 3: tipo de documento inexistente → recusado pela FK
  BEGIN
    INSERT INTO public.funcoes_tipos_documento (funcao_id, tipo_documento_id)
    VALUES (v_funcao_id, '00000000-0000-0000-0000-000000000000'::uuid);
    RAISE EXCEPTION 'TESTE 3 FALHOU: vínculo com tipo de documento inexistente foi aceito';
  EXCEPTION
    WHEN foreign_key_violation THEN NULL; -- esperado
  END;

  -- Cenário 3b: função inexistente → recusado pela FK
  BEGIN
    INSERT INTO public.funcoes_tipos_documento (funcao_id, tipo_documento_id)
    VALUES ('00000000-0000-0000-0000-000000000000'::uuid, v_tipo_id);
    RAISE EXCEPTION 'TESTE 3b FALHOU: vínculo com função inexistente foi aceito';
  EXCEPTION
    WHEN foreign_key_violation THEN NULL; -- esperado
  END;

  -- Cenário 4: excluir a FUNÇÃO → vínculos somem (cascade)
  INSERT INTO public.funcoes_tipos_documento (funcao_id, tipo_documento_id)
  VALUES (v_funcao_id, v_tipo_outro_id);
  DELETE FROM public.funcoes WHERE id = v_funcao_id;
  SELECT COUNT(*) INTO v_qtd FROM public.funcoes_tipos_documento WHERE funcao_id = v_funcao_id;
  IF v_qtd <> 0 THEN
    RAISE EXCEPTION 'TESTE 4 FALHOU: vínculos deveriam ter sido removidos em cascade, count = %', v_qtd;
  END IF;

  -- Cenário 5: excluir o TIPO DE DOCUMENTO → vínculos somem (cascade do lado do tipo)
  INSERT INTO public.funcoes (nome) VALUES ('Funcao QA Docs Necessarios 2')
  RETURNING id INTO v_funcao_id;
  INSERT INTO public.funcoes_tipos_documento (funcao_id, tipo_documento_id)
  VALUES (v_funcao_id, v_tipo_id);
  DELETE FROM public.tipos_documento WHERE id = v_tipo_id;
  SELECT COUNT(*) INTO v_qtd FROM public.funcoes_tipos_documento WHERE tipo_documento_id = v_tipo_id;
  IF v_qtd <> 0 THEN
    RAISE EXCEPTION 'TESTE 5 FALHOU: vínculos deveriam ter sido removidos ao excluir o tipo, count = %', v_qtd;
  END IF;

  -- Limpeza total do rastro de teste
  DELETE FROM public.funcoes_tipos_documento WHERE funcao_id = v_funcao_id;
  DELETE FROM public.funcoes WHERE nome LIKE 'Funcao QA Docs Necessarios%';
  DELETE FROM public.tipos_documento WHERE nome LIKE 'Tipo QA Funcao Docs%';
  DELETE FROM public.funcoes_tipos_documento
    WHERE funcao_id IN (SELECT id FROM public.funcoes WHERE nome LIKE 'Funcao QA Docs%')
       OR tipo_documento_id IN (SELECT id FROM public.tipos_documento WHERE nome LIKE 'Tipo QA Funcao Docs%');
  IF EXISTS (SELECT 1 FROM public.funcoes_tipos_documento ftd
             JOIN public.funcoes f ON f.id = ftd.funcao_id
             WHERE f.nome LIKE 'Funcao QA Docs%')
     OR EXISTS (SELECT 1 FROM public.tipos_documento WHERE nome LIKE 'Tipo QA Funcao Docs%') THEN
    RAISE EXCEPTION 'LIMPEZA FALHOU: rastro de teste ainda presente';
  END IF;
END;
$teste$;
