-- ============================================================================
-- TESTE SINTÉTICO (dados inventados, NÃO é dado da planilha real do usuário):
-- valida em runtime a MUDANÇA 2 (RPC reenviada em 20261212000002) na RPC
-- importar_vagas_lote — gravação PARCIAL com pendências:
--   1) linha com cargo resolvido e FUNÇÃO não resolvida → vaga gravada com
--      funcao_id NULL e funcao '' (não bloqueia, não vira exceção impeditiva);
--   2) linha SEM cargo e SEM função (id/texto) → NÃO gravada; registrada como
--      exceção CARGO "Cargo obrigatório não resolvido" (nao_gravadas = 1);
--   3) reimportação da linha 1 por codigo_origem COM a função → a vaga é
--      atualizada e a função nula é preenchida (texto do catálogo);
--   4) reversão do lote 1 → vagas e vínculos removidos; a linha não gravada
--      nunca criou vaga. Nenhum registro de teste restante.
-- Ano letivo 2040 (limite do check vaga_ano_letivo_check) e códigos
-- TESTE-IMPV-XXXX isolam o teste dos dados reais.
-- ============================================================================

DO $$
DECLARE
  v_unid uuid;
  v_unid_nome text;
  v_cargo uuid;
  v_funcao uuid;
  v_funcao_nome text;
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
  SELECT f.id, f.nome INTO v_funcao, v_funcao_nome
    FROM public.funcoes f WHERE f.ativo
   ORDER BY f.codigo LIMIT 1;

  IF v_unid IS NULL OR v_cargo IS NULL OR v_funcao IS NULL THEN
    RAISE EXCEPTION 'Teste sintético sem unidade/cargo/função de base.';
  END IF;

  v_linhas := jsonb_build_array(
    -- Linha 2: cargo OK, função NÃO resolvida → grava com função nula
    jsonb_build_object(
      'linha', '2', 'codigo_origem', 'TESTE-IMPV-1001', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', v_cargo,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', '',
      'modalidade', 'FIXO', 'status', '',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', 'Maria Sem Cadastro',
      'turma_nome', '', 'observacao', '', 'excecoes', '[]'::jsonb),
    -- Linha 3: SEM cargo e SEM função → NÃO gravada (exceção do lote)
    jsonb_build_object(
      'linha', '3', 'codigo_origem', 'TESTE-IMPV-1002', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', NULL,
      'funcao_id', NULL, 'funcao_texto', '', 'periodo', '',
      'modalidade', 'FIXO', 'status', '',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', '',
      'turma_nome', '', 'observacao', '', 'excecoes', '[]'::jsonb)
  );

  v_res := public.importar_vagas_lote(
    'teste-sintetico-importacao-vagas-parcial.xlsx', v_linhas,
    'Teste QA', 'qa-teste@local');
  v_lote := (v_res->>'lote_id')::uuid;

  -- Evidência pós-importação
  SELECT jsonb_build_object(
    'lote_id', v_lote,
    'import_result', v_res,
    'v1_status', (SELECT status FROM public.vaga
                   WHERE codigo_origem = 'TESTE-IMPV-1001' AND ano_letivo = 2040),
    'v1_funcao_id_nula', (SELECT funcao_id IS NULL FROM public.vaga
                           WHERE codigo_origem = 'TESTE-IMPV-1001' AND ano_letivo = 2040),
    'v1_sem_excecoes', (SELECT count(*) = 0 FROM public.importacoes_vagas_excecoes
                         WHERE importacao_lote_id = v_lote
                           AND coalesce(codigo_origem, '') = 'TESTE-IMPV-1001'),
    'linha2_nao_gravada', (SELECT NOT EXISTS (
       SELECT 1 FROM public.vaga
        WHERE codigo_origem = 'TESTE-IMPV-1002' AND ano_letivo = 2040)),
    'excecao_cargo_obrigatorio', (SELECT EXISTS (
       SELECT 1 FROM public.importacoes_vagas_excecoes
        WHERE importacao_lote_id = v_lote
          AND coalesce(codigo_origem, '') = 'TESTE-IMPV-1002'
          AND campo = 'CARGO'
          AND motivo LIKE 'Cargo obrigatório%')),
    'nome_ocupante_referencia', (SELECT nome_ocupante FROM public.vaga
                                  WHERE codigo_origem = 'TESTE-IMPV-1001'
                                    AND ano_letivo = 2040)
  ) INTO v_evid;

  -- REIMPORTAÇÃO da linha 2 AGORA COM a função: preenche a função nula
  -- (mesmo codigo_origem TESTE-IMPV-1001 → atualiza a vaga existente).
  v_res2 := public.importar_vagas_lote(
    'teste-sintetico-importacao-vagas-parcial-reimport.xlsx',
    jsonb_build_array(jsonb_build_object(
      'linha', '2', 'codigo_origem', 'TESTE-IMPV-1001', 'ano_letivo', 2040,
      'unidade_nome', v_unid_nome, 'cargo_id', v_cargo,
      'funcao_id', v_funcao, 'funcao_texto', '', 'periodo', '',
      'modalidade', 'FIXO', 'status', '',
      'titular_id', NULL, 'titular_nome', '',
      'ocupante_id', NULL, 'ocupante_nome', 'Maria Sem Cadastro',
      'turma_nome', '', 'observacao', '', 'excecoes', '[]'::jsonb)),
    'Teste QA', 'qa-teste@local');

  v_evid := v_evid || jsonb_build_object(
    'reimport_result', v_res2,
    'v1_funcao_pos_reimport', (SELECT funcao FROM public.vaga
                                WHERE codigo_origem = 'TESTE-IMPV-1001'
                                  AND ano_letivo = 2040),
    'v1_funcao_id_pos_reimport', (SELECT funcao_id::text FROM public.vaga
                                   WHERE codigo_origem = 'TESTE-IMPV-1001'
                                     AND ano_letivo = 2040));

  -- REVERSÃO do lote 1: remove a vaga criada; a linha não gravada nunca criou vaga.
  v_rev := public.reverter_importacao_vagas(v_lote, 'Teste QA', 'qa-teste@local');

  v_evid := v_evid || jsonb_build_object(
    'reversao', v_rev,
    'vagas_restantes_teste', (SELECT count(*) FROM public.vaga
                               WHERE codigo_origem LIKE 'TESTE-IMPV-1%'),
    'excecoes_restantes_teste', (SELECT count(*) FROM public.importacoes_vagas_excecoes e
                                  JOIN public.importacoes_vagas_lote l
                                    ON l.id = e.importacao_lote_id
                                 WHERE l.arquivo_nome LIKE 'teste-sintetico-importacao-vagas-parcial%'));

  -- ASSERTÕES: qualquer desvio interrompe a migração (apply falha).
  IF v_evid->>'v1_status' <> 'ABERTA' THEN
    RAISE EXCEPTION 'Teste 1a falhou: vaga sem ocupante deveria ser ABERTA, veio %', v_evid->>'v1_status';
  END IF;
  IF v_evid->>'v1_funcao_id_nula' <> 'true' THEN
    RAISE EXCEPTION 'Teste 1b falhou: função não resolvida deveria gravar funcao_id NULL';
  END IF;
  IF v_evid->>'v1_sem_excecoes' <> 'true' THEN
    RAISE EXCEPTION 'Teste 1c falhou: função não resolvida NÃO deveria gerar exceção impeditiva';
  END IF;
  IF v_evid->>'linha2_nao_gravada' <> 'true' THEN
    RAISE EXCEPTION 'Teste 2a falhou: linha sem cargo e sem função não deveria ser gravada';
  END IF;
  IF v_evid->>'excecao_cargo_obrigatorio' <> 'true' THEN
    RAISE EXCEPTION 'Teste 2b falhou: linha não gravada deveria virar exceção CARGO do lote';
  END IF;
  IF coalesce(v_evid->>'nome_ocupante_referencia', '') <> 'Maria Sem Cadastro' THEN
    RAISE EXCEPTION 'Teste 2c falhou: nome da planilha deveria ficar como referência (nome_ocupante)';
  END IF;
  IF (v_res2->>'vagas_atualizadas') <> '1' THEN
    RAISE EXCEPTION 'Teste 3a falhou: reimportação por codigo_origem deveria ATUALIZAR 1 vaga (veio %)', v_res2->>'vagas_atualizadas';
  END IF;
  IF v_evid->>'v1_funcao_id_pos_reimport' <> v_funcao::text
     OR v_evid->>'v1_funcao_pos_reimport' <> v_funcao_nome THEN
    RAISE EXCEPTION 'Teste 3b falhou: reimportação deveria preencher a função nula (id=%, texto=%)',
      v_evid->>'v1_funcao_id_pos_reimport', v_evid->>'v1_funcao_pos_reimport';
  END IF;
  IF coalesce(v_evid->'reversao'->>'vagas_removidas', '0') <> '1'
     OR v_evid->>'vagas_restantes_teste' <> '0' THEN
    RAISE EXCEPTION 'Teste 4a falhou: reversão deveria remover a 1 vaga do lote (removidas=%, restantes=%)',
      coalesce(v_evid->'reversao'->>'vagas_removidas', '0'), v_evid->>'vagas_restantes_teste';
  END IF;
  IF v_evid->>'excecoes_restantes_teste' <> '0' THEN
    RAISE EXCEPTION 'Teste 4b falhou: reversão deveria limpar as exceções do lote';
  END IF;

  INSERT INTO public.auditoria
    (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES
    ('Importação de Vagas', 'Teste QA Sintético',
     'Evidência do teste runtime da gravação parcial (função nula gravada, cargo obrigatório não gravado, reimportação preenche função, reversão limpa) com dados sintéticos.',
     'Teste QA', 'qa-teste@local', v_evid);

  -- Limpeza final: nenhum registro de teste pode restar no banco.
  DELETE FROM public.importacoes_vagas_lote
   WHERE arquivo_nome LIKE 'teste-sintetico-importacao-vagas-parcial%';
  DELETE FROM public.auditoria
   WHERE usuario_email = 'qa-teste@local';
END $$;
