-- ============================================================================
-- Importação de Profissionais — Informações Complementares (6 novos campos).
--
-- A RPC importar_profissionais_lote passa a ler e gravar, no INSERT e no
-- UPDATE de reimportação:
--   GENERO           → profissionais.genero_id        (FK generos, RESTRICT)
--   ETNIA            → profissionais.etnia_id         (FK etnias, RESTRICT)
--   ESTADO_CIVIL     → profissionais.estado_civil_id  (FK estados_civis, RESTRICT)
--   FONE_RESIDENCIAL → profissionais.fone_residencial (texto livre)
--   FONE_CELULAR     → profissionais.fone_celular     (texto livre)
--   FONE_RECADO      → profissionais.fone_recados     (texto livre)
--
-- Regras:
-- - Colunas opcionais: valor vazio/ausente grava NULL e NUNCA bloqueia o lote.
-- - Catálogo: o payload traz o NOME da planilha e, quando resolvido no
--   cliente, o id. A RPC valida o id contra o catálogo (id inexistente nunca
--   chega ao banco), resolve por nome com tolerância de acento/caixa/espaços
--   (fn_import_fold_text) e, quando o usuário marcou criar_catalogo, cria o
--   valor no catálogo. Sem resolução e sem criação → NULL + linha na lista de
--   exceções do lote.
-- - Reimportação (mesmo padrão dos campos existentes): a CHAVE presente no
--   payload sobrescreve (vazio limpa/NULL); chave ausente (planilha sem a
--   coluna) preserva o valor atual do profissional.
-- - Reversão e rastreio por SAMA real ficam inalterados.
-- ============================================================================

-- Auxiliar de comparação tolerante: minúsculas, sem acentos, sem "(a)"/"(o)"
-- final e com espaços colapsados ("Solteiro(a)" e "SOLTEIRO" casam).
CREATE OR REPLACE FUNCTION public.fn_import_fold_text(p_txt TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(
           regexp_replace(
             translate(
               lower(btrim(coalesce(p_txt, ''))),
               'áàâãäéèêëíìîïóòôõöúùûüçñ',
               'aaaaaeeeeiiiiooooouuuucn'
             ),
             '\s*\([ao]\)\s*$',
             ''
           ),
           '\s+', ' ', 'g'
         )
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
  v_esp_novas INTEGER := 0;
  v_catalogo_criados INTEGER := 0;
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
  -- Informações complementares
  v_criar_catalogo BOOLEAN := false;
  v_set_genero BOOLEAN;
  v_set_etnia BOOLEAN;
  v_set_estado_civil BOOLEAN;
  v_set_fone_res BOOLEAN;
  v_set_fone_cel BOOLEAN;
  v_set_fone_rec BOOLEAN;
  v_genero_nome TEXT;
  v_etnia_nome TEXT;
  v_estado_civil_nome TEXT;
  v_genero_id UUID;
  v_etnia_id UUID;
  v_estado_civil_id UUID;
  v_fone_res TEXT;
  v_fone_cel TEXT;
  v_fone_rec TEXT;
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

    -- ------------------------------------------------------------------------
    -- Informações complementares: resolução dos catálogos e telefones.
    -- v_linha ? 'campo' = coluna presente na planilha (sobrescreve/limpa no
    -- UPDATE); chave ausente = planilha sem a coluna (preserva o atual).
    -- ------------------------------------------------------------------------
    v_criar_catalogo := coalesce(v_linha->>'criar_catalogo', 'false') = 'true';

    v_set_genero := (v_linha ? 'genero');
    v_set_etnia := (v_linha ? 'etnia');
    v_set_estado_civil := (v_linha ? 'estado_civil');
    v_set_fone_res := (v_linha ? 'fone_residencial');
    v_set_fone_cel := (v_linha ? 'fone_celular');
    v_set_fone_rec := (v_linha ? 'fone_recado');

    v_fone_res := left(nullif(btrim(coalesce(v_linha->>'fone_residencial', '')), ''), 40);
    v_fone_cel := left(nullif(btrim(coalesce(v_linha->>'fone_celular', '')), ''), 40);
    v_fone_rec := left(nullif(btrim(coalesce(v_linha->>'fone_recado', '')), ''), 40);

    v_genero_nome := nullif(btrim(coalesce(v_linha->>'genero', '')), '');
    v_etnia_nome := nullif(btrim(coalesce(v_linha->>'etnia', '')), '');
    v_estado_civil_nome := nullif(btrim(coalesce(v_linha->>'estado_civil', '')), '');

    -- Gênero: id validado contra o catálogo (id inexistente NUNCA chega ao
    -- banco); sem id, resolve pelo nome; sem correspondência, cria (quando o
    -- usuário pediu) ou grava NULL e registra exceção.
    v_genero_id := NULL;
    IF v_set_genero THEN
      IF coalesce(v_linha->>'genero_id', '') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
        v_genero_id := (v_linha->>'genero_id')::uuid;
        IF NOT EXISTS (SELECT 1 FROM public.generos g WHERE g.id = v_genero_id) THEN
          v_genero_id := NULL;
        END IF;
      END IF;
      IF v_genero_id IS NULL AND v_genero_nome IS NOT NULL THEN
        SELECT g.id INTO v_genero_id
          FROM public.generos g
         WHERE public.fn_import_fold_text(g.nome) = public.fn_import_fold_text(v_genero_nome)
         LIMIT 1;
      END IF;
      IF v_genero_id IS NULL AND v_genero_nome IS NOT NULL AND v_criar_catalogo THEN
        v_genero_id := NULL;
        BEGIN
          INSERT INTO public.generos (nome) VALUES (left(v_genero_nome, 200))
          ON CONFLICT DO NOTHING
          RETURNING id INTO v_genero_id;
        EXCEPTION WHEN others THEN
          v_genero_id := NULL;
        END;
        IF v_genero_id IS NULL THEN
          SELECT g.id INTO v_genero_id
            FROM public.generos g
           WHERE public.fn_import_fold_text(g.nome) = public.fn_import_fold_text(v_genero_nome)
           LIMIT 1;
        ELSE
          v_catalogo_criados := v_catalogo_criados + 1;
        END IF;
      END IF;
      IF v_genero_id IS NULL AND v_genero_nome IS NOT NULL THEN
        v_excecoes := v_excecoes + 1;
        INSERT INTO public.importacoes_profissionais_excecoes
          (importacao_lote_id, nome_profissional, email_profissional, original, motivo)
        VALUES (v_lote_id, v_linha->>'nome', v_email,
                'Gênero: ' || v_genero_nome,
                'Valor de Gênero não encontrado no catálogo — campo gravado vazio. Cadastre o valor no catálogo Gênero ou marque a criação automática e importe novamente.');
      END IF;
    END IF;

    -- Etnia: mesma regra do Gênero.
    v_etnia_id := NULL;
    IF v_set_etnia THEN
      IF coalesce(v_linha->>'etnia_id', '') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
        v_etnia_id := (v_linha->>'etnia_id')::uuid;
        IF NOT EXISTS (SELECT 1 FROM public.etnias e WHERE e.id = v_etnia_id) THEN
          v_etnia_id := NULL;
        END IF;
      END IF;
      IF v_etnia_id IS NULL AND v_etnia_nome IS NOT NULL THEN
        SELECT e.id INTO v_etnia_id
          FROM public.etnias e
         WHERE public.fn_import_fold_text(e.nome) = public.fn_import_fold_text(v_etnia_nome)
         LIMIT 1;
      END IF;
      IF v_etnia_id IS NULL AND v_etnia_nome IS NOT NULL AND v_criar_catalogo THEN
        v_etnia_id := NULL;
        BEGIN
          INSERT INTO public.etnias (nome) VALUES (left(v_etnia_nome, 200))
          ON CONFLICT DO NOTHING
          RETURNING id INTO v_etnia_id;
        EXCEPTION WHEN others THEN
          v_etnia_id := NULL;
        END;
        IF v_etnia_id IS NULL THEN
          SELECT e.id INTO v_etnia_id
            FROM public.etnias e
           WHERE public.fn_import_fold_text(e.nome) = public.fn_import_fold_text(v_etnia_nome)
           LIMIT 1;
        ELSE
          v_catalogo_criados := v_catalogo_criados + 1;
        END IF;
      END IF;
      IF v_etnia_id IS NULL AND v_etnia_nome IS NOT NULL THEN
        v_excecoes := v_excecoes + 1;
        INSERT INTO public.importacoes_profissionais_excecoes
          (importacao_lote_id, nome_profissional, email_profissional, original, motivo)
        VALUES (v_lote_id, v_linha->>'nome', v_email,
                'Etnia: ' || v_etnia_nome,
                'Valor de Etnia não encontrado no catálogo — campo gravado vazio. Cadastre o valor no catálogo Etnia ou marque a criação automática e importe novamente.');
      END IF;
    END IF;

    -- Estado Civil: mesma regra do Gênero.
    v_estado_civil_id := NULL;
    IF v_set_estado_civil THEN
      IF coalesce(v_linha->>'estado_civil_id', '') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
        v_estado_civil_id := (v_linha->>'estado_civil_id')::uuid;
        IF NOT EXISTS (SELECT 1 FROM public.estados_civis ec WHERE ec.id = v_estado_civil_id) THEN
          v_estado_civil_id := NULL;
        END IF;
      END IF;
      IF v_estado_civil_id IS NULL AND v_estado_civil_nome IS NOT NULL THEN
        SELECT ec.id INTO v_estado_civil_id
          FROM public.estados_civis ec
         WHERE public.fn_import_fold_text(ec.nome) = public.fn_import_fold_text(v_estado_civil_nome)
         LIMIT 1;
      END IF;
      IF v_estado_civil_id IS NULL AND v_estado_civil_nome IS NOT NULL AND v_criar_catalogo THEN
        v_estado_civil_id := NULL;
        BEGIN
          INSERT INTO public.estados_civis (nome) VALUES (left(v_estado_civil_nome, 200))
          ON CONFLICT DO NOTHING
          RETURNING id INTO v_estado_civil_id;
        EXCEPTION WHEN others THEN
          v_estado_civil_id := NULL;
        END;
        IF v_estado_civil_id IS NULL THEN
          SELECT ec.id INTO v_estado_civil_id
            FROM public.estados_civis ec
           WHERE public.fn_import_fold_text(ec.nome) = public.fn_import_fold_text(v_estado_civil_nome)
           LIMIT 1;
        ELSE
          v_catalogo_criados := v_catalogo_criados + 1;
        END IF;
      END IF;
      IF v_estado_civil_id IS NULL AND v_estado_civil_nome IS NOT NULL THEN
        v_excecoes := v_excecoes + 1;
        INSERT INTO public.importacoes_profissionais_excecoes
          (importacao_lote_id, nome_profissional, email_profissional, original, motivo)
        VALUES (v_lote_id, v_linha->>'nome', v_email,
                'Estado Civil: ' || v_estado_civil_nome,
                'Valor de Estado Civil não encontrado no catálogo — campo gravado vazio. Cadastre o valor no catálogo Estado Civil ou marque a criação automática e importe novamente.');
      END IF;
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

      INSERT INTO public.profissionais (nome, email_profissional, unidade_escolar_id, cpf, codigo_sama, status_profissional, periodo_fixacao, matriculas, matriculas_admissoes, data_admissao, data_nascimento, genero_id, etnia_id, estado_civil_id, fone_residencial, fone_celular, fone_recados)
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
        v_nascimento,
        v_genero_id,
        v_etnia_id,
        v_estado_civil_id,
        v_fone_res,
        v_fone_cel,
        v_fone_rec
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
        -- Informações complementares: coluna presente na planilha sobrescreve
        -- (vazio limpa/NULL); coluna ausente preserva o valor atual.
        genero_id = CASE WHEN v_set_genero THEN v_genero_id ELSE genero_id END,
        etnia_id = CASE WHEN v_set_etnia THEN v_etnia_id ELSE etnia_id END,
        estado_civil_id = CASE WHEN v_set_estado_civil THEN v_estado_civil_id ELSE estado_civil_id END,
        fone_residencial = CASE WHEN v_set_fone_res THEN v_fone_res ELSE fone_residencial END,
        fone_celular = CASE WHEN v_set_fone_cel THEN v_fone_cel ELSE fone_celular END,
        fone_recados = CASE WHEN v_set_fone_rec THEN v_fone_rec ELSE fone_recados END,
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
      'Importação do arquivo %s: %s linha(s) processada(s) — %s profissional(is) novo(s), %s atualizado(s) por e-mail (status/SAMA/período corrigidos quando aplicável); %s formação(ões) gravada(s); %s especialidade(s) atribuída(s); %s especialização(ões) nova(s) no catálogo; %s valor(es) de Gênero/Etnia/Estado Civil criado(s) no catálogo; %s exceção(ões) em lista.',
      p_arquivo_nome, v_total, v_novos, v_atualizados,
      v_form_criadas + v_form_atualizadas, v_especialidades, v_esp_novas, v_catalogo_criados, v_excecoes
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
      'valores_catalogo_criados', v_catalogo_criados,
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
    'valores_catalogo_criados', v_catalogo_criados,
    'excecoes', v_excecoes
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.importar_profissionais_lote(TEXT, JSONB, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.importar_profissionais_lote(TEXT, JSONB, TEXT, TEXT)
  TO authenticated, service_role;
