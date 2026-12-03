-- ============================================================================
-- Importação de Vagas 2026 (XLSX)
-- 1. Tabelas de controle do lote (reversível) e de exceções navegáveis.
-- 2. Colunas novas em public.vaga: codigo_origem (CODIGO do arquivo) e
--    importacao_lote_id; configuracao_rh_id/configuracao_rh_linha_id passam a
--    aceitar NULL (vagas importadas não vêm de uma Configuração de RH).
-- 3. RPC SECURITY DEFINER public.importar_vagas_lote — gravação server-side
--    idempotente (reler o mesmo arquivo NÃO duplica: atualiza por
--    codigo_origem + ano_letivo, ou por chave natural) + auditoria.
-- 4. RPC SECURITY DEFINER public.reverter_importacao_vagas — desfaz o lote.
-- 5. Matriz de permissões: menu_key 'importacao_vagas' liberado para
--    Administrador e Operador (também para usuários já existentes).
-- NENHUM dado do arquivo vai para cá: o conteúdo vem do XLSX em runtime.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Função de normalização (case/acentuação-insensível) para vínculos
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_normaliza_vagas(t TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(btrim(translate(coalesce(t, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')));
$$;

-- ----------------------------------------------------------------------------
-- 2. Lote de importação de vagas (permite reverter)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.importacoes_vagas_lote (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT,
  arquivo_nome TEXT NOT NULL,
  total_linhas INTEGER NOT NULL DEFAULT 0,
  vagas_novas INTEGER NOT NULL DEFAULT 0,
  vagas_atualizadas INTEGER NOT NULL DEFAULT 0,
  sem_funcao INTEGER NOT NULL DEFAULT 0,
  sem_profissional INTEGER NOT NULL DEFAULT 0,
  excecoes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'CONCLUIDO' CHECK (status IN ('CONCLUIDO', 'REVERTIDO')),
  usuario_nome TEXT,
  usuario_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_importacao_vaga_lote_codigo UNIQUE (codigo)
);

CREATE SEQUENCE IF NOT EXISTS seq_importacao_vaga_lote START WITH 1 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.fn_generate_importacao_vaga_lote_codigo()
RETURNS trigger AS $$
BEGIN
  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
    NEW.codigo := 'IMPV-' || LPAD(nextval('seq_importacao_vaga_lote')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_importacao_vaga_lote ON public.importacoes_vagas_lote;
CREATE TRIGGER trg_generate_importacao_vaga_lote
  BEFORE INSERT ON public.importacoes_vagas_lote
  FOR EACH ROW EXECUTE FUNCTION public.fn_generate_importacao_vaga_lote_codigo();

ALTER TABLE public.importacoes_vagas_lote ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select_importacoes_vagas_lote" ON public.importacoes_vagas_lote;
CREATE POLICY "authenticated_select_importacoes_vagas_lote" ON public.importacoes_vagas_lote
  FOR SELECT TO authenticated USING (true);

-- ----------------------------------------------------------------------------
-- 3. Exceções da importação de vagas (lista navegável)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.importacoes_vagas_excecoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  importacao_lote_id UUID NOT NULL REFERENCES public.importacoes_vagas_lote(id) ON DELETE CASCADE,
  linha INTEGER,
  unidade_nome TEXT,
  codigo_origem TEXT,
  campo TEXT NOT NULL DEFAULT '' CHECK (campo IN ('CARGO', 'FUNCAO', 'TURMA', 'UNIDADE', 'ANO', 'PROFISSIONAL', '')),
  original TEXT NOT NULL DEFAULT '',
  motivo TEXT NOT NULL DEFAULT '',
  resolvido BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_importacoes_vagas_excecoes_lote
  ON public.importacoes_vagas_excecoes(importacao_lote_id);

ALTER TABLE public.importacoes_vagas_excecoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select_importacoes_vagas_excecoes" ON public.importacoes_vagas_excecoes;
CREATE POLICY "authenticated_select_importacoes_vagas_excecoes" ON public.importacoes_vagas_excecoes
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "authenticated_write_importacoes_vagas_excecoes" ON public.importacoes_vagas_excecoes;
CREATE POLICY "authenticated_write_importacoes_vagas_excecoes" ON public.importacoes_vagas_excecoes
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 4. Colunas novas em public.vaga
-- ----------------------------------------------------------------------------
ALTER TABLE public.vaga ADD COLUMN IF NOT EXISTS codigo_origem TEXT;
ALTER TABLE public.vaga ADD COLUMN IF NOT EXISTS importacao_lote_id UUID
  REFERENCES public.importacoes_vagas_lote(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_vaga_importacao_lote ON public.vaga(importacao_lote_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_vaga_codigo_origem
  ON public.vaga(codigo_origem, ano_letivo)
  WHERE codigo_origem IS NOT NULL;

ALTER TABLE public.vaga ALTER COLUMN configuracao_rh_id DROP NOT NULL;
ALTER TABLE public.vaga ALTER COLUMN configuracao_rh_linha_id DROP NOT NULL;

-- ----------------------------------------------------------------------------
-- 5. RPC de gravação (SECURITY DEFINER)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.importar_vagas_lote(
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
  v_linha JSONB;
  v_exc JSONB;
  v_total INTEGER := 0;
  v_novas INTEGER := 0;
  v_atualizadas INTEGER := 0;
  v_sem_funcao INTEGER := 0;
  v_sem_prof INTEGER := 0;
  v_excecoes INTEGER := 0;
  v_cod TEXT;
  v_ano INTEGER;
  v_unid_nome TEXT;
  v_unid UUID;
  v_cargo_id UUID;
  v_funcao_id UUID;
  v_funcao_texto TEXT;
  v_periodo TEXT;
  v_modalidade TEXT;
  v_status TEXT;
  v_tit UUID;
  v_ocu UUID;
  v_ocu_nome TEXT;
  v_turma_nome TEXT;
  v_turma_id UUID;
  v_observacao TEXT;
  v_vaga_id UUID;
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
    v_total := v_total + 1;

    -- Exceções classificadas no cliente (cargo/função/unidade/ano)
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
    v_periodo := nullif(btrim(coalesce(v_linha->>'periodo', '')), '');
    v_modalidade := coalesce(nullif(btrim(coalesce(v_linha->>'modalidade', '')), ''), 'FIXO');
    v_status := coalesce(nullif(btrim(coalesce(v_linha->>'status', '')), ''), 'ABERTA');
    v_tit := nullif(btrim(coalesce(v_linha->>'titular_id', '')), '')::uuid;
    v_ocu := nullif(btrim(coalesce(v_linha->>'ocupante_id', '')), '')::uuid;
    v_ocu_nome := left(coalesce(v_linha->>'ocupante_nome', ''), 200);
    v_turma_nome := btrim(coalesce(v_linha->>'turma_nome', ''));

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
        status = v_status,
        tipo_vinculo = CASE WHEN v_funcao_id IS NOT NULL THEN 'FUNCAO' ELSE 'CARGO' END,
        profissional_titular_id = v_tit,
        profissional_ocupante_id = v_ocu,
        nome_ocupante = CASE WHEN v_ocu IS NULL THEN nullif(v_ocu_nome, '') ELSE NULL END,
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
         turma_id, observacao, codigo_origem, importacao_lote_id)
      VALUES
        (v_unid, v_ano, NULL, NULL,
         v_funcao_texto, v_funcao_id, v_periodo, v_modalidade, v_cargo_id, v_status,
         CASE WHEN v_funcao_id IS NOT NULL THEN 'FUNCAO' ELSE 'CARGO' END,
         v_tit, v_ocu, CASE WHEN v_ocu IS NULL THEN nullif(v_ocu_nome, '') ELSE NULL END,
         v_turma_id, nullif(v_observacao, ''), nullif(v_cod, ''), v_lote_id)
      RETURNING id INTO v_vaga_id;
      v_novas := v_novas + 1;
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
      'Importação do arquivo %s: %s linha(s) processada(s) — %s vaga(s) nova(s), %s atualizada(s) (idempotente por código de origem); %s sem função; %s sem profissional vinculado; %s exceção(ões) em lista.',
      p_arquivo_nome, v_total, v_novas, v_atualizadas, v_sem_funcao, v_sem_prof, v_excecoes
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
    'excecoes', v_excecoes
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.importar_vagas_lote(TEXT, JSONB, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.importar_vagas_lote(TEXT, JSONB, TEXT, TEXT)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. RPC de reversão do lote
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reverter_importacao_vagas(
  p_lote_id UUID,
  p_usuario_nome TEXT,
  p_usuario_email TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_removidas INTEGER := 0;
  v_criado_em TIMESTAMPTZ;
BEGIN
  SELECT created_at INTO v_criado_em
    FROM public.importacoes_vagas_lote WHERE id = p_lote_id;
  IF v_criado_em IS NULL THEN
    RAISE EXCEPTION 'Lote % não encontrado.', p_lote_id;
  END IF;

  -- Remove SOMENTE as vagas criadas por este lote (janela de criação protege
  -- vagas pré-existentes que apenas foram atualizadas pela reimportação)
  WITH removidas AS (
    DELETE FROM public.vaga
     WHERE importacao_lote_id = p_lote_id
       AND created_at >= v_criado_em
    RETURNING id
  )
  SELECT count(*) INTO v_removidas FROM removidas;

  UPDATE public.importacoes_vagas_lote
     SET status = 'REVERTIDO', updated_at = now()
   WHERE id = p_lote_id;

  DELETE FROM public.importacoes_vagas_excecoes WHERE importacao_lote_id = p_lote_id;

  INSERT INTO public.auditoria (entidade, acao, descricao, usuario_nome, usuario_email, detalhes)
  VALUES (
    'Vaga',
    'Reversão de Importação de Vagas',
    format('Reversão do lote %s: %s vaga(s) removida(s).', p_lote_id, v_removidas),
    p_usuario_nome,
    p_usuario_email,
    jsonb_build_object(
      'modulo', 'importacao_vagas',
      'lote_id', p_lote_id,
      'vagas_removidas', v_removidas
    )
  );

  RETURN jsonb_build_object('vagas_removidas', v_removidas);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reverter_importacao_vagas(UUID, TEXT, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.reverter_importacao_vagas(UUID, TEXT, TEXT)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. Matriz de permissões (Administrador + Operador, libera existentes)
-- ----------------------------------------------------------------------------
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
VALUES
  ('Administrador', 'importacao_vagas', 'Importação de Vagas', true, true, true, 14),
  ('Operador', 'importacao_vagas', 'Importação de Vagas', true, true, true, 14)
ON CONFLICT (perfil, menu_key) DO UPDATE
  SET menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

INSERT INTO public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT u.id, 'importacao_vagas', 'Importação de Vagas', true, true, true, 14
FROM public.usuarios_sistema u
ON CONFLICT (usuario_id, menu_key) DO NOTHING;
