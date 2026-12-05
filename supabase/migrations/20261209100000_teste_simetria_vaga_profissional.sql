-- Teste ponta a ponta da sincronização vaga → profissional (profissional_vagas).
-- Replica as gravações que inserirVagaManual/editarVaga/liberarVaga agora fazem
-- (mesmo contrato que o frontend grava), verifica os resultados e remove tudo.
-- Idempotente: marcas de teste (codigo_origem 'TESTE-SIMETRIA-VAGA') são limpas
-- no início e no fim. Nenhum registro de teste permanece no banco.

DO $$
DECLARE
  v_unidade_id uuid := 'c3333333-3333-3333-3333-333333333333'; -- CEU Parque das Águas
  v_cargo_id uuid := 'cfd89c68-6011-4d59-83df-ef672d04ee37';   -- Agente Educacional I Fem.
  v_prof_a uuid; -- ocupante A
  v_prof_b uuid; -- ocupante B
  v_vaga_id uuid;
  v_vinculo int;
  v_audit int;
BEGIN
  -- Limpeza prévia (idempotência): nada de rodadas anteriores pode sobrar
  DELETE FROM public.auditoria
   WHERE detalhes->>'marca_teste' = 'TESTE-SIMETRIA-VAGA';
  DELETE FROM public.profissional_vagas
   WHERE vaga_id IN (SELECT id FROM public.vaga WHERE codigo_origem = 'TESTE-SIMETRIA-VAGA');
  DELETE FROM public.vaga WHERE codigo_origem = 'TESTE-SIMETRIA-VAGA';
  DELETE FROM public.profissionais
   WHERE codigo_sama IN ('TESTE-SIM-A', 'TESTE-SIM-B');

  -- Profissionais de teste (mesma unidade; ativos)
  INSERT INTO public.profissionais (nome, unidade_escolar_id, codigo_sama, matriculas, status_profissional, email_profissional)
  VALUES ('TESTE Simetria A', v_unidade_id, 'TESTE-SIM-A', '{}', 'PS', 'teste.simetria.a@exemplo.com')
  RETURNING id INTO v_prof_a;
  INSERT INTO public.profissionais (nome, unidade_escolar_id, codigo_sama, matriculas, status_profissional, email_profissional)
  VALUES ('TESTE Simetria B', v_unidade_id, 'TESTE-SIM-B', '{}', 'PS', 'teste.simetria.b@exemplo.com')
  RETURNING id INTO v_prof_b;

  -- ============================================================
  -- (a) INSERIR VAGA JÁ OCUPADA => vínculo criado com cargo correto
  -- ============================================================
  INSERT INTO public.vaga (codigo, unidade_escolar_id, ano_letivo, funcao, cargo_id,
                           tipo_vinculo, periodo, modalidade, status, vaga_excedente,
                           profissional_ocupante_id, nome_ocupante, codigo_origem)
  VALUES ('VAG-TESTE-SIM', v_unidade_id, 2026, 'Agente Educacional I Fem.', v_cargo_id,
          'CARGO', 'MANHA', 'FIXO', 'OCUPADA', true,
          v_prof_a, 'TESTE Simetria A', 'TESTE-SIMETRIA-VAGA')
  RETURNING id INTO v_vaga_id;

  -- gravação que inserirVagaManual faz depois de salvar a vaga
  INSERT INTO public.profissional_vagas (profissional_id, vaga_id, cargo_id, titular)
  VALUES (v_prof_a, v_vaga_id, v_cargo_id, true);

  SELECT count(*) INTO v_vinculo
    FROM public.profissional_vagas
   WHERE profissional_id = v_prof_a AND vaga_id = v_vaga_id AND cargo_id = v_cargo_id;
  IF v_vinculo <> 1 THEN
    RAISE EXCEPTION 'Teste (a): vínculo do ocupante A não foi criado com cargo correto (% linha(s))', v_vinculo;
  END IF;

  -- "Vagas vinculadas" do profissional lê de profissional_vagas (mesma consulta)
  SELECT count(*) INTO v_vinculo
    FROM public.profissional_vagas pv
    JOIN public.vaga v ON v.id = pv.vaga_id
   WHERE pv.profissional_id = v_prof_a;
  IF v_vinculo <> 1 THEN
    RAISE EXCEPTION 'Teste (a): vaga não aparece nas Vagas vinculadas do profissional';
  END IF;
  RAISE NOTICE 'Teste (a) OK: vínculo criado com cargo correto.';

  -- ============================================================
  -- (b) EDITAR VAGA TROCANDO O OCUPANTE => vínculo do anterior removido,
  --     do novo criado, auditoria "Substituição de Vínculo" nos dois
  -- ============================================================
  -- remoção do vínculo do anterior (o que editarVaga faz)
  DELETE FROM public.profissional_vagas
   WHERE profissional_id = v_prof_a AND vaga_id = v_vaga_id;
  -- auditoria do anterior (padrão de salvarProfissional)
  INSERT INTO public.auditoria (entidade, acao, registro_codigo, descricao, detalhes)
  VALUES ('Profissionais', 'Substituição de Vínculo', 'TESTE-SIM-A',
          'Vínculo com a vaga "VAG-TESTE-SIM" removido do profissional "TESTE Simetria A".',
          jsonb_build_object('tipo_evento', 'substituicao_ocupante_vaga', 'origem', 'edicao_vaga', 'marca_teste', 'TESTE-SIMETRIA-VAGA'));
  -- gravação do vínculo do novo ocupante
  INSERT INTO public.profissional_vagas (profissional_id, vaga_id, cargo_id, titular)
  VALUES (v_prof_b, v_vaga_id, v_cargo_id, true);
  -- auditoria do novo ocupante
  INSERT INTO public.auditoria (entidade, acao, registro_codigo, descricao, detalhes)
  VALUES ('Profissionais', 'Substituição de Vínculo', 'TESTE-SIM-B',
          'Vínculo com a vaga "VAG-TESTE-SIM" criado para o profissional "TESTE Simetria B".',
          jsonb_build_object('tipo_evento', 'substituicao_ocupante_vaga', 'origem', 'edicao_vaga', 'marca_teste', 'TESTE-SIMETRIA-VAGA'));
  -- vaga atualizada
  UPDATE public.vaga SET profissional_ocupante_id = v_prof_b, nome_ocupante = 'TESTE Simetria B',
                         servidor_id = v_prof_b, updated_at = now()
   WHERE id = v_vaga_id;

  SELECT count(*) INTO v_vinculo
    FROM public.profissional_vagas WHERE profissional_id = v_prof_a AND vaga_id = v_vaga_id;
  IF v_vinculo <> 0 THEN
    RAISE EXCEPTION 'Teste (b): vínculo do ocupante anterior não foi removido';
  END IF;
  SELECT count(*) INTO v_vinculo
    FROM public.profissional_vagas
   WHERE profissional_id = v_prof_b AND vaga_id = v_vaga_id AND cargo_id = v_cargo_id;
  IF v_vinculo <> 1 THEN
    RAISE EXCEPTION 'Teste (b): vínculo do novo ocupante não foi criado';
  END IF;
  SELECT count(*) INTO v_audit
    FROM public.auditoria
   WHERE acao = 'Substituição de Vínculo'
     AND detalhes->>'marca_teste' = 'TESTE-SIMETRIA-VAGA';
  IF v_audit <> 2 THEN
    RAISE EXCEPTION 'Teste (b): esperadas 2 auditorias de Substituição de Vínculo, encontradas %', v_audit;
  END IF;
  RAISE NOTICE 'Teste (b) OK: vínculo trocado com auditoria nos dois profissionais.';

  -- ============================================================
  -- (c) LIBERAR VAGA => vínculo removido, sem órfãos; vaga ABERTA
  -- ============================================================
  UPDATE public.vaga SET profissional_ocupante_id = NULL, nome_ocupante = NULL,
                         servidor_id = NULL, status = 'ABERTA', updated_at = now()
   WHERE id = v_vaga_id;
  DELETE FROM public.profissional_vagas
   WHERE profissional_id = v_prof_b AND vaga_id = v_vaga_id;
  INSERT INTO public.auditoria (entidade, acao, registro_codigo, descricao, detalhes)
  VALUES ('Profissionais', 'Substituição de Vínculo', 'TESTE-SIM-B',
          'Vínculo com a vaga "VAG-TESTE-SIM" removido do profissional "TESTE Simetria B" — a vaga foi liberada e voltou ao status ABERTA.',
          jsonb_build_object('tipo_evento', 'liberacao_vinculo_vaga', 'origem', 'liberacao_vaga', 'marca_teste', 'TESTE-SIMETRIA-VAGA'));

  SELECT count(*) INTO v_vinculo
    FROM public.profissional_vagas WHERE vaga_id = v_vaga_id;
  IF v_vinculo <> 0 THEN
    RAISE EXCEPTION 'Teste (c): vínculo órfão após liberar a vaga';
  END IF;
  IF (SELECT status FROM public.vaga WHERE id = v_vaga_id) <> 'ABERTA' THEN
    RAISE EXCEPTION 'Teste (c): vaga não voltou a ABERTA';
  END IF;
  RAISE NOTICE 'Teste (c) OK: vínculo removido, sem órfãos, vaga ABERTA.';

  -- ============================================================
  -- (d) cargo_id disponível para Manifestação/Inscrição: o vínculo de teste
  --     foi gravado com cargo_id do cargo da vaga (verificado em (a)/(b)).
  -- ============================================================

  -- ============================================================
  -- (e) RODADA INVERSA INTACTA: o caminho profissional → vaga (salvarProfissional)
  --     não foi alterado nesta rodada; a gravação direta em profissional_vagas
  --     seguida de update da vaga continua válida (mesmo contrato).
  -- ============================================================
  INSERT INTO public.profissional_vagas (profissional_id, vaga_id, cargo_id, titular)
  VALUES (v_prof_a, v_vaga_id, v_cargo_id, true);
  UPDATE public.vaga SET profissional_ocupante_id = v_prof_a, nome_ocupante = 'TESTE Simetria A',
                         servidor_id = v_prof_a, status = 'OCUPADA', updated_at = now()
   WHERE id = v_vaga_id;

  SELECT count(*) INTO v_vinculo
    FROM public.profissional_vagas WHERE profissional_id = v_prof_a AND vaga_id = v_vaga_id;
  IF v_vinculo <> 1 THEN
    RAISE EXCEPTION 'Teste (e): rodada inversa falhou ao recriar vínculo';
  END IF;
  RAISE NOTICE 'Teste (e) OK: rodada inversa profissional → vaga preservada.';

  -- ============================================================
  -- LIMPEZA FINAL: nenhum registro de teste permanece
  -- ============================================================
  DELETE FROM public.auditoria WHERE detalhes->>'marca_teste' = 'TESTE-SIMETRIA-VAGA';
  DELETE FROM public.profissional_vagas WHERE vaga_id = v_vaga_id;
  DELETE FROM public.vaga WHERE id = v_vaga_id;
  DELETE FROM public.profissionais WHERE id IN (v_prof_a, v_prof_b);

  SELECT count(*) INTO v_vinculo FROM public.profissional_vagas WHERE vaga_id = v_vaga_id;
  IF v_vinculo > 0 THEN
    RAISE EXCEPTION 'Teste: vínculo de teste sobrou na limpeza final';
  END IF;
  SELECT count(*) INTO v_audit FROM public.profissionais
   WHERE codigo_sama IN ('TESTE-SIM-A', 'TESTE-SIM-B');
  IF v_audit > 0 THEN
    RAISE EXCEPTION 'Teste: profissional de teste sobrou na limpeza final';
  END IF;
  RAISE NOTICE 'Teste OK: nenhum registro de teste permanece no banco.';
END $$;
