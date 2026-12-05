-- ============================================================================
-- TESTE SINTÉTICO (dados inventados, NÃO é dado da planilha real do usuário):
-- valida que a RPC importar_vagas_lote grava lote com exceções de ESCOLA,
-- TITULAR e OCUPANTE — os três valores que antes violavam o check
-- importacoes_vagas_excecoes_campo_check (migração 20261212100000 ampliou o
-- check para aceitá-los). Em seguida reverte o lote e garante 0 resíduos.
-- Ano letivo 2040 (limite do check vaga_ano_letivo_check) e códigos
-- TESTE-IMPV-XXXX isolam o teste dos dados reais.
-- Qualquer desvio das asserções interrompe a migração (apply falha).
-- ============================================================================

DO $$
DECLARE
  v_unid uuid;
  v_unid_nome text;
  v_cargo uuid;
  v_prof uuid;
  v_prof_nome text;
  v_linhas jsonb;
  v_res jsonb;
  v_rev jsonb;
  v_lote uuid;
  v_evid jsonb;
BEGIN
  SELECT u.id, u.nome INTO v_unid, v_unid_nome
    FROM public.unidades_escolares u WHERE u.ativo
   ORDER BY u.codigo LIMIT 1;
  SELECT c.id INTO v_cargo FROM public.cargos c WHERE c.ativo
   ORDER BY c.codigo LIMIT 1;
  SELECT p.id, p.nome INTO v_prof, v_prof_nome
    FROM public.profissionais p WHERE p.ativo
   ORDER BY p.nome LIMIT 1;

  IF v_unid IS NULL OR v_cargo IS NULL OR v_prof IS NULL THEN
    RAISE EXCEPTION 'Teste sintético sem unidade/cargo/profissional de base.';
  END IF;

  -- Duas linhas de uma ESCOLA inexistente (exceção ESCOLA → linha não gravada):
  --   linha 2 traz TITULAR não encontrado (exceção TITULAR);
  --   linha 3 traz OCUPANTE não encontrado (exceção OCUPANTE).
  v_linhas := jsonb_build_array(
    jsonb_build_object(
      'linha', '2', 'codigo_origem', 'TESTE-IMPV-1001', 'ano_letivo', 2040,
      'unidade_nome', 'ESCOLA INEXISTENTE TESTE QA', 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', 'MANHA',
      'modalidade', 'FIXO', 'status', 'OCUPADA',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', '',
      'turma_nome', '', 'observacao', '',
      'excecoes', jsonb_build_array(
        jsonb_build_object(
          'linha', '2', 'unidade_nome', 'ESCOLA INEXISTENTE TESTE QA',
          'codigo_origem', 'TESTE-IMPV-1001', 'campo', 'ESCOLA',
          'original', 'ESCOLA INEXISTENTE TESTE QA',
          'motivo', 'Escola não encontrada no cadastro de unidades escolares'),
        jsonb_build_object(
          'linha', '2', 'unidade_nome', 'ESCOLA INEXISTENTE TESTE QA',
          'codigo_origem', 'TESTE-IMPV-1001', 'campo', 'TITULAR',
          'original', 'MARIA SINTETICA DE TESTE',
          'motivo', 'Profissional não encontrado entre os profissionais ativos do cadastro'))),
    jsonb_build_object(
      'linha', '3', 'codigo_origem', 'TESTE-IMPV-1002', 'ano_letivo', 2040,
      'unidade_nome', 'ESCOLA INEXISTENTE TESTE QA', 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', '',
      'modalidade', 'FIXO', 'status', 'Aberta',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', '',
      'turma_nome', '', 'observacao', '',
      'excecoes', jsonb_build_array(
        jsonb_build_object(
          'linha', '3', 'unidade_nome', 'ESCOLA INEXISTENTE TESTE QA',
          'codigo_origem', 'TESTE-IMPV-1002', 'campo', 'ESCOLA',
          'original', 'ESCOLA INEXISTENTE TESTE QA',
          'motivo', 'Escola não encontrada no cadastro de unidades escolares'),
        jsonb_build_object(
          'linha', '3', 'unidade_nome', 'ESCOLA INEXISTENTE TESTE QA',
          'codigo_origem', 'TESTE-IMPV-1002', 'campo', 'OCUPANTE',
          'original', 'JOAO SINTETICO DE TESTE',
          'motivo', 'Profissional não encontrado entre os profissionais ativos do cadastro'))),
    -- Linha 4 de escola VÁLIDA com OCUPANTE não resolvido: vaga grava ABERTA e
    -- a exceção OCUPANTE segue gravada (fluxo real de pendência).
    jsonb_build_object(
      'linha', '4', 'codigo_origem', 'TESTE-IMPV-1003', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', 'TARDE',
      'modalidade', 'FIXO', 'status', 'Preenchida',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', '',
      'turma_nome', '', 'observacao', '',
      'excecoes', jsonb_build_array(
        jsonb_build_object(
          'linha', '4', 'unidade_nome', v_unid_nome,
          'codigo_origem', 'TESTE-IMPV-1003', 'campo', 'OCUPANTE',
          'original', 'JOAO SINTETICO DE TESTE',
          'motivo', 'Profissional não encontrado entre os profissionais ativos do cadastro')))
  );

  v_res := public.importar_vagas_lote(
    'teste-sintetico-excecoes-vagas.xlsx', v_linhas, 'Teste QA', 'qa-teste@local');
  v_lote := (v_res->>'lote_id')::uuid;

  SELECT jsonb_build_object(
    'lote_id', v_lote,
    'import_result', v_res,
    'exc_por_campo', (SELECT jsonb_object_agg(campo, qtd) FROM (
       SELECT campo, count(*) AS qtd FROM public.importacoes_vagas_excecoes
        WHERE importacao_lote_id = v_lote GROUP BY campo) t),
    'v3_status', (SELECT status FROM public.vaga
                   WHERE codigo_origem = 'TESTE-IMPV-1003' AND ano_letivo = 2040)
  ) INTO v_evid;

  -- ASSERTÕES: exceções ESCOLA/TITULAR/OCUPANTE gravadas sem violar o check.
  IF (v_evid->'exc_por_campo'->>'ESCOLA') IS NULL
     OR (v_evid->'exc_por_campo'->>'TITULAR') IS NULL
     OR (v_evid->'exc_por_campo'->>'OCUPANTE') IS NULL THEN
    RAISE EXCEPTION 'Teste falhou: exceções ESCOLA/TITULAR/OCUPANTE não gravadas (campos=%)',
      v_evid->'exc_por_campo';
  END IF;
  -- A RPC conta nao_gravadas só para cargo obrigatório; escola inexistente é
  -- exceção classificada no cliente. Aqui: 5 exceções gravadas e UMA única
  -- vaga criada (linhas de escola inexistente não geram vaga).
  IF coalesce(v_res->>'excecoes', '0') <> '5' THEN
    RAISE EXCEPTION 'Teste falhou: 5 exceções (2 ESCOLA + 2 TITULAR/OCUPANTE + 1 OCUPANTE) deveriam ser gravadas (excecoes=%)',
      coalesce(v_res->>'excecoes', '0');
  END IF;
  IF coalesce(v_res->>'vagas_novas', '0') <> '1'
     OR (SELECT count(*) FROM public.vaga
          WHERE codigo_origem IN ('TESTE-IMPV-1001', 'TESTE-IMPV-1002') AND ano_letivo = 2040) <> 0 THEN
    RAISE EXCEPTION 'Teste falhou: linhas de escola inexistente não deveriam gerar vaga (vagas_novas=%)',
      coalesce(v_res->>'vagas_novas', '0');
  END IF;
  IF v_evid->>'v3_status' <> 'ABERTA' THEN
    RAISE EXCEPTION 'Teste falhou: linha com ocupante não resolvido deveria gravar ABERTA (status=%)',
      v_evid->>'v3_status';
  END IF;

  -- Reversão do lote: a linha 4 (vaga gravada) é removida; as exceções saem
  -- juntas (ON DELETE CASCADE do lote).
  v_rev := public.reverter_importacao_vagas(v_lote, 'Teste QA', 'qa-teste@local');

  v_evid := v_evid || jsonb_build_object(
    'reversao', v_rev,
    'vagas_restantes_teste', (SELECT count(*) FROM public.vaga
                               WHERE codigo_origem LIKE 'TESTE-IMPV-1%'),
    'lotes_restantes_teste', (SELECT count(*) FROM public.importacoes_vagas_lote
                               WHERE arquivo_nome = 'teste-sintetico-excecoes-vagas.xlsx'),
    'excecoes_restantes_teste', (SELECT count(*) FROM public.importacoes_vagas_excecoes e
                                  JOIN public.importacoes_vagas_lote l ON l.id = e.importacao_lote_id
                                 WHERE l.arquivo_nome = 'teste-sintetico-excecoes-vagas.xlsx'));

  IF v_evid->>'vagas_restantes_teste' <> '0' THEN
    RAISE EXCEPTION 'Teste falhou: reversão deveria remover a vaga do lote (removidas=%, restantes=%)',
      coalesce(v_rev->>'vagas_removidas', '0'), v_evid->>'vagas_restantes_teste';
  END IF;
  IF v_evid->>'excecoes_restantes_teste' <> '0' THEN
    RAISE EXCEPTION 'Teste falhou: exceções de teste deveriam ser removidas pela reversão (excecoes=%)',
      v_evid->>'excecoes_restantes_teste';
  END IF;
  IF (SELECT status FROM public.importacoes_vagas_lote
       WHERE arquivo_nome = 'teste-sintetico-excecoes-vagas.xlsx') <> 'REVERTIDO' THEN
    RAISE EXCEPTION 'Teste falhou: lote deveria ficar marcado REVERTIDO após a reversão';
  END IF;

  INSERT INTO public.auditoria
    (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES
    ('Importação de Vagas', 'Teste QA Sintético',
     'Evidência do teste de gravação de exceções ESCOLA/TITULAR/OCUPANTE (check importacoes_vagas_excecoes_campo_check ampliado) com dados sintéticos.',
     'Teste QA', 'qa-teste@local', v_evid);

  -- Limpeza final: nenhum registro de teste pode restar no banco.
  DELETE FROM public.importacoes_vagas_lote
   WHERE arquivo_nome LIKE 'teste-sintetico-excecoes-vagas%';
  DELETE FROM public.auditoria
   WHERE usuario_email = 'qa-teste@local';
END $$;
