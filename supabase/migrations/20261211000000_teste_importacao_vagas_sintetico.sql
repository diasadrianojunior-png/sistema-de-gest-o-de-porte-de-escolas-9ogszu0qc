-- ============================================================================
-- TESTE SINTÉTICO (dados inventados, NÃO é dado da planilha real do usuário):
-- valida em runtime a RPC importar_vagas_lote (migração 20261210120000):
--   1) linha com OCUPANTE resolvido → vaga OCUPADA + vínculo em
--      profissional_vagas com o cargo da vaga;
--   2) linha com STATUS "Preenchida" (informativo) e OCUPANTE vazio → vaga
--      ABERTA, sem vínculo;
--   3) reimportação da linha 1 com ocupante vazio → viga volta a ABERTA e o
--      vínculo é removido;
--   4) reversão do lote 1 → vagas e vínculos removidos (nenhum registro restante).
-- Ano letivo 2040 (limite do check vaga_ano_letivo_check) e códigos
-- TESTE-IMPV-XXXX isolam o teste dos dados reais.
-- A evidência é gravada na Auditoria (entidade "Importação de Vagas").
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
  v_res2 jsonb;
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

  v_linhas := jsonb_build_array(
    jsonb_build_object(
      'linha', '2', 'codigo_origem', 'TESTE-IMPV-0001', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', 'MANHA',
      'modalidade', 'FIXO', 'status', 'OCUPADA',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', v_prof, 'ocupante_nome', v_prof_nome,
      'turma_nome', '', 'observacao', '', 'excecoes', '[]'::jsonb),
    jsonb_build_object(
      'linha', '3', 'codigo_origem', 'TESTE-IMPV-0002', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', '',
      'modalidade', 'FIXO', 'status', 'Preenchida',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', '',
      'turma_nome', '', 'observacao', '', 'excecoes', '[]'::jsonb)
  );

  v_res := public.importar_vagas_lote(
    'teste-sintetico-importacao-vagas.xlsx', v_linhas,
    'Teste QA', 'qa-teste@local');
  v_lote := (v_res->>'lote_id')::uuid;

  -- Evidência pós-importação
  SELECT jsonb_build_object(
    'lote_id', v_lote,
    'import_result', v_res,
    'v1_status', (SELECT status FROM public.vaga
                   WHERE codigo_origem = 'TESTE-IMPV-0001' AND ano_letivo = 2040),
    'v1_vinculos', (SELECT count(*) FROM public.profissional_vagas pv
                     JOIN public.vaga vg ON vg.id = pv.vaga_id
                    WHERE vg.codigo_origem = 'TESTE-IMPV-0001' AND vg.ano_letivo = 2040),
    'v1_vinculo_cargo_ok', (SELECT EXISTS (
       SELECT 1 FROM public.profissional_vagas pv
         JOIN public.vaga vg ON vg.id = pv.vaga_id
        WHERE vg.codigo_origem = 'TESTE-IMPV-0001' AND vg.ano_letivo = 2040
          AND pv.profissional_id = v_prof AND pv.cargo_id = v_cargo)),
    'v2_status', (SELECT status FROM public.vaga
                   WHERE codigo_origem = 'TESTE-IMPV-0002' AND ano_letivo = 2040),
    'v2_vinculos', (SELECT count(*) FROM public.profissional_vagas pv
                     JOIN public.vaga vg ON vg.id = pv.vaga_id
                    WHERE vg.codigo_origem = 'TESTE-IMPV-0002' AND vg.ano_letivo = 2040)
  ) INTO v_evid;

  -- Reimportação da linha 1 com OCUPANTE VAZIO: deve devolver a ABERTA e
  -- remover o vínculo.
  v_res2 := public.importar_vagas_lote(
    'teste-sintetico-importacao-vagas-reimportacao.xlsx',
    jsonb_build_array(jsonb_build_object(
      'linha', '2', 'codigo_origem', 'TESTE-IMPV-0001', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', 'MANHA',
      'modalidade', 'FIXO', 'status', 'OCUPADA',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', '',
      'turma_nome', '', 'observacao', '', 'excecoes', '[]'::jsonb)),
    'Teste QA', 'qa-teste@local');

  v_evid := v_evid || jsonb_build_object(
    'reimport_result', v_res2,
    'v1_status_pos_reimport', (SELECT status FROM public.vaga
                                WHERE codigo_origem = 'TESTE-IMPV-0001' AND ano_letivo = 2040),
    'v1_vinculos_pos_reimport', (SELECT count(*) FROM public.profissional_vagas pv
                                  JOIN public.vaga vg ON vg.id = pv.vaga_id
                                 WHERE vg.codigo_origem = 'TESTE-IMPV-0001'
                                   AND vg.ano_letivo = 2040));

  -- Reversão do lote 1 (as duas vagas foram criadas por ele)
  v_rev := public.reverter_importacao_vagas(v_lote, 'Teste QA', 'qa-teste@local');

  v_evid := v_evid || jsonb_build_object(
    'reversao', v_rev,
    'vagas_restantes_teste', (SELECT count(*) FROM public.vaga
                               WHERE codigo_origem LIKE 'TESTE-IMPV-%'),
    'vinculos_restantes_teste', (SELECT count(*) FROM public.profissional_vagas pv
                                  JOIN public.vaga vg ON vg.id = pv.vaga_id
                                 WHERE vg.codigo_origem LIKE 'TESTE-IMPV-%'));

  -- ASSERTÕES: qualquer desvio interrompe a migração (apply falha).
  IF v_evid->>'v1_status' <> 'OCUPADA' THEN
    RAISE EXCEPTION 'Teste 1 falhou: vaga com ocupante deveria ser OCUPADA, veio %', v_evid->>'v1_status';
  END IF;
  IF v_evid->>'v1_vinculos' <> '1' OR v_evid->>'v1_vinculo_cargo_ok' <> 'true' THEN
    RAISE EXCEPTION 'Teste 1 falhou: vínculo em profissional_vagas com cargo da vaga não gravado';
  END IF;
  IF v_evid->>'v2_status' <> 'ABERTA' OR v_evid->>'v2_vinculos' <> '0' THEN
    RAISE EXCEPTION 'Teste 2 falhou: STATUS "Preenchida" sem ocupante deveria gerar ABERTA sem vínculo (status=%, vinculos=%)',
      v_evid->>'v2_status', v_evid->>'v2_vinculos';
  END IF;
  IF v_evid->>'v1_status_pos_reimport' <> 'ABERTA' OR v_evid->>'v1_vinculos_pos_reimport' <> '0' THEN
    RAISE EXCEPTION 'Teste 3 falhou: reimportação com ocupante vazio deveria devolver ABERTA e remover vínculo (status=%, vinculos=%)',
      v_evid->>'v1_status_pos_reimport', v_evid->>'v1_vinculos_pos_reimport';
  END IF;
  IF coalesce(v_evid->'reversao'->>'vagas_removidas', '0') <> '2'
     OR v_evid->>'vagas_restantes_teste' <> '0'
     OR v_evid->>'vinculos_restantes_teste' <> '0' THEN
    RAISE EXCEPTION 'Teste 4 falhou: reversão deveria remover as 2 vagas e limpar vínculos (removidas=%, vagas_restantes=%)',
      coalesce(v_evid->'reversao'->>'vagas_removidas', '0'), v_evid->>'vagas_restantes_teste';
  END IF;

  INSERT INTO public.auditoria
    (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES
    ('Importação de Vagas', 'Teste QA Sintético',
     'Evidência do teste runtime da RPC importar_vagas_lote (ocupante/ABERTA/reimportação/reversão) com dados sintéticos.',
     'Teste QA', 'qa-teste@local', v_evid);

  -- Limpeza final: nenhum registro de teste pode restar no banco.
  -- A RPC de reversão marca o lote como REVERTIDO (não o remove) e grava
  -- auditorias (importação, substituição de vínculo, reversão, evidência).
  DELETE FROM public.importacoes_vagas_lote
   WHERE arquivo_nome LIKE 'teste-sintetico-importacao-vagas%';
  DELETE FROM public.auditoria
   WHERE usuario_email = 'qa-teste@local';
END $$;
