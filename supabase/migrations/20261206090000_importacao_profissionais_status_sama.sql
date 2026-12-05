-- ============================================================================
-- Importação de Profissionais — pacote de correções (migração NOVA; não edita
-- migrações já aplicadas):
-- 1. Rastreio de lote independente do código SAMA: nova tabela
--    public.importacoes_profissionais_itens (lote → profissional criado ou
--    apenas atualizado). A reversão passa a usar esta tabela e NÃO usa mais o
--    marcador codigo_sama LIKE 'IMP-%'.
-- 2. RPC importar_profissionais_lote atualizada:
--    - status da planilha (Fixado/PSS/PS) gravado no profissional NOVO;
--      profissional existente MANTÉM o status atual;
--    - codigo_sama REAL da planilha gravado no profissional novo;
--    - periodo_fixacao normalizado no INSERT (existente: só se vazio);
--    - matriculas + matriculas_admissoes (jsonb [{matricula, data}]);
--    - título de pós educacional sem casamento no catálogo CRIA nova
--      especialização no catálogo (classificacoes = {'Pós-Graduação'}) e a
--      vincula ao profissional (rastreada para a reversão).
-- 3. RPC reverter_importacao_profissionais atualizada: desfaz formações,
--    especialidades de atuação, especializações NOVAS criadas pelo lote (se não
--    em uso fora dele) e profissionais CRIADOS pelo lote — sem atingir os que
--    já existiam.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Itens do lote (rastreio criado/atualizado, independente do código)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.importacoes_profissionais_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  importacao_lote_id UUID NOT NULL REFERENCES public.importacoes_profissionais_lote(id) ON DELETE CASCADE,
  profissional_id UUID NOT NULL REFERENCES public.profissionais(id) ON DELETE CASCADE,
  criado BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_importacao_prof_item UNIQUE (importacao_lote_id, profissional_id)
);

CREATE INDEX IF NOT EXISTS idx_importacao_prof_itens_lote
  ON public.importacoes_profissionais_itens(importacao_lote_id);
CREATE INDEX IF NOT EXISTS idx_importacao_prof_itens_prof
  ON public.importacoes_profissionais_itens(profissional_id);

ALTER TABLE public.importacoes_profissionais_itens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select_importacoes_prof_itens" ON public.importacoes_profissionais_itens;
CREATE POLICY "authenticated_select_importacoes_prof_itens" ON public.importacoes_profissionais_itens
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "authenticated_write_importacoes_prof_itens" ON public.importacoes_profissionais_itens;
CREATE POLICY "authenticated_write_importacoes_prof_itens" ON public.importacoes_profissionais_itens
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 2. RPC de gravação
-- ----------------------------------------------------------------------------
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
  v_esp_novas INTEGER := 0;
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
  v_status TEXT;
  v_sama TEXT;
  v_periodo TEXT;
  v_matriculas TEXT[];
  v_admissoes JSONB;
  v_m JSONB;
  v_mat TEXT;
  v_data TEXT;
  v_sama_existe BOOLEAN;
  v_ja_criada UUID;
BEGIN
  IF p_linhas IS NULL OR jsonb_typeof(p_linhas) <> 'array' THEN
    RAISE EXCEPTION 'Corpo de importação inválido.';
  END IF;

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

    -- Matrículas + datas de ingresso: [{matricula, data}] (data vazia = sem data)
    v_matriculas := ARRAY[]::TEXT[];
    v_admissoes := '[]'::JSONB;
    IF jsonb_typeof(v_linha->'matriculas') = 'array' THEN
      FOR v_m IN SELECT * FROM jsonb_array_elements(v_linha->'matriculas') LOOP
        v_mat := btrim(coalesce(v_m->>'matricula', ''));
        v_data := btrim(coalesce(v_m->>'data', ''));
        CONTINUE WHEN v_mat = '';
        IF NOT (v_mat = any(v_matriculas)) THEN
          v_matriculas := array_append(v_matriculas, v_mat);
        END IF;
        v_admissoes := v_admissoes || jsonb_build_array(
          jsonb_build_object('matricula', v_mat, 'data', nullif(v_data, ''))
        );
      END LOOP;
    END IF;

    IF jsonb_typeof(v_linha->'formacoes') <> 'array'
       OR jsonb_array_length(v_linha->'formacoes') = 0 THEN
      CONTINUE;
    END IF;

    -- Resolver o profissional: vínculo por e-mail. Atualiza; nunca duplica.
    v_prof_id := NULL;
    IF v_email <> '' THEN
      SELECT p.id INTO v_prof_id
        FROM public.profissionais p
       WHERE lower(btrim(p.email_profissional)) = v_email
       ORDER BY p.created_at
       LIMIT 1;
    END IF;

    IF v_prof_id IS NULL THEN
      -- Profissional novo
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

      -- Status da planilha: 'Fixado' | 'PSS' | 'PS' (vazio/ilegível => 'PS').
      v_status := btrim(coalesce(v_linha->>'status', ''));
      IF v_status NOT IN ('Fixado', 'PSS', 'PS') THEN
        v_status := 'PS';
      END IF;

      -- Código SAMA REAL da planilha (col. D). codigo_sama é NOT NULL + UNIQUE:
      -- vazio ou colisão ganha sufixo determinístico (reversão NÃO depende dele).
      v_sama := btrim(coalesce(v_linha->>'codigo_sama', ''));
      IF v_sama = '' THEN
        v_sama := 'SEM-SAMA-' || substr(md5(coalesce(v_email, v_linha->>'nome')), 1, 12);
      ELSE
        SELECT EXISTS (
          SELECT 1 FROM public.profissionais p
           WHERE lower(btrim(p.codigo_sama)) = lower(v_sama)
        ) INTO v_sama_existe;
        IF v_sama_existe THEN
          v_sama := v_sama || '-' || substr(md5(coalesce(v_email, v_linha->>'nome')), 1, 6);
        END IF;
      END IF;

      -- Período de fixação: só os valores do catálogo; fora dele grava vazio.
      v_periodo := btrim(coalesce(v_linha->>'periodo_fixacao', ''));
      IF v_periodo NOT IN ('Manhã', 'Tarde', 'Integral', 'Noite') THEN
        v_periodo := NULL;
      END IF;

      INSERT INTO public.profissionais (nome, email_profissional, unidade_escolar_id, cpf, codigo_sama, status_profissional, periodo_fixacao, matriculas, matriculas_admissoes)
      VALUES (
        left(v_linha->>'nome', 200),
        nullif(v_email, ''),
        v_unidade_id,
        nullif(coalesce(v_linha->>'cpf', ''), ''),
        left(v_sama, 100),
        v_status,
        v_periodo,
        v_matriculas,
        v_admissoes
      ) RETURNING id INTO v_prof_idéro_id;
      v_novos := v_novos + 1;

      INSERT INTO public.importacoes_profissionais_itens (importacao_lote_id, profissional_id, criado)
      VALUES (v_lote_id, v_prof_id, true);
    ELSE
      -- Profissional existente: mantém status e codigo_sama; preenche só campos vazios.
      v_atualizados := v_atualizados + 1;
      UPDATE public.profissionais SET
        periodo_fixacao = coalesce(periodo_fixacao, nullif(btrim(coalesce(v_linha->>'periodo_fixacao', '')), '')),
        matriculas = CASE WHEN array_length(matriculas, 1) IS NULL OR matriculas = '{}' THEN v_matriculas ELSE matriculas END,
        matriculas_admissoes = CASE WHEN matriculas_admissoes IS NULL OR matriculas_admissoes = '[]'::JSONB THEN v_admissoes ELSE matriculas_admissoes END,
        updated_at = now()
      WHERE id = v_prof_id;

      INSERT INTO public.importacoes_profissionais_itens (importacao_lote_id, profissional_id, criado)
      VALUES (v_lote_id, v_prof_id, false)
      ON CONFLICT (importacao_lote_id, profissional_id) DO NOTHING;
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

      -- Especialidade de atuação: casamento CLARO com o catálogo; título
      -- educacional sem casamento CRIA nova especialização no catálogo.
      v_esp_id := NULL;
      v_esp_nome := nullif(btrim(coalesce(v_form->>'especialidade_nome', '')), '');
      IF v_esp_nome IS NOT NULL THEN
        SELECT e.id INTO v_esp_id FROM public.especializacoes e WHERE e.nome = v_esp_nome LIMIT 1;
      END IF;
      IF v_esp_id IS NULL AND v_esp_nome IS NOT NULL
         AND coalesce(v_form->>'criar_especializacao_nova', 'false') = 'true' THEN
        v_ja_criada := NULL;
        SELECT e.id INTO v_ja_criada FROM public.especializacoes e
         WHERE lower(btrim(e.nome)) = lower(v_esp_nome) LIMIT 1;
        IF v_ja_criada IS NULL THEN
          INSERT INTO public.especializacoes (nome, classificacoes)
          VALUES (left(v_esp_nome, 200), ARRAY['Pós-Graduação'])
          RETURNING id INTO v_esp_id;
          v_esp_novas := v_esp_novas + 1;
        ELSE
          v_esp_id := v_ja_criada;
        END IF;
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
      'Importação do arquivo %s: %s linha(s) processada(s) — %s profissional(is) novo(s), %s atualizado(s) por e-mail; %s formação(ões) gravada(s); %s especialidade(s) atribuída(s); %s especialização(ões) nova(s) no catálogo; %s exceção(ões) em lista.',
      p_arquivo_nome, v_total, v_novos, v_atualizados,
      v_form_criadas + v_form_atualizadas, v_especialidades, v_esp_novas, v_excecoes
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
      'especializacoes_novas', v_esp_novas,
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
    'especializacoes_novas', v_esp_novas,
    'excecoes', v_excecoes
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.importar_profissionais_lote(TEXT, JSONB, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.importar_profissionais_lote(TEXT, JSONB, TEXT, TEXT)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. RPC de reversão (rastreio por importacoes_profissionais_itens — sem IMP-)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reverter_importacao_profissionais(
  p_lote_id UUID,
  p_usuario_nome TEXT,
  p_usuario_email TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_formacoes_removidas INTEGER := 0;
  v_especialidades_removidas INTEGER := 0;
  v_profissionais_removidos INTEGER := 0;
  v_esp_novas_removidas INTEGER := 0;
  v_prof UUID;
  v_esp UUID;
  v_existe_lote BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.importacoes_profissionais_lote WHERE id = p_lote_id)
    INTO v_existe_lote;
  IF NOT v_existe_lote THEN
    RAISE EXCEPTION 'Lote % não encontrado.', p_lote_id;
  END IF;

  -- 1. Formações gravadas por este lote
  WITH removidas AS (
    DELETE FROM public.profissional_formacoes
     WHERE importacao_lote_id = p_lote_id
    RETURNING profissional_id
  )
  SELECT count(*) INTO v_formacoes_removidas FROM removidas;

  -- 2. Especialidades de atuação: remove os vínculos dos profissionais do lote
  WITH removidas AS (
    DELETE FROM public.profissional_especializacoes pe
     WHERE pe.profissional_id IN (
       SELECT profissional_id FROM public.importacoes_profissionais_itens
        WHERE importacao_lote_id = p_lote_id
     )
    RETURNING pe.profissional_id
  )
  SELECT count(*) INTO v_especialidades_removidas FROM removidas;

  -- 3. Especializações CRIADAS por este lote: remove do catálogo se nenhum
  --    profissional FORA do lote as usa.
  FOR v_esp IN
    SELECT DISTINCT especializacao_id FROM public.importacoes_profissionais_especializacoes
     WHERE importacao_lote_id = p_lote_id
       AND especializacao_id IS NOT NULL
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.profissional_especializacoes pe
       WHERE pe.especializacao_id = v_esp
         AND pe.profissional_id NOT IN (
           SELECT profissional_id FROM public.importacoes_profissionais_itens
            WHERE importacao_lote_id = p_lote_id
         )
    ) THEN
      DELETE FROM public.especializacoes WHERE id = v_esp;
      v_esp_novas_removidas := v_esp_novas_removidas + 1;
    END IF;
  END LOOP;

  -- 4. Profissionais CRIADOS por este lote (rastreio pela tabela de itens),
  --    desde que não tenham vínculo de vaga no sistema.
  FOR v_prof IN
    SELECT i.profissional_id FROM public.importacoes_profissionais_itens i
     WHERE i.importacao_lote_id = p_lote_id AND i.criado = true
       AND NOT EXISTS (
         SELECT 1 FROM public.profissional_vagas pv WHERE pv.profissional_id = i.profissional_id
       )
  LOOP
    DELETE FROM public.profissionais WHERE id = v_prof;
    v_profissionais_removidos := v_profissionais_removidos + 1;
  END LOOP;

  UPDATE public.importacoes_profissionais_lote
     SET status = 'REVERTIDO', updated_at = now()
   WHERE id = p_lote_id;

  DELETE FROM public.importacoes_profissionais_excecoes WHERE importacao_lote_id = p_lote_id;

  DELETE FROM public.importacoes_profissionais_itens WHERE importacao_lote_id = p_lote_id;

  INSERT INTO public.auditoria (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES (
    'Profissional',
    'Reversão de Importação de Profissionais',
    format(
      'Reversão do lote %s: %s formação(ões) removida(s), %s especialidade(s) removida(s), %s especialização(ões) nova(s) removida(s) do catálogo, %s profissional(is) novo(s) removido(s).',
      p_lote_id, v_formacoes_removidas, v_especialidades_removidas, v_esp_novas_removidas, v_profissionais_removidos
    ),
    p_usuario_nome,
    p_usuario_email,
    jsonb_build_object(
      'modulo', 'importacao_profissionais',
      'lote_id', p_lote_id,
      'formacoes_removidas', v_formacoes_removidas,
      'especialidades_removidas', v_especialidades_removidas,
      'especializacoes_novas_removidas', v_esp_novas_removidas,
      'profissionais_removidos', v_profissionais_removidos
    )
  );

  RETURN jsonb_build_object(
    'formacoes_removidas', v_formacoes_removidas,
    'especialidades_removidas', v_especialidades_removidas,
    'especializacoes_novas_removidas', v_esp_novas_removidas,
    'profissionais_removidos', v_profissionais_removidos
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reverter_importacao_profissionais(UUID, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.reverter_importacao_profissionais(UUID, TEXT, TEXT)
  TO authenticated, service_role;
