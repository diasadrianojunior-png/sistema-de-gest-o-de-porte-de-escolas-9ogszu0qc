-- ============================================================================
-- Importação de Profissionais (XLSX CAME)
-- 1. Nova tabela public.profissional_formacoes (até 3 títulos de pós como
--    FORMAÇÃO do profissional), com UNIQUE (profissional_id, ordem) para
--    permitir ATUALIZAR em vez de duplicar.
-- 2. Nova tabela public.importacoes_profissionais_excecoes (lista de exceção
--    navegável/corrigível, vinculada ao lote gravado).
-- 3. Nova tabela public.importacoes_profissionais_lote — cada execução grava
--    um lote, que permite REVERTER a importação inteira.
-- 4. RPC SECURITY DEFINER public.importar_profissionais_lote — gravação
--    server-side atômica (formações + especialidades de atuação + exceções +
--    auditoria).
-- 5. RPC SECURITY DEFINER public.reverter_importacao_profissionais — desfaz
--    um lote.
-- 6. Matriz de permissões: menu_key 'importacao_profissionais' para
--    Administrador e Operador (Pode Ver/Pode Editar), liberado também para
--    usuários já existentes (regra permanente).
-- O catálogo public.especializacoes NÃO é alterado (mantém os 4 registros).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Lote de importação (permite reverter)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.importacoes_profissionais_lote (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT,
  arquivo_nome TEXT NOT NULL,
  total_linhas INTEGER NOT NULL DEFAULT 0,
  profissionais_novos INTEGER NOT NULL DEFAULT 0,
  profissionais_atualizados INTEGER NOT NULL DEFAULT 0,
  formacoes_criadas INTEGER NOT NULL DEFAULT 0,
  formacoes_atualizadas INTEGER NOT NULL DEFAULT 0,
  especialidades_atribuidas INTEGER NOT NULL DEFAULT 0,
  excecoes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'CONCLUIDO' CHECK (status IN ('CONCLUIDO', 'REVERTIDO')),
  usuario_nome TEXT,
  usuario_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_importacao_prof_lote_codigo UNIQUE (codigo)
);

CREATE SEQUENCE IF NOT EXISTS seq_importacao_prof_lote START WITH 1 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.fn_generate_importacao_prof_lote_codigo()
RETURNS trigger AS $$
BEGIN
  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
    NEW.codigo := 'IMP-' || LPAD(nextval('seq_importacao_prof_lote')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_importacao_prof_lote ON public.importacoes_profissionais_lote;
CREATE TRIGGER trg_generate_importacao_prof_lote
  BEFORE INSERT ON public.importacoes_profissionais_lote
  FOR EACH ROW EXECUTE FUNCTION public.fn_generate_importacao_prof_lote_codigo();

ALTER TABLE public.importacoes_profissionais_lote ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select_importacoes_prof_lote" ON public.importacoes_profissionais_lote;
CREATE POLICY "authenticated_select_importacoes_prof_lote" ON public.importacoes_profissionais_lote
  FOR SELECT TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 2. Formações do profissional (até 3 títulos de pós)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profissional_formacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profissional_id UUID NOT NULL REFERENCES public.profissionais(id) ON DELETE CASCADE,
  ordem SMALLINT NOT NULL CHECK (ordem IN (1, 2, 3)),
  titulo TEXT NOT NULL,
  horas INTEGER,
  observacao TEXT,
  original TEXT,
  importacao_lote_id UUID REFERENCES public.importacoes_profissionais_lote(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_profissional_formacao UNIQUE (profissional_id, ordem)
);

CREATE INDEX IF NOT EXISTS idx_prof_formacoes_profissional
  ON public.profissional_formacoes(profissional_id);

ALTER TABLE public.profissional_formacoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select_profissional_formacoes" ON public.profissional_formacoes;
CREATE POLICY "authenticated_select_profissional_formacoes" ON public.profissional_formacoes
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "authenticated_write_profissional_formacoes" ON public.profissional_formacoes;
CREATE POLICY "authenticated_write_profissional_formacoes" ON public.profissional_formacoes
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 3. Exceções da importação (lista navegável, corrigível título a título)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.importacoes_profissionais_excecoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  importacao_lote_id UUID NOT NULL REFERENCES public.importacoes_profissionais_lote(id) ON DELETE CASCADE,
  nome_profissional TEXT,
  email_profissional TEXT,
  original TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  resolvido BOOLEAN NOT NULL DEFAULT false,
  titulo_corrigido TEXT,
  especialidade_nome_corrigida TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_importacoes_prof_excecoes_lote
  ON public.importacoes_profissionais_excecoes(importacao_lote_id);

ALTER TABLE public.importacoes_profissionais_excecoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select_importacoes_prof_excecoes" ON public.importacoes_profissionais_excecoes;
CREATE POLICY "authenticated_select_importacoes_prof_excecoes" ON public.importacoes_profissionais_excecoes
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "authenticated_write_importacoes_prof_excecoes" ON public.importacoes_profissionais_excecoes;
CREATE POLICY "authenticated_write_importacoes_prof_excecoes" ON public.importacoes_profissionais_excecoes
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 4. RPC de gravação (SECURITY DEFINER; chamada apenas pela edge function)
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
  v_i INTEGER;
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

-- ----------------------------------------------------------------------------
-- 5. RPC de reversão do lote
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
  v_prof UUID;
  v_lote_criado_em TIMESTAMPTZ;
BEGIN
  SELECT created_at INTO v_lote_criado_em
    FROM public.importacoes_profissionais_lote WHERE id = p_lote_id;
  IF v_lote_criado_em IS NULL THEN
    RAISE EXCEPTION 'Lote % não encontrado.', p_lote_id;
  END IF;

  -- 1. Formações gravadas por este lote
  WITH removidas AS (
    DELETE FROM public.profissional_formacoes
     WHERE importacao_lote_id = p_lote_id
    RETURNING profissional_id
  )
  SELECT count(*) INTO v_formacoes_removidas FROM removidas;

  -- 2. Especialidades de atuação criadas na janela do lote
  WITH removidas AS (
    DELETE FROM public.profissional_especializacoes pe
     WHERE pe.created_at >= v_lote_criado_em
    RETURNING pe.profissional_id
  )
  SELECT count(*) INTO v_especialidades_removidas FROM removidas;

  -- 3. Profissionais CRIADOS por este lote (marcador codigo_sama 'IMP-...' e
  --    criados na janela do lote, sem nenhum outro vínculo no sistema)
  FOR v_prof IN
    SELECT p.id FROM public.profissionais p
     WHERE p.codigo_sama LIKE 'IMP-%'
       AND p.created_at >= v_lote_criado_em
       AND NOT EXISTS (SELECT 1 FROM public.profissional_formacoes pf WHERE pf.profissional_id = p.id)
       AND NOT EXISTS (SELECT 1 FROM public.profissional_especializacoes pe WHERE pe.profissional_id = p.id)
       AND NOT EXISTS (SELECT 1 FROM public.profissional_vagas pv WHERE pv.profissional_id = p.id)
  LOOP
    DELETE FROM public.profissionais WHERE id = v_prof;
    v_profissionais_removidos := v_profissionais_removidos + 1;
  END LOOP;

  UPDATE public.importacoes_profissionais_lote
     SET status = 'REVERTIDO', updated_at = now()
   WHERE id = p_lote_id;

  DELETE FROM public.importacoes_profissionais_excecoes WHERE importacao_lote_id = p_lote_id;

  INSERT INTO public.auditoria (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES (
    'Profissional',
    'Reversão de Importação de Profissionais',
    format(
      'Reversão do lote %s: %s formação(ões) removida(s), %s especialidade(s) removida(s), %s profissional(is) novo(s) removido(s).',
      p_lote_id, v_formacoes_removidas, v_especialidades_removidas, v_profissionais_removidos
    ),
    p_usuario_nome,
    p_usuario_email,
    jsonb_build_object(
      'modulo', 'importacao_profissionais',
      'lote_id', p_lote_id,
      'formacoes_removidas', v_formacoes_removidas,
      'especialidades_removidas', v_especialidades_removidas,
      'profissionais_removidos', v_profissionais_removidos
    )
  );

  RETURN jsonb_build_object(
    'formacoes_removidas', v_formacoes_removidas,
    'especialidades_removidas', v_especialidades_removidas,
    'profissionais_removidos', v_profissionais_removidos
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reverter_importacao_profissionais(UUID, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.reverter_importacao_profissionais(UUID, TEXT, TEXT)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. Matriz de permissões (Administrador + Operador, libera existentes)
-- ----------------------------------------------------------------------------
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
VALUES
  ('Administrador', 'importacao_profissionais', 'Importação de Profissionais', true, true, true, 14),
  ('Operador', 'importacao_profissionais', 'Importação de Profissionais', true, true, true, 14)
ON CONFLICT (perfil, menu_key) DO UPDATE
  SET menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

INSERT INTO public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT u.id, 'importacao_profissionais', 'Importação de Profissionais', true, true, true, 14
FROM public.usuarios_sistema u
ON CONFLICT (usuario_id, menu_key) DO NOTHING;
