-- Migração: Criação do Cadastro de Apoio "Tipos de Documento"
-- Tabela: tipos_documento
-- Identificador automático TDO-0001, TDO-0002... (sequência + trigger, campo não digitado)
-- Nome do Tipo de Documento: obrigatório (NOT NULL + CHECK de conteúdo) e único (case-insensível)
-- Emprego do Tipo de Documento: boolean NOT NULL (true = "Sim", false = "Não") — obrigatório
-- Vínculo: nenhum nesta rodada (catálogo preparado para consumo futuro como dependência dinâmica)
-- Permissões: matriz do Administrador e do Operador + usuários já existentes

-- 1. Sequência para identificador de tipos de documento (TDO-0001, TDO-0002, ...)
CREATE SEQUENCE IF NOT EXISTS seq_tipos_documento_codigo START WITH 1 INCREMENT BY 1;

-- 2. Tabela de tipos de documento
CREATE TABLE IF NOT EXISTS public.tipos_documento (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT UNIQUE,
  nome TEXT NOT NULL,
  emprego BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tipos_documento_nome_obrigatorio CHECK (char_length(btrim(nome)) > 0)
);

-- 3. Função e Trigger para gerar código TDO-XXXX sequencial
CREATE OR REPLACE FUNCTION public.fn_generate_tipo_documento_codigo()
RETURNS trigger AS $$
BEGIN
  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
    NEW.codigo := 'TDO-' || LPAD(nextval('seq_tipos_documento_codigo')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_tipo_documento_codigo ON public.tipos_documento;
CREATE TRIGGER trg_generate_tipo_documento_codigo
  BEFORE INSERT ON public.tipos_documento
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_generate_tipo_documento_codigo();

-- 4. Habilitar RLS e criar políticas (mesmo padrão de generos/etnias/estados_civis)
ALTER TABLE public.tipos_documento ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_tipos_documento" ON public.tipos_documento;
CREATE POLICY "authenticated_select_tipos_documento" ON public.tipos_documento
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_tipos_documento" ON public.tipos_documento;
CREATE POLICY "authenticated_insert_tipos_documento" ON public.tipos_documento
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_tipos_documento" ON public.tipos_documento;
CREATE POLICY "authenticated_update_tipos_documento" ON public.tipos_documento
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_tipos_documento" ON public.tipos_documento;
CREATE POLICY "authenticated_delete_tipos_documento" ON public.tipos_documento
  FOR DELETE TO authenticated USING (true);

-- 5. Índices para performance e unicidade do nome (case-insensível, espaços ignorados
--    — mesmo padrão de etnias/estados_civis)
CREATE INDEX IF NOT EXISTS idx_tipos_documento_codigo ON public.tipos_documento(codigo);
CREATE UNIQUE INDEX IF NOT EXISTS uq_tipos_documento_nome ON public.tipos_documento (lower(btrim(nome)));

-- 6. Inclusão de "tipos_documento" na matriz de permissões
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
VALUES
  ('Administrador', 'tipos_documento', 'Tipos de Documento', true, true, true, 16),
  ('Operador', 'tipos_documento', 'Tipos de Documento', true, true, true, 16)
ON CONFLICT (perfil, menu_key) DO UPDATE SET
  menu_label = EXCLUDED.menu_label,
  suporta_edicao = EXCLUDED.suporta_edicao;

-- Liberar também para todos os usuários já existentes na tabela permissoes_usuario
INSERT INTO public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT
  u.id AS usuario_id,
  'tipos_documento' AS menu_key,
  'Tipos de Documento' AS menu_label,
  true AS pode_ver,
  true AS pode_editar,
  true AS suporta_edicao,
  16 AS ordem
FROM public.usuarios_sistema u
WHERE u.perfil IN ('Administrador', 'Operador')
ON CONFLICT (usuario_id, menu_key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 7. Teste sintético (asserções embutidas + limpeza total de todo rastro)
--    Padrão da migração 20261211000000.
-- ---------------------------------------------------------------------------
DO $teste$
DECLARE
  v_id uuid;
  v_codigo text;
  v_emprego boolean;
  v_max_codigo bigint;
BEGIN
  -- Cenário 1: inserir tipo → código TDO-XXXX gerado pela trigger
  INSERT INTO public.tipos_documento (nome, emprego)
  VALUES ('Tipo de Documento Teste QA', true)
  RETURNING id, codigo INTO v_id, v_codigo;

  IF v_codigo IS NULL OR v_codigo !~ '^TDO-[0-9]{4}$' THEN
    RAISE EXCEPTION 'TESTE 1 FALHOU: codigo gerado invalido: %', coalesce(v_codigo, '(nulo)');
  END IF;

  -- Cenário 2: inserir sem nome → recusado
  BEGIN
    INSERT INTO public.tipos_documento (emprego) VALUES (true);
    RAISE EXCEPTION 'TESTE 2 FALHOU: insert sem nome foi aceito';
  EXCEPTION
    WHEN not_null_violation OR check_violation THEN NULL; -- esperado
  END;

  -- Cenário 3: inserir sem emprego → recusado (NOT NULL)
  BEGIN
    INSERT INTO public.tipos_documento (nome) VALUES ('Sem Emprego Teste QA');
    RAISE EXCEPTION 'TESTE 3 FALHOU: insert sem emprego foi aceito';
  EXCEPTION
    WHEN not_null_violation THEN NULL; -- esperado
  END;

  -- Cenário 4: nome duplicado em caixa diferente → recusado (índice case-insensível)
  BEGIN
    INSERT INTO public.tipos_documento (nome, emprego)
    VALUES ('TIPO DE DOCUMENTO TESTE QA', false);
    RAISE EXCEPTION 'TESTE 4 FALHOU: nome duplicado foi aceito';
  EXCEPTION
    WHEN unique_violation THEN NULL; -- esperado
  END;

  -- Cenário 5: atualizar emprego de "Sim" para "Não" → persistido
  UPDATE public.tipos_documento SET emprego = false, updated_at = NOW() WHERE id = v_id;
  SELECT emprego INTO v_emprego FROM public.tipos_documento WHERE id = v_id;
  IF v_emprego IS NOT FALSE THEN
    RAISE EXCEPTION 'TESTE 5 FALHOU: emprego nao foi atualizado para false';
  END IF;

  -- Limpeza total do rastro de teste
  DELETE FROM public.tipos_documento WHERE id = v_id;
  IF EXISTS (SELECT 1 FROM public.tipos_documento WHERE lower(btrim(nome)) = 'tipo de documento teste qa') THEN
    RAISE EXCEPTION 'LIMPEZA FALHOU: registro de teste ainda presente';
  END IF;

  -- Reancorar a sequência no maior código restante (a tabela fica vazia na
  -- primeira aplicação → o primeiro cadastro real começa em TDO-0001)
  SELECT COALESCE(MAX(NULLIF(regexp_replace(codigo, '\D', '', 'g'), '')::bigint), 0)
    INTO v_max_codigo
    FROM public.tipos_documento;
  PERFORM setval('seq_tipos_documento_codigo', GREATEST(v_max_codigo, 1), v_max_codigo > 0);
END;
$teste$;
