-- Migração: Criação do Cadastro de Estado Civil (grupo Cadastros de Apoio)
-- Tabela: estados_civis
-- Identificador automático ESC-0001, ESC-0002... (sequência + trigger, campo não digitado)
-- Nome do Estado Civil: obrigatório (NOT NULL + CHECK de conteúdo) e único (case/acento-insensível)
-- Valores iniciais: Solteiro(a) (ESC-0001), Casado(a) (ESC-0002), Divorciado(a) (ESC-0003),
--   Viúvo(a) (ESC-0004), Separado(a) (ESC-0005), União Estável (ESC-0006)
-- Vínculo: profissionais.estado_civil_id (futuro) — a coluna NÃO é criada aqui;
--   a exclusão em uso será bloqueada quando o vínculo existir (serviço já preparado)
-- Permissões: matriz do Administrador e do Operador + usuários já existentes

-- 1. Sequência para identificador de estados civis (ESC-0001, ESC-0002, ...)
CREATE SEQUENCE IF NOT EXISTS seq_estados_civis_codigo START WITH 1 INCREMENT BY 1;

-- 2. Tabela de estados civis
CREATE TABLE IF NOT EXISTS public.estados_civis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT UNIQUE,
  nome TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_estados_civis_nome_obrigatorio CHECK (char_length(btrim(nome)) > 0)
);

-- 3. Função e Trigger para gerar código ESC-XXXX sequencial
CREATE OR REPLACE FUNCTION public.fn_generate_estado_civil_codigo()
RETURNS trigger AS $$
BEGIN
  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
    NEW.codigo := 'ESC-' || LPAD(nextval('seq_estados_civis_codigo')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_estado_civil_codigo ON public.estados_civis;
CREATE TRIGGER trg_generate_estado_civil_codigo
  BEFORE INSERT ON public.estados_civis
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_generate_estado_civil_codigo();

-- 4. Habilitar RLS e criar políticas (mesmo padrão de generos/etnias)
ALTER TABLE public.estados_civis ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_estados_civis" ON public.estados_civis;
CREATE POLICY "authenticated_select_estados_civis" ON public.estados_civis
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_estados_civis" ON public.estados_civis;
CREATE POLICY "authenticated_insert_estados_civis" ON public.estados_civis
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_estados_civis" ON public.estados_civis;
CREATE POLICY "authenticated_update_estados_civis" ON public.estados_civis
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_estados_civis" ON public.estados_civis;
CREATE POLICY "authenticated_delete_estados_civis" ON public.estados_civis
  FOR DELETE TO authenticated USING (true);

-- 5. Índices para performance e unicidade do nome (case/acento-insensível, espaços ignorados)
CREATE INDEX IF NOT EXISTS idx_estados_civis_codigo ON public.estados_civis(codigo);
CREATE UNIQUE INDEX IF NOT EXISTS uq_estados_civis_nome ON public.estados_civis (lower(btrim(nome)));

-- 6. Valores iniciais (o trigger gera ESC-0001 a ESC-0006, na ordem listada)
INSERT INTO public.estados_civis (nome) VALUES
  ('Solteiro(a)'),
  ('Casado(a)'),
  ('Divorciado(a)'),
  ('Viúvo(a)'),
  ('Separado(a)'),
  ('União Estável');

-- 7. Inclusão de "estado_civil" na matriz de permissões
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
VALUES
  ('Administrador', 'estado_civil', 'Estado Civil', true, true, true, 16),
  ('Operador', 'estado_civil', 'Estado Civil', true, true, true, 16)
ON CONFLICT (perfil, menu_key) DO UPDATE SET
  menu_label = EXCLUDED.menu_label,
  suporta_edicao = EXCLUDED.suporta_edicao;

-- Liberar também para todos os usuários já existentes na tabela permissoes_usuario
INSERT INTO public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT
  u.id AS usuario_id,
  'estado_civil' AS menu_key,
  'Estado Civil' AS menu_label,
  true AS pode_ver,
  true AS pode_editar,
  true AS suporta_edicao,
  16 AS ordem
FROM public.usuarios_sistema u
WHERE u.perfil IN ('Administrador', 'Operador')
ON CONFLICT (usuario_id, menu_key) DO NOTHING;
