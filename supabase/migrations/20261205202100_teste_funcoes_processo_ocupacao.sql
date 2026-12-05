-- Teste sintético: atributo opcional "Processo de Ocupação de Funções" em public.funcoes.
-- Grava com cada opção do enum, sem escolha (nulo), recusa valor fora do enum e troca na edição.
-- Todas as asserções embutidas; ao final remove todo rastro do teste.

DO $$
DECLARE
  v_funcao_id uuid;
  v_nome_teste text := 'TESTE PROC OCUPACAO (removivel)';
  v_registros bigint;
BEGIN
  -- 0. Limpa rastro de rodadas anteriores do teste (pelo nome reservado)
  DELETE FROM public.funcao_cargos
  WHERE funcao_id IN (SELECT id FROM public.funcoes WHERE nome = v_nome_teste);
  DELETE FROM public.funcoes WHERE nome = v_nome_teste;

  -- 1. Gravar com cada uma das seis opções → código persistido
  INSERT INTO public.funcoes (nome, processo_ocupacao)
  VALUES (v_nome_teste, 'EJA')
  RETURNING id INTO v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'EJA'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: gravar EJA nao persistiu o codigo';
  END IF;

  UPDATE public.funcoes SET processo_ocupacao = 'SRM' WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'SRM'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: gravar SRM nao persistiu o codigo';
  END IF;

  UPDATE public.funcoes SET processo_ocupacao = 'CLASSE_ESPECIAL' WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'CLASSE_ESPECIAL'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: gravar CLASSE_ESPECIAL nao persistiu o codigo';
  END IF;

  UPDATE public.funcoes SET processo_ocupacao = 'NAEE' WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'NAEE'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: gravar NAEE nao persistiu o codigo';
  END IF;

  UPDATE public.funcoes SET processo_ocupacao = 'APOIO_PEDAGOGICO' WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'APOIO_PEDAGOGICO'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: gravar APOIO_PEDAGOGICO nao persistiu o codigo';
  END IF;

  UPDATE public.funcoes SET processo_ocupacao = 'READAPTADO' WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'READAPTADO'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: gravar READAPTADO nao persistiu o codigo';
  END IF;

  -- 2. Editar e trocar a opção → atualiza
  UPDATE public.funcoes SET processo_ocupacao = 'NAEE' WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id)
       IS DISTINCT FROM 'NAEE'::public.processo_ocupacao_funcao THEN
    RAISE EXCEPTION 'FALHA: troca de opcao na edicao nao atualizou';
  END IF;

  -- 3. Gravar sem escolher (nulo) → aceito
  UPDATE public.funcoes SET processo_ocupacao = NULL WHERE id = v_funcao_id;
  IF (SELECT processo_ocupacao FROM public.funcoes WHERE id = v_funcao_id) IS NOT NULL THEN
    RAISE EXCEPTION 'FALHA: gravar sem escolher nao gravou nulo';
  END IF;

  -- 4. Valor fora do enum → recusado pelo banco (22P02 invalid_text_representation)
  BEGIN
    UPDATE public.funcoes SET processo_ocupacao = 'VALOR_INVALIDO'::public.processo_ocupacao_funcao
    WHERE id = v_funcao_id;
    RAISE EXCEPTION 'FALHA: valor fora do enum foi aceito pelo banco';
  EXCEPTION
    WHEN invalid_text_representation THEN
      NULL; -- comportamento esperado: recusado
  END;

  -- 5. Funções antigas (nulo) carregam sem erro
  SELECT count(*) INTO v_registros FROM public.funcoes WHERE processo_ocupacao IS NULL;
  IF v_registros < 1 THEN
    RAISE EXCEPTION 'FALHA: nenhuma funcao com campo nulo encontrada (funcoes antigas)';
  END IF;

  -- 6. Limpeza: remove todo rastro do teste
  DELETE FROM public.funcao_cargos WHERE funcao_id = v_funcao_id;
  DELETE FROM public.funcoes WHERE id = v_funcao_id;

  RAISE NOTICE 'Teste sintético do processo de ocupação de funções: APROVADO';
END $$;
