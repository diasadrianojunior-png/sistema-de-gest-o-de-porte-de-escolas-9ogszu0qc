-- Migração: Criação do Cadastro de Etnia (grupo Cadastros de Apoio)
-- Tabela: etnias
-- Identificador automático ETN-0001, ETN-0002... (sequência + trigger, campo não digitado)
-- Nome da Etnia: obrigatório (NOT NULL + CHECK de conteúdo) e único
-- Valores iniciais: Branca (ETN-0001), Preta, Parda, Amarela e Indígena (ETN-0005)
-- Vínculo: profissionais.etnia_id (nulo = sem vínculo) — exclusão bloqueada quando em uso
-- Permissões: matriz do Administrador e do Operador + usuários já existentes

-- 1. Sequência para identificador de etnias (ETN-0001, ETN-0002, ...)
CREATE SEQUENCE IF NOT EXISTS seq_etnias_codigo START WITH 1 INCREMENT BY 1;

-- 2. Tabela de etnias
CREATE TABLE IF NOT EXISTS public.etnias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT UNIQUE,
  nome TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_etnias_nome_obrigatorio CHECK (char_length(btrim(nome)) > 0)
);

-- 3. Função e Trigger para gerar código ETN-XXXX sequencial
CREATE OR REPLACE FUNCTION public.fn_generate_etnia_codigo()
RETURNS trigger AS $$
BEGIN
  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
    NEW.codigo := 'ETN-' || LPAD(nextval('seq_etnias_codigo')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_etnia_codigo ON public.etnias;
CREATE TRIGGER trg_generate_etnia_codigo
  BEFORE INSERT ON public.etnias
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_generate_etnia_codigo();

-- 4. Habilitar RLS e criar políticas (mesmo padrão dos demais cadastros de apoio)
ALTER TABLE public.etnias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_etnias" ON public.etnias;
CREATE POLICY "authenticated_select_etnias" ON public.etnias
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_etnias" ON public.etnias;
CREATE POLICY "authenticated_insert_etnias" ON public.etnias
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_etnias" ON public.etnias;
CREATE POLICY "authenticated_update_etnias" ON public.etnias
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_etnias" ON public.etnias
;
CREATE POLICY "authenticated_delete_etnias" ON public.etnias
  FOR DELETE TO authenticated USING (true);

-- 5. Índices para performance e unicidade do nome (sem espaços/maiúsculas diferentes)
CREATE INDEX IF NOT EXISTS idx_etnias_codigo ON public.etnias(codigo);
CREATE UNIQUE INDEX IF NOT EXISTS uq_etnias_nome ON public.etnias (lower(btrim(nome)));

-- 6. Valores iniciais (o trigger gera ETN-0001 a ETN-0005)
INSERT INTO public.etnias (nome) VALUES ('Branca'), ('Preta'), ('Parda'), ('Amarela'), ('Indígena');

-- 7. Vínculo com o Cadastro de Profissionais (nullable: profissional sem etnia continua válido)
ALTER TABLE public.profissionais ADD COLUMN IF NOT EXISTS etnia_id UUID REFERENCES public.etnias(id);
CREATE INDEX IF NOT EXISTS idx_profissionais_etnia ON public.profissionais(etnia_id);

-- 8. Inclusão de "etnia" na matriz de permissões
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
VALUES
  ('Administrador', 'etnia', 'Etnia', true, true, true, 16),
  ('Operador', 'etnia', 'Etnia', true, true, true, 16)
ON CONFLICT (perfil, menu_key) DO UPDATE SET
  menu_label = EXCLUDED.menu_label,
  suporta_edicao = EXCLUDED.suporta_edicao;

-- Liberar também para todos os usuários já existentes na tabela permissoes_usuario
INSERT INTO public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT
  u.id AS usuario_id,
  'etnia' AS menu_key,
  'Etnia' AS menu_label,
  true AS pode_ver,
  true AS pode_editar,
  true AS suporta_edicao,
  16 AS ordem
FROM public.usuarios_sistema u
WHERE u.perfil IN ('Administrador', 'Operador')
ON CONFLICT (usuario_id, menu_key) DO NOTHING;
