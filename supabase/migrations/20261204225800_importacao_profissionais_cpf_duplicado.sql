-- ============================================================================
-- Importação de Profissionais — recusa de CPF duplicado com mensagem amigável
--
-- Problema: a RPC importar_profissionais_lote resolvia o profissional só por
-- e-mail; quando a planilha trazia um CPF já pertencente a OUTRO profissional
-- (e-mail diferente), o INSERT explodia com o erro cru
-- "duplicate key value violates unique constraint profissionais_cpf_unico_idx".
--
-- Esta migração REESCREVE public.importar_profissionais_lote (CREATE OR REPLACE
-- — a migração original 20261203090000 não é editada) com:
--   1. Pré-checagem do lote ANTES de qualquer gravação:
--      a. CPF repetido dentro do próprio arquivo → recusa o lote inteiro
--         nomeando as duas linhas/candidatos;
--      b. CPF já cadastrado em outro profissional → recusa o lote inteiro
--         nomeando CPF formatado, linha da planilha, candidato da linha e o
--         profissional já cadastrado que tem esse CPF. Linhas cujo e-mail já
--         existe no cadastro (caminho de ATUALIZAÇÃO por e-mail) não geram
--         conflito: o CPF da planilha é delas.
--   2. Rede de segurança por linha (caso algum caso escappe à pré-checagem,
--      ex.: CPF mascarado no cadastro existente): o INSERT de profissional novo
--      compara por dígitos e lança a mesma mensagem amigável.
-- A transação permanece atômica: RAISE EXCEPTION aborta tudo — nada parcial
-- fica gravado (o lote criado antes da exceção é desfeito pelo rollback).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_formatar_cpf_importacao(p_cpf_dig TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_cpf_dig IS NULL OR length(p_cpf_dig) <> 11 THEN coalesce(p_cpf_dig, '(sem CPF)')
    ELSE substr(p_cpf_dig, 1, 3) || '.' || substr(p_cpf_dig, 4, 3) || '.' ||
         substr(p_cpf_dig, 7, 3) || '-' || substr(p_cpf_dig, 10, 2)
  END
$$;

CREATE OR REPLACE FUNCTION public.importar_profissionais_lote(
  p_arquivo_nome TEXT,
  p_linhas JSONB,
  p_usuario_nome TEXT,
  p_usuario_email TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lote_id UUID;
  v_total INTEGER := 0;
  v_novos INTEGER := 0;
  v_atualizados INTEGER := 0;
  v_form_criadas INTEGER := 0;
  v_form_atualizadas INTEGER := 0;
  v_especialidades INTEGER := 0;
  v_excecoes INTEGER := 0;
  v_linha JSONB;
  v_form JSONB;
  v_prof_id UUID;
  v_email TEXT;
  v_unidade_id UUID;
  v_esp_id UUID;
  v_esp_nome TEXT;
  v_ordem SMALLINT;
  v_titulo TEXT;
  v_form_id UUID;
  v_ja_existia BOOLEAN;
  v_titulos_vistos TEXT[] := ARRAY[]::TEXT[];
  v_qtd_titulos INTEGER;
  -- CPF duplicado
  v_cpf_dig TEXT;
  v_num_linha INTEGER;
  v_outro_prof_id UUID;
  v_outro_nome TEXT;
  v_outro_email TEXT;
  -- Par duplicado dentro do arquivo
  v_a_linha TEXT;
  v_a_nome TEXT;
  v_a_email TEXT;
  v_b_linha TEXT;
  v_b_nome TEXT;
  v_b_email TEXT;
  v_cpf_formatado TEXT;
BEGIN
  IF p_linhas IS NULL OR jsonb_typeof(p_linhas) <> 'array' THEN
    RAISE EXCEPTION 'Corpo de importação inválido.';
  END IF;

  -- -------------------------------------------------------------------------
  -- PRÉ-CHECAGEM 1: CPF repetido DENTRO do próprio arquivo (linhas com
  -- e-mails diferentes não foram agrupadas pelo frontend). Recusa o lote
  -- inteiro nomeando as duas linhas/candidatos. Antes de qualquer gravação.
  -- -------------------------------------------------------------------------
  WITH linhas AS (
    SELECT t.e, t.ord,
           regexp_replace(coalesce(t.e->>'cpf', ''), '\D', '', 'g') AS cpf_dig,
           coalesce(nullif(btrim(coalesce(t.e->>'linha', '')), ''), t.ord::text) AS linha_txt
      FROM jsonb_array_elements(p_linhas) WITH ORDINALITY AS t(e, ord)
  )
  SELECT a.linha_txt, coalesce(a.e->>'nome', '(sem nome)'), coalesce(a.e->>'email', '(sem e-mail)'),
         b.linha_txt, coalesce(b.e->>'nome', '(sem nome)'), coalesce(b.e->>'email', '(sem e-mail)'),
         public.fn_formatar_cpf_importacao(a.cpf_dig)
    INTO v_a_linha, v_a_nome, v_a_email, v_b_linha, v_b_nome, v_b_email, v_cpf_formatado
    FROM linhas a
    JOIN linhas b
      ON b.ord > a.ord AND b.cpf_dig <> '' AND b.cpf_dig = a.cpf_dig
   WHERE a.cpf_dig <> ''
   ORDER BY a.ord
   LIMIT 1;

  IF v_cpf_formatado IS NOT NULL THEN
    RAISE EXCEPTION
      'Não foi possível gravar: o CPF % aparece nas linhas % (candidato %, %) e % (candidato %, %) da planilha com e-mails diferentes. Corrija a planilha e importe novamente.',
      v_cpf_formatado, v_a_linha, v_a_nome, v_a_email, v_b_linha, v_b_nome, v_b_email;
  END IF;

  -- -------------------------------------------------------------------------
  -- PRÉ-CHECAGEM 2: CPF já cadastrado para OUTRO profissional. Recusa o lote
  -- inteiro antes de gravar qualquer coisa (mensagem amigável nomeando CPF
  -- formatado, linha da planilha, candidato da linha e o dono atual do CPF).
  -- Linhas cujo e-mail já existe no cadastro são caminho de ATUALIZAÇÃO
  -- (vínculo por e-mail) e não conflitam com o próprio CPF.
  -- -------------------------------------------------------------------------
  WITH linhas AS (
    SELECT t.e, t.ord,
           regexp_replace(coalesce(t.e->>'cpf', ''), '\D', '', 'g') AS cpf_dig,
           coalesce(nullif(btrim(coalesce(t.e->>'linha', '')), ''), t.ord::text) AS linha_txt
      FROM jsonb_array_elements(p_linhas) WITH ORDINALITY AS t(e, ord)
  ),
  cadastrados AS (
    SELECT p.nome,
           coalesce(p.email_profissional, '') AS email_profissional,
           regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') AS cpf_dig
      FROM public.profissionais p
     WHERE p.cpf IS NOT NULL
  )
  SELECT l.linha_txt, coalesce(l.e->>'nome', '(sem nome)'), coalesce(l.e->>'email', '(sem e-mail)'),
         l.cpf_dig, c.nome, c.email_profissional
    INTO v_a_linha, v_a_nome, v_a_email, v_cpf_dig, v_outro_nome, v_outro_email
    FROM linhas l
    JOIN cadastrados c ON c.cpf_dig = l.cpf_dig
   WHERE l.cpf_dig <> ''
     AND NOT EXISTS (
       SELECT 1 FROM public.profissionais pe
        WHERE coalesce(l.e->>'email', '') <> ''
          AND lower(btrim(coalesce(pe.email_profissional, ''))) = lower(btrim(coalesce(l.e->>'email', '')))
     )
   ORDER BY l.ord
   LIMIT 1;

  IF v_outro_nome IS NOT NULL THEN
    RAISE EXCEPTION
      'Não foi possível gravar: o CPF % (linha % da planilha, candidato %, %) já está cadastrado para % (%). Corrija a planilha e importe novamente.',
      public.fn_formatar_cpf_importacao(v_cpf_dig),
      v_a_linha, v_a_nome, v_a_email, v_outro_nome,
      CASE WHEN v_outro_email <> '' THEN v_outro_email ELSE '(sem e-mail)' END;
  END IF;

  -- -------------------------------------------------------------------------
  -- Gravação (idêntica à migração original, com rede de segurança por linha)
  -- -------------------------------------------------------------------------
  INSERT INTO public.importacoes_profissionais_lote (arquivo_nome, usuario_nome, usuario_email)
  VALUES (p_arquivo_nome, p_usuario_nome, p_usuario_email)
  RETURNING id INTO v_lote_id;

  FOR v_linha IN SELECT * FROM jsonb_array_elements(p_linhas) LOOP
    v_email := lower(btrim(coalesce(v_linha->>'email', '')));
    v_total := v_total + 1;

    IF coalesce(v_linha->>'nome', '') = '' THEN
      CONTINUE;
    END IF;

    -- Exceções desta linha (nunca gravadas como formação)
    IF jsonb_typeof(v_linha->'excecoes') = 'array' THEN
      FOR v_form IN SELECT * FROM jsonb_array_elements(v_linha->'excecoes') LOOP
        IF coalesce(v_form->>'original', '') <> '' THEN
          INSERT INTO public.importacoes_profissionais_excecoes
            (importacao_lote_id, nome_profissional, email_profissional, original, motivo)
          VALUES (v_lote_id, v_linha->>'nome', v_email, v_form->>'original', coalesce(v_form->>'motivo', ''));
          v_excecoes := v_excecoes + 1;
        END IF;
      END LOOP;
    END IF;

    IF jsonb_typeof(v_linha->'formacoes') <> 'array'
       OR jsonb_array_length(v_linha->'formacoes') = 0 THEN
      CONTINUE;
    END IF;

    -- Resolver o profissional: vínculo por e-mail (mesmo mecanismo do
    -- sincronizar_inscricao_profissional). Atualiza; nunca duplica.
    v_prof_id := NULL;
    IF v_email <> '' THEN
      SELECT p.id INTO v_prof_id
        FROM public.profissionais p
       WHERE lower(btrim(p.email_profissional)) = v_email
       ORDER BY p.created_at
       LIMIT 1;
    END IF;

    IF v_prof_id IS NULL THEN
      -- Profissional novo: identificador automático PROF-XXXX vem do trigger
      -- trg_generate_profissional_codigo. codigo_sama é NOT NULL com índice
      -- UNIQUE: usa marcador determinístico por e-mail/nome (reversível).
      SELECT u.id INTO v_unidade_id
        FROM public.unidades_escolares u
       WHERE lower(btrim(u.nome)) = lower(btrim(coalesce(v_linha->>'unidade_nome', '')))
       LIMIT 1;
      IF v_unidade_id IS NULL THEN
        SELECT u.id INTO v_unidade_id FROM public.unidades_escolares u WHERE u.ativo ORDER BY u.codigo LIMIT 1;
      END IF;
      IF v_unidade_id IS NULL THEN
        v_excecoes := v_excecoes + 1;
        INSERT INTO public.importacoes_profissionais_excecoes
          (importacao_lote_id, nome_profissional, email_profissional, original, motivo)
        VALUES (v_lote_id, v_linha->>'nome', v_email,
                coalesce(v_linha->'formacoes'->0->>'titulo', ''),
                'Profissional novo sem unidade escolar cadastrada no sistema.');
        CONTINUE;
      END IF;

      -- Rede de segurança por linha: compara por DÍGITOS (ignorando máscara),
      -- cobrindo também CPFs já cadastrados mascarados (fora do alcance da
      -- pré-checagem 2, que compara colunas gravadas). Nunca deve acontecer
      -- com a pré-checagem ativa, mas garante a mensagem amigável.
      v_cpf_dig := regexp_replace(coalesce(v_linha->>'cpf', ''), '\D', '', 'g');
      IF v_cpf_dig <> '' THEN
        SELECT p.id, p.nome, p.email_profissional
          INTO v_outro_prof_id, v_outro_nome, v_outro_email
          FROM public.profissionais p
         WHERE regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') = v_cpf_dig
         ORDER BY p.created_at
         LIMIT 1;
        IF v_outro_prof_id IS NOT NULL THEN
          v_num_linha := CASE
            WHEN btrim(coalesce(v_linha->>'linha', '')) ~ '^[0-9]+$'
            THEN (btrim(v_linha->>'linha'))::integer
            ELSE 0
          END;
          RAISE EXCEPTION
            'Não foi possível gravar: o CPF % (linha % da planilha, candidato %, %) já está cadastrado para % (%). Corrija a planilha e importe novamente.',
            public.fn_formatar_cpf_importacao(v_cpf_dig),
            CASE WHEN v_num_linha > 0 THEN v_num_linha::TEXT ELSE 'não informada' END,
            coalesce(v_linha->>'nome', '(sem nome)'),
            coalesce(v_linha->>'email', '(sem e-mail)'),
            coalesce(v_outro_nome, '(sem nome)'),
            coalesce(v_outro_email, '(sem e-mail)');
        END IF;
      END IF;

      INSERT INTO public.profissionais (nome, email_profissional, unidade_escolar_id, cpf, codigo_sama, status_profissional)
      VALUES (
        left(v_linha->>'nome', 200),
        nullif(v_email, ''),
        v_unidade_id,
        nullif(coalesce(v_linha->>'cpf', ''), ''),
        'IMP-' || substr(md5(coalesce(v_email, v_linha->>'nome')), 1, 12),
        'PS'
      ) RETURNING id INTO v_prof_id;
      v_novos := v_novos + 1;
    ELSE
      v_atualizados := v_atualizados + 1;
    END IF;

    -- Formações: títulos DISTINTOS (até 3), atualiza em vez de duplicar
    v_titulos_vistos := ARRAY[]::TEXT[];
    v_qtd_titulos := 0;
    FOR v_form IN SELECT * FROM jsonb_array_elements(v_linha->'formacoes') LOOP
      v_titulo := lower(btrim(coalesce(v_form->>'titulo', '')));
      CONTINUE WHEN v_titulo = '' OR v_titulo = any(v_titulos_vistos);
      v_qtd_titulos := v_qtd_titulos + 1;
      IF v_qtd_titulos > 3 THEN
        v_excecoes := v_excecoes + 1;
        INSERT INTO public.importacoes_profissionais_excecoes
          (importacao_lote_id, nome_profissional, email_profissional, original, motivo)
        VALUES (v_lote_id, v_linha->>'nome', v_email, coalesce(v_form->>'original', v_titulo),
                'Mais de 3 títulos distintos para o mesmo profissional (limite de 3 formações).');
        CONTINUE;
      END IF;
      v_titulos_vistos := array_append(v_titulos_vistos, v_titulo);
      v_ordem := v_qtd_titulos::SMALLINT;

      -- Especialidade de atuação (somente casamento CLARO com o catálogo de 4;
      -- nunca cria especialidade nova)
      v_esp_id := NULL;
      v_esp_nome := nullif(btrim(coalesce(v_form->>'especialidade_nome', '')), '');
      IF v_esp_nome IS NOT NULL THEN
        SELECT e.id INTO v_esp_id FROM public.especializacoes e WHERE e.nome = v_esp_nome LIMIT 1;
      END IF;

      SELECT pf.id INTO v_form_id
        FROM public.profissional_formacoes pf
       WHERE pf.profissional_id = v_prof_id AND pf.ordem = v_ordem;
      v_ja_existia := (v_form_id IS NOT NULL);

      IF v_ja_existia THEN
        UPDATE public.profissional_formacoes SET
          titulo = left(coalesce(v_form->>'titulo', ''), 500),
          horas = nullif(coalesce(v_form->>'horas', ''), '')::integer,
          observacao = nullif(coalesce(v_form->>'observacao', ''), ''),
          original = left(coalesce(v_form->>'original', ''), 2000),
          importacao_lote_id = v_lote_id,
          updated_at = now()
        WHERE id = v_form_id;
        v_form_atualizadas := v_form_atualizadas + 1;
      ELSE
        INSERT INTO public.profissional_formacoes
          (profissional_id, ordem, titulo, horas, observacao, original, importacao_lote_id)
        VALUES (
          v_prof_id, v_ordem,
          left(coalesce(v_form->>'titulo', ''), 500),
          nullif(coalesce(v_form->>'horas', ''), '')::integer,
          nullif(coalesce(v_form->>'observacao', ''), ''),
          left(coalesce(v_form->>'original', ''), 2000),
          v_lote_id
        );
        v_form_criadas := v_form_criadas + 1;
      END IF;

      IF v_esp_id IS NOT NULL THEN
        INSERT INTO public.profissional_especializacoes (profissional_id, especializacao_id)
        VALUES (v_prof_id, v_esp_id)
        ON CONFLICT (profissional_id, especializacao_id) DO NOTHING;
        IF NOT FOUND THEN
          v_especialidades := v_especialidades + 1;
        END IF;
      END IF;
    END LOOP;
  END LOOP;

  UPDATE public.importacoes_profissionais_lote SET
    total_linhas = v_total,
    profissionais_novos = v_novos,
    profissionais_atualizados = v_atualizados,
    formacoes_criadas = v_form_criadas,
    formacoes_atualizadas = v_form_atualizadas,
    especialidades_atribuidas = v_especialidades,
    excecoes = v_excecoes,
    updated_at = now()
  WHERE id = v_lote_id;

  -- Auditoria (quem, quando, quantos registros)
  INSERT INTO public.auditoria (entidade, acao, descricao, usuario_id, usuario_nome, usuario_email, detalhes)
  VALUES (
    'Profissional',
    'Importação de Profissionais',
    format(
      'Importação do arquivo %s: %s linha(s) processada(s) — %s profissional(is) novo(s), %s atualizado(s) por e-mail; %s formação(ões) gravada(s); %s especialidade(s) atribuída(s); %s exceção(ões) em lista.',
      p_arquivo_nome, v_total, v_novos, v_atualizados,
      v_form_criadas + v_form_atualizadas, v_especialidades, v_excecoes
    ),
    null,
    p_usuario_nome,
    p_usuario_email,
    jsonb_build_object(
      'modulo', 'importacao_profissionais',
      'lote_id', v_lote_id,
      'lote_codigo', (SELECT codigo FROM public.importacoes_profissionais_lote WHERE id = v_lote_id),
      'arquivo_nome', p_arquivo_nome,
      'total_linhas', v_total,
      'profissionais_novos', v_novos,
      'profissionais_atualizados', v_atualizados,
      'formacoes_criadas', v_form_criadas,
      'formacoes_atualizadas', v_form_atualizadas,
      'especialidades_atribuidas', v_especialidades,
      'excecoes', v_excecoes
    )
  );

  RETURN jsonb_build_object(
    'lote_id', v_lote_id,
    'total_linhas', v_total,
    'profissionais_novos', v_novos,
    'profissionais_atualizados', v_atualizados,
    'formacoes_criadas', v_form_criadas,
    'formacoes_atualizadas', v_form_atualizadas,
    'especialidades_atribuidas', v_especialidades,
    'excecoes', v_excecoes
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.importar_profissionais_lote(TEXT, JSONB, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.importar_profissionais_lote(TEXT, JSONB, TEXT, TEXT)
  TO authenticated, service_role;
