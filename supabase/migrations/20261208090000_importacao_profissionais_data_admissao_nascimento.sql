-- ============================================================================
-- Importação de Profissionais — correção da chave de data de admissão no jsonb
-- matriculas_admissoes (migração NOVA; não edita migrações já aplicadas).
--
-- Problema: a RPC importar_profissionais_lote gravava os pares como
-- [{matricula, data}] (chave "data"), mas o formato canônico da coluna — e o
-- que a aplicação lê (tela de Profissionais, cadastro manual, exportação) — é
-- [{matricula, data_admissao}] (migração 20261128213000). As datas do lote
-- atual (1039 registros) estavam gravadas mas invisíveis na tela.
--
-- 1. Correção de dados: em matriculas_admissoes, renomeia a chave "data" para
--    "data_admissao" (preservando o valor) onde exista "data" e NÃO exista
--    "data_admissao".
-- 2. Preenche a coluna escalar data_admissao (date) com a data da PRIMEIRA
--    matrícula do profissional (menor data de admissão) — mesma regra do
--    cadastro manual, usada para calcular Classe/Antigos-Novos na Rede.
-- 3. RPC importar_profissionais_lote reescrita:
--    - grava os pares com a chave data_admissao;
--    - lê os dois nomes no payload de entrada ("data" e "data_admissao") por
--      compatibilidade com quem já envia no formato canônico;
--    - grava a coluna escalar data_admissao com a data da primeira matrícula
--      no INSERT de profissional novo e no UPDATE de existente (só quando
--      estiver vazia).
--    data_nascimento: grava no INSERT; no caminho de atualização, preenche
--    apenas quando o campo está vazio (nunca sobrescreve).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Correção de dados: chave "data" → "data_admissao" em matriculas_admissoes
-- ----------------------------------------------------------------------------
UPDATE public.profissionais
   SET matriculas_admissoes = (
         SELECT jsonb_agg(
                  CASE
                    WHEN elem ? 'data' AND NOT (elem ? 'data_admissao')
                      THEN elem - 'data'
                           || jsonb_build_object('data_admissao', elem->'data')
                    ELSE elem
                  END
                  ORDER BY ord
                )
           FROM jsonb_array_elements(matriculas_admissoes) WITH ORDINALITY AS t(elem, ord)
       )
 WHERE matriculas_admissoes IS NOT NULL
   AND jsonb_typeof(matriculas_admissoes) = 'array'
   AND jsonb_array_length(matriculas_admissoes) > 0
   AND EXISTS (
         SELECT 1
           FROM jsonb_array_elements(matriculas_admissoes) e
          WHERE e ? 'data' AND NOT (e ? 'data_admissao')
       );

-- ----------------------------------------------------------------------------
-- 2. Coluna escalar data_admissao = data da PRIMEIRA matrícula (mesma regra do
--    cadastro manual: primeiro par do array — Profissionais.tsx usa [0]).
-- ----------------------------------------------------------------------------
UPDATE public.profissionais p
   SET data_admissao = (
         SELECT (e->>'data_admissao')::date
           FROM jsonb_array_elements(p.matriculas_admissoes) WITH ORDINALITY AS t(e, ord)
          WHERE e ? 'data_admissao' AND jsonb_typeof(e->'data_admissao') = 'string'
            AND (e->>'data_admissao') ~ '^\d{4}-\d{2}-\d{2}$'
          ORDER BY ord
          LIMIT 1
       )
 WHERE p.data_admissao IS NULL
   AND p.matriculas_admissoes IS NOT NULL
   AND jsonb_typeof(p.matriculas_admissoes) = 'array'
   AND jsonb_array_length(p.matriculas_admissoes) > 0
   AND EXISTS (
         SELECT 1
           FROM jsonb_array_elements(p.matriculas_admissoes) e
          WHERE e ? 'data_admissao'
       );

-- ----------------------------------------------------------------------------
-- 3. RPC de gravação: pares com data_admissao (lê "data" e "data_admissao" na
--    entrada), data_admissao escalar da primeira matrícula e data_nascimento.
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
  v_sama_atual TEXT;
  v_nascimento DATE;
  v_nascimento_txt TEXT;
  v_admissao DATE;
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

    -- Matrículas + datas de ingresso: [{matricula, data_admissao}] (formato
    -- canônico da coluna). Lê "data_admissao" e, por compatibilidade, "data"
    -- (payload antigo). Data vazia/ausente = par sem data.
    v_matriculas := ARRAY[]::TEXT[];
    v_admissoes := '[]'::JSONB;
    IF jsonb_typeof(v_linha->'matriculas') = 'array' THEN
      FOR v_m IN SELECT * FROM jsonb_array_elements(v_linha->'matriculas') LOOP
        v_mat := btrim(coalesce(v_m->>'matricula', ''));
        v_data := btrim(coalesce(v_m->>'data_admissao', v_m->>'data', ''));
        CONTINUE WHEN v_mat = '';
        IF NOT (v_mat = any(v_matriculas)) THEN
          v_matriculas := array_append(v_matriculas, v_mat);
        END IF;
        v_admissoes := v_admissoes || jsonb_build_array(
          jsonb_build_object('matricula', v_mat, 'data_admissao', nullif(v_data, ''))
        );
      END LOOP;
    END IF;

    -- Data de nascimento (AAAA-MM-DD ou vazio) e admissão escalar (data da
    -- PRIMEIRA matrícula do array — mesma regra do cadastro manual). Ambas só
    -- são convertidas quando vieram no formato canônico (o cliente envia já
    -- convertido; valor ilegível grava NULL, nunca estoura erro).
    v_nascimento_txt := nullif(btrim(coalesce(v_linha->>'data_nascimento', '')), '');
    IF v_nascimento_txt ~ '^\d{4}-\d{2}-\d{2}$' THEN
      v_nascimento := v_nascimento_txt::date;
    ELSE
      v_nascimento := NULL;
    END IF;
    v_admissao := (
      SELECT (e->>'data_admissao')::date
        FROM jsonb_array_elements(v_admissoes) WITH ORDINALITY AS t(e, ord)
       WHERE e ? 'data_admissao'
         AND jsonb_typeof(e->'data_admissao') = 'string'
         AND (e->>'data_admissao') ~ '^\d{4}-\d{2}-\d{2}$'
       ORDER BY ord
       LIMIT 1
    );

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

      INSERT INTO public.profissionais (nome, email_profissional, unidade_escolar_id, cpf, codigo_sama, status_profissional, periodo_fixacao, matriculas, matriculas_admissoes, data_admissao, data_nascimento)
      VALUES (
        left(v_linha->>'nome', 200),
        nullif(v_email, ''),
        v_unidade_id,
        nullif(coalesce(v_linha->>'cpf', ''), ''),
        left(v_sama, 100),
        v_status,
        v_periodo,
        v_matriculas,
        v_admissoes,
        v_admissao,
        v_nascimento
      ) RETURNING id INTO v_prof_id;
      v_novos := v_novos + 1;

      INSERT INTO public.importacoes_profissionais_itens (importacao_lote_id, profissional_id, criado)
      VALUES (v_lote_id, v_prof_id, true);
    ELSE
      -- Profissional EXISTENTE (atualização por e-mail): corrige os campos
      -- corrigíveis sem recusar o lote. data_nascimento e data_admissao só
      -- preenchem quando o campo está vazio (nunca sobrescrevem).
      v_atualizados := v_atualizados + 1;

      -- Status: grava o da planilha quando legível; vazio/ilegível → mantém o atual.
      v_status := btrim(coalesce(v_linha->>'status', ''));
      IF v_status NOT IN ('Fixado', 'PSS', 'PS') THEN
        v_status := NULL;
      END IF;

      -- SAMA: troca marcador falso ('IMP-'/'SEM-SAMA-') pelo REAL da planilha.
      -- Um SAMA real já gravado NUNCA é sobrescrito; planilha sem SAMA → mantém.
      SELECT p.codigo_sama INTO v_sama_atual
        FROM public.profissionais p
       WHERE p.id = v_prof_id;
      v_sama := btrim(coalesce(v_linha->>'codigo_sama', ''));
      IF v_sama <> '' AND (v_sama_atual LIKE 'IMP-%' OR v_sama_atual LIKE 'SEM-SAMA-%') THEN
        -- Colisão com outro profissional ganha sufixo determinístico.
        SELECT EXISTS (
          SELECT 1 FROM public.profissionais p
           WHERE lower(btrim(p.codigo_sama)) = lower(v_sama)
             AND p.id <> v_prof_id
        ) INTO v_sama_existe;
        IF v_sama_existe THEN
          v_sama := v_sama || '-' || substr(md5(v_prof_id::text), 1, 6);
        END IF;
      ELSE
        v_sama := NULL; -- SAMA real já gravado ou planilha sem SAMA: mantém o atual.
      END IF;

      -- Período de fixação: só os valores do catálogo; preenche só se vazio.
      v_periodo := btrim(coalesce(v_linha->>'periodo_fixacao', ''));
      IF v_periodo NOT IN ('Manhã', 'Tarde', 'Integral', 'Noite') THEN
        v_periodo := NULL;
      END IF;

      UPDATE public.profissionais SET
        status_profissional = coalesce(v_status, status_profissional),
        codigo_sama = coalesce(v_sama, codigo_sama),
        periodo_fixacao = coalesce(periodo_fixacao, v_periodo),
        matriculas = CASE WHEN array_length(matriculas, 1) IS NULL OR matriculas = '{}' THEN v_matriculas ELSE matriculas END,
        matriculas_admissoes = CASE WHEN matriculas_admissoes IS NULL OR matriculas_admissoes = '[]'::JSONB THEN v_admissoes ELSE matriculas_admissoes END,
        data_admissao = coalesce(data_admissao, v_admissao),
        data_nascimento = coalesce(data_nascimento, v_nascimento),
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
          -- Rastreio para a reversão remover do catálogo (só as criadas por
          -- ESTE lote — o catálogo pré-existente nunca é apagado).
          INSERT INTO public.importacoes_profissionais_especializacoes
            (importacao_lote_id, especializacao_id)
          VALUES (v_lote_id, v_esp_id);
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
      'Importação do arquivo %s: %s linha(s) processada(s) — %s profissional(is) novo(s), %s atualizado(s) por e-mail (status/SAMA/período corrigidos quando aplicável); %s formação(ões) gravada(s); %s especialidade(s) atribuída(s); %s especialização(ões) nova(s) no catálogo; %s exceção(ões) em lista.',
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
