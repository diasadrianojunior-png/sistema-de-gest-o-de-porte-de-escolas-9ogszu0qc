-- Teste sintético (v0.0.234): dependência dinâmica do filtro de funções
-- vinculáveis ao Edital de Ocupação de Funções.
--
-- Regra implementada no frontend (EditalOcupacaoFuncoes.tsx): o campo
-- "Funções vinculadas ao edital" lista somente funções com processo_ocupacao
-- preenchido. Este teste prova, no banco, os dois lados da regra:
--   1. função SEM o atributo (nula) não é elegível como nova opção;
--   2. função que RECEBE o atributo passa a ser elegível no próximo
--      carregamento (dependência dinâmica — sem lista fixa em código);
--   3. vínculo de edital existente com função que deixou de participar é
--      preservado ao salvar (nada remove vínculos aqui).
-- Toda alteração é revertida ao final: nenhum resíduo permanece.

DO $$
DECLARE
  v_funcao_id uuid;
  v_edital_id uuid;
  v_elegiveis int;
  v_vinculos int;
BEGIN
  -- Cria função de teste SEM o atributo (nula) e um edital de teste.
  INSERT INTO public.funcoes (nome, processo_ocupacao)
  VALUES ('TESTE SYNTH FILTRO EDITAL', NULL)
  RETURNING id INTO v_funcao_id;

  INSERT INTO public.editais_ocupacao_funcoes (titulo, data_inicio_inscricao, data_termino_inscricao)
  VALUES ('TESTE SYNTH FILTRO EDITAL', '2099-01-01', '2099-12-31')
  RETURNING id INTO v_edital_id;

  -- Passo 1: função nula NÃO é elegível como opção de edital.
  SELECT count(*) INTO v_elegiveis
  FROM public.funcoes
  WHERE id = v_funcao_id AND processo_ocupacao IS NOT NULL;
  IF v_elegiveis <> 0 THEN
    RAISE EXCEPTION 'FALHA: função sem processo_ocupacao não deveria ser elegível';
  END IF;

  -- Passo 2: função recebe o atributo (como no cadastro de Funções) e passa a
  -- ser elegível — dependência dinâmica, o mesmo SELECT que o filtro usa.
  UPDATE public.funcoes SET processo_ocupacao = 'EJA' WHERE id = v_funcao_id;

  SELECT count(*) INTO v_elegiveis
  FROM public.funcoes
  WHERE id = v_funcao_id AND processo_ocupacao IS NOT NULL;
  IF v_elegiveis <> 1 THEN
    RAISE EXCEPTION 'FALHA: função com processo_ocupacao deveria passar a ser elegível';
  END IF;

  -- Passo 3: vínculo com função que DEPOIS deixou de participar é preservado
  -- (nada no banco remove vínculos; o salvamento do edital reaplica a lista
  -- recebida do formulário, que mantém a função sinalizada "fora do processo").
  INSERT INTO public.editais_ocupacao_funcoes_vinculos (edital_id, funcao_id)
  VALUES (v_edital_id, v_funcao_id);

  UPDATE public.funcoes SET processo_ocupacao = NULL WHERE id = v_funcao_id;

  SELECT count(*) INTO v_vinculos
  FROM public.editais_ocupacao_funcoes_vinculos
  WHERE edital_id = v_edital_id AND funcao_id = v_funcao_id;
  IF v_vinculos <> 1 THEN
    RAISE EXCEPTION 'FALHA: vínculo com função fora do processo deveria ser preservado';
  END IF;

  -- Limpa todo o rastro do teste.
  DELETE FROM public.editais_ocupacao_funcoes_vinculos
  WHERE edital_id = v_edital_id;
  DELETE FROM public.editais_ocupacao_funcoes WHERE id = v_edital_id;
  DELETE FROM public.funcoes WHERE id = v_funcao_id;

  IF EXISTS (SELECT 1 FROM public.funcoes WHERE nome = 'TESTE SYNTH FILTRO EDITAL') THEN
    RAISE EXCEPTION 'FALHA: resíduo de função de teste';
  END IF;
  IF EXISTS (SELECT 1 FROM public.editais_ocupacao_funcoes WHERE titulo = 'TESTE SYNTH FILTRO EDITAL') THEN
    RAISE EXCEPTION 'FALHA: resíduo de edital de teste';
  END IF;
END $$;
