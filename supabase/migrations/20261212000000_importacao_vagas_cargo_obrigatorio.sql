-- ============================================================================
-- MUDANÇA 2 — obrigatoriedade por campo na gravação do lote (regra do usuário):
--   - CARGO é OBRIGATÓRIO: linha sem cargo resolvido E sem função resolvida
--     (id ou texto) NÃO é gravada neste lote — fica registrada apenas nas
--     exceções do lote para reimportação posterior;
--   - FUNÇÃO NÃO é obrigatória: linha com cargo resolvido e função não
--     resolvida grava normalmente com função nula (funcao_id NULL, funcao '');
--   - "Cargo Comissionado" (sem cargo, só função) continua gravando como
--     tipo_vinculo FUNCAO;
--   - Reimportação por codigo_origem preenche a função que ficou nula.
-- Ajuste complementar: quando a função chega só por id (texto vazio), o campo
-- texto `vaga.funcao` é preenchido com o nome do catálogo — antes gravava ''.
-- Nunca editar a migração aplicada: isto é um CREATE OR REPLACE novo.
--
-- NOTA DE CORREÇÃO: esta migração foi aplicada no backend ANTES do ajuste
-- 'cargo_original' (a primeira tentativa de apply falhou no teste seguinte,
-- mas esta já tinha sido registrada). A definição FINAL da RPC (idêntica,
-- com campo CARGO e original = cargo_original) é reenviada na migração
-- 20261212000002 para substituir a versão registrada aqui.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.importar_vagas_lote(p_arquivo_nome text, p_linhas jsonb, p_usuario_nome text, p_usuario_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_lote_id UUID;
  v_linha JSONB;
  v_exc JSONB;
  v_total INTEGER := 0;
  v_novas INTEGER := 0;
  v_atualizadas INTEGER := 0;
  v_sem_funcao INTEGER := 0;
  v_sem_prof INTEGER := 0;
  v_excecoes INTEGER := 0;
  v_nao_gravadas INTEGER := 0;
  v_exc_cargo_anotada BOOLEAN := FALSE;
  v_cod TEXT;
  v_ano INTEGER;
  v_unid_nome TEXT;
  v_unid UUID;
  v_cargo_id UUID;
  v_funcao_id UUID;
  v_funcao_texto TEXT;
  v_periodo TEXT;
  v_modalidade TEXT;
  v_tit UUID;
  v_tit_nome TEXT;
  v_ocu UUID;
  v_ocu_nome TEXT;
  v_turma_nome TEXT;
  v_turma_id UUID;
  v_observacao TEXT;
  v_vaga_id UUID;
  v_vinc_anterior UUID;
  v_status_final TEXT;
BEGIN
  IF p_linhas IS NULL OR jsonb_typeof(p_linhas) <> 'array' THEN
    RAISE EXCEPTION 'Corpo de importação inválido.';
  END IF;

  INSERT INTO public.importacoes_vagas_lote (arquivo_nome, usuario_nome, usuario_email)
  VALUES (p_arquivo_nome, p_usuario_nome, p_usuario_email)
  RETURNING id INTO v_lote_id;

  FOR v_linha IN SELECT * FROM jsonb_array_elements(p_linhas) LOOP
    v_cod := coalesce(v_linha->>'codigo_origem', '');
    v_ano := nullif(btrim(coalesce(v_linha->>'ano_letivo', '')), '')::integer;
    v_unid_nome := btrim(coalesce(v_linha->>'unidade_nome', ''));
    v_vaga_id := NULL;
    v_unid := NULL;
    v_turma_id := NULL;
    v_exc_cargo_anotada := FALSE;
    v_total := v_total + 1;

    -- Exceções classificadas no cliente (cargo/função/unidade/ano/profissional)
    IF jsonb_typeof(v_linha->'excecoes') = 'array' THEN
      FOR v_exc IN SELECT * FROM jsonb_array_elements(v_linha->'excecoes') LOOP
        IF coalesce(v_exc->>'original', '') <> '' OR coalesce(v_exc->>'motivo', '') <> '' THEN
          INSERT INTO public.importacoes_vagas_excecoes
            (importacao_lote_id, linha, unidade_nome, codigo_origem, campo, original, motivo)
          VALUES (v_lote_id,
                  nullif(v_linha->>'linha', '')::integer,
                  nullif(v_unid_nome, ''),
                  nullif(v_cod, ''),
                  coalesce(v_exc->>'campo', ''),
                  left(coalesce(v_exc->>'original', ''), 2000),
                  left(coalesce(v_exc->>'motivo', ''), 2000));
          v_excecoes := v_excecoes + 1;
          IF coalesce(v_exc->>'campo', '') = 'CARGO' THEN
            v_exc_cargo_anotada := TRUE;
          END IF;
        END IF;
      END LOOP;
    END IF;

    -- Unidade escolar: vínculo por nome normalizado (obrigatório)
    IF v_unid_nome <> '' THEN
      SELECT u.id INTO v_unid
        FROM public.unidades_escolares u
       WHERE u.ativo
         AND public.fn_normaliza_vagas(u.nome) = public.fn_normaliza_vagas(v_unid_nome)
       ORDER BY u.codigo
       LIMIT 1;
    END IF;
    IF v_unid IS NULL OR v_ano IS NULL THEN
      CONTINUE; -- já anotado como exceção (unidade/ano inválidos não gravam vaga)
    END IF;

    v_cargo_id := nullif(btrim(coalesce(v_linha->>'cargo_id', '')), '')::uuid;
    v_funcao_id := nullif(btrim(coalesce(v_linha->>'funcao_id', '')), '')::uuid;
    v_funcao_texto := coalesce(v_linha->>'funcao_texto', '');

    -- MUDANÇA 2 — CARGO é obrigatório: sem cargo E sem função (id ou texto)
    -- a linha NÃO é gravada neste lote (fica nas exceções para reimportação).
    -- FUNÇÃO não é obrigatória: com cargo resolvido grava com função nula.
    IF v_cargo_id IS NULL AND v_funcao_id IS NULL AND btrim(v_funcao_texto) = '' THEN
      v_nao_gravadas := v_nao_gravadas + 1;
      IF NOT v_exc_cargo_anotada THEN
        INSERT INTO public.importacoes_vagas_excecoes
          (importacao_lote_id, linha, unidade_nome, codigo_origem, campo, original, motivo)
        VALUES (v_lote_id,
                nullif(v_linha->>'linha', '')::integer,
                nullif(v_unid_nome, ''),
                nullif(v_cod, ''),
                'CARGO',
                left(coalesce(v_linha->>'cargo_original', ''), 2000),
                'Cargo obrigatório não resolvido — linha não gravada neste lote');
        v_excecoes := v_excecoes + 1;
      END IF;
      CONTINUE;
    END IF;

    -- Função chegou só por id: preenche o texto com o nome do catálogo
    -- (reimportação posterior compara/preenche por codigo_origem).
    IF v_funcao_id IS NOT NULL AND btrim(v_funcao_texto) = '' THEN
      SELECT f.nome INTO v_funcao_texto
        FROM public.funcoes f
       WHERE f.id = v_funcao_id
       LIMIT 1;
 v_funcao_texto := coalesce(v_funcao_texto, '');
    END IF;

    v_periodo := nullif(btrim(coalesce(v_linha->>'periodo', '')), '');
    v_modalidade := coalesce(nullif(btrim(coalesce(v_linha->>'modalidade', '')), ''), 'FIXO');
    v_tit := nullif(btrim(coalesce(v_linha->>'titular_id', '')), '')::uuid;
    v_tit_nome := left(coalesce(v_linha->>'titular_nome', ''), 200);
    v_ocu := nullif(btrim(coalesce(v_linha->>'ocupante_id', '')), '')::uuid;
    v_ocu_nome := left(coalesce(v_linha->>'ocupante_nome', ''), 200);
    v_turma_nome := btrim(coalesce(v_linha->>'turma_nome', ''));

    -- Proteção de vínculo inválido: ocupante/titular têm de existir e estar ativos.
    IF v_ocu IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.profissionais p WHERE p.id = v_ocu AND p.ativo
    ) THEN
      v_ocu := NULL;
    END IF;
    IF v_tit IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.profissionais p WHERE p.id = v_tit AND p.ativo
    ) THEN
      v_tit := NULL;
    END IF;

    -- REGRA CENTRAL: só a resolução do ocupante define o status gravado.
    -- O STATUS da planilha é informativo e é IGNORADO aqui de propósito.
    v_status_final := CASE WHEN v_ocu IS NOT NULL THEN 'OCUPADA' ELSE 'ABERTA' END;

    IF v_turma_nome <> '' THEN
      SELECT t.id INTO v_turma_id
        FROM public.turmas t
       WHERE t.ano_letivo = v_ano
         AND public.fn_normaliza_vagas(t.nome) = public.fn_normaliza_vagas(v_turma_nome)
       LIMIT 1;
    END IF;

    v_observacao := btrim(coalesce(v_linha->>'observacao', ''));
    IF v_turma_nome <> '' AND v_turma_id IS NULL THEN
      v_observacao := concat(
        'Turma informada na importação: ', v_turma_nome,
        CASE WHEN v_observacao <> '' THEN ' — ' || v_observacao ELSE '' END
      );
    END IF;

    -- Idempotência: 1) codigo_origem + ano_letivo; 2) chave natural
    IF v_cod <> '' THEN
      SELECT vg.id INTO v_vaga_id
        FROM public.vaga vg
       WHERE vg.codigo_origem = v_cod AND vg.ano_letivo = v_ano
       LIMIT 1;
    END IF;
    IF v_vaga_id IS NULL THEN
      SELECT vg.id INTO v_vaga_id
        FROM public.vaga vg
       WHERE vg.unidade_escolar_id = v_unid
         AND vg.ano_letivo = v_ano
         AND public.fn_normaliza_vagas(vg.funcao) = public.fn_normaliza_vagas(v_funcao_texto)
         AND coalesce(vg.turma_id::text, '') = coalesce(v_turma_id::text, '')
         AND coalesce(vg.periodo, '') = coalesce(v_periodo, '')
         AND coalesce(vg.cargo_id::text, '') = coalesce(v_cargo_id::text, '')
       ORDER BY vg.created_at
       LIMIT 1;
    END IF;

    IF v_vaga_id IS NOT NULL THEN
      UPDATE public.vaga SET
        funcao = v_funcao_texto,
        funcao_id = v_funcao_id,
        periodo = v_periodo,
        modalidade = v_modalidade,
        cargo_id = v_cargo_id,
        status = v_status_final,
        tipo_vinculo = CASE WHEN v_funcao_id IS NOT NULL THEN 'FUNCAO' ELSE 'CARGO' END,
        profissional_titular_id = v_tit,
        profissional_ocupante_id = v_ocu,
        nome_ocupante = CASE WHEN v_ocu IS NULL THEN nullif(v_ocu_nome, '') ELSE NULL END,
        servidor_id = v_ocu,
        turma_id = v_turma_id,
        observacao = nullif(v_observacao, ''),
        codigo_origem = coalesce(codigo_origem, nullif(v_cod, '')),
        importacao_lote_id = coalesce(importacao_lote_id, v_lote_id),
        updated_at = now()
      WHERE id = v_vaga_id;
      v_atualizadas := v_atualizadas + 1;
    ELSE
      -- codigo fica NULL: o trigger trg_generate_vaga_codigo gera VAGP-XXXX
      INSERT INTO public.vaga
        (unidade_escolar_id, ano_letivo, configuracao_rh_id, configuracao_rh_linha_id,
         funcao, funcao_id, periodo, modalidade, cargo_id, status, tipo_vinculo,
         profissional_titular_id, profissional_ocupante_id, nome_ocupante,
         servidor_id, turma_id, observacao, codigo_origem, importacao_lote_id)
      VALUES
        (v_unid, v_ano, NULL, NULL,
         v_funcao_texto, v_funcao_id, v_periodo, v_modalidade, v_cargo_id, v_status_final,
         CASE WHEN v_funcao_id IS NOT NULL THEN 'FUNCAO' ELSE 'CARGO' END,
         v_tit, v_ocu, CASE WHEN v_ocu IS NULL THEN nullif(v_ocu_nome, '') ELSE NULL END,
         v_ocu, v_turma_id, nullif(v_observacao, ''), nullif(v_cod, ''), v_lote_id)
      RETURNING id INTO v_vaga_id;
      v_novas := v_novas + 1;
    END IF;

    -- Vínculo: SÓ o OCUPANTE gera linha em profissional_vagas
    -- (equivalente server-side da sincronização "Substituição de Vínculo").
    IF v_ocu IS NOT NULL THEN
      SELECT pv.profissional_id INTO v_vinc_anterior
        FROM public.profissional_vagas pv
       WHERE pv.vaga_id = v_vaga_id AND pv.profissional_id <> v_ocu
       LIMIT 1;
      IF v_vinc_anterior IS NOT NULL THEN
        DELETE FROM public.profissional_vagas
         WHERE vaga_id = v_vaga_id AND profissional_id = v_vinc_anterior;
        INSERT INTO public.auditoria (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
        VALUES (
          'Vaga',
          'Substituição de Vínculo',
          format('Importação de Vagas: vínculo do profissional anterior removido — vaga %s (linha %s).',
                 coalesce(v_cod, v_vaga_id::text), coalesce(v_linha->>'linha', '')),
          p_usuario_nome,
          p_usuario_email,
          jsonb_build_object(
            'modulo', 'importacao_vagas',
            'vaga_id', v_vaga_id,
            'profissional_anterior_id', v_vinc_anterior,
            'profissional_novo_id', v_ocu,
            'cargo_id', v_cargo_id
          )
        );
      END IF;

      INSERT INTO public.profissional_vagas (profissional_id, vaga_id, cargo_id, titular)
      VALUES (v_ocu, v_vaga_id, v_cargo_id, false)
      ON CONFLICT (profissional_id, vaga_id) DO UPDATE
        SET cargo_id = excluded.cargo_id,
            titular = excluded.titular,
            updated_at = now();
    ELSE
      -- Ocupante vazio/limpo na reimportação: devolve a vaga a ABERTA
      -- (status já gravado acima) e remove qualquer vínculo existente.
      DELETE FROM public.profissional_vagas WHERE vaga_id = v_vaga_id;
    END IF;

    IF v_funcao_id IS NULL AND btrim(v_funcao_texto) = '' THEN
      v_sem_funcao := v_sem_funcao + 1;
    END IF;
    IF v_tit IS NULL AND v_ocu IS NULL THEN
      v_sem_prof := v_sem_prof + 1;
    END IF;
  END LOOP;

  UPDATE public.importacoes_vagas_lote SET
    total_linhas = v_total,
    vagas_novas = v_novas,
    vagas_atualizadas = v_atualizadas,
    sem_funcao = v_sem_funcao,
    sem_profissional = v_sem_prof,
    excecoes = v_excecoes,
    updated_at = now()
  WHERE id = v_lote_id;

  INSERT INTO public.auditoria (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES (
    'Vaga',
    'Importação de Vagas',
    format(
      'Importação do arquivo %s: %s linha(s) processada(s) — %s vaga(s) nova(s), %s atualizada(s) (idempotente por código de origem); %s sem função; %s sem profissional vinculado; %s não gravada(s) por cargo obrigatório em aberto; %s exceção(ões) em lista. Status da vaga decorre do ocupante resolvido.',
      p_arquivo_nome, v_total, v_novas, v_atualizadas, v_sem_funcao, v_sem_prof, v_nao_gravadas, v_excecoes
    ),
    p_usuario_nome,
    p_usuario_email,
    jsonb_build_object(
      'modulo', 'importacao_vagas',
      'lote_id', v_lote_id,
      'lote_codigo', (SELECT codigo FROM public.importacoes_vagas_lote WHERE id = v_lote_id),
      'arquivo_nome', p_arquivo_nome,
      'total_linhas', v_total,
      'vagas_novas', v_novas,
      'vagas_atualizadas', v_atualizadas,
      'sem_funcao', v_sem_funcao,
      'sem_profissional', v_sem_prof,
      'nao_gravadas', v_nao_gravadas,
      'excecoes', v_excecoes
    )
  );

  RETURN jsonb_build_object(
    'lote_id', v_lote_id,
    'total_linhas', v_total,
    'vagas_novas', v_novas,
    'vagas_atualizadas', v_atualizadas,
    'sem_funcao', v_sem_funcao,
    'sem_profissional', v_sem_prof,
    'nao_gravadas', v_nao_gravadas,
    'excecoes', v_excecoes
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.importar_vagas_lote(TEXT, JSONB, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.importar_vagas_lote(TEXT, JSONB, TEXT, TEXT)
  TO authenticated;
