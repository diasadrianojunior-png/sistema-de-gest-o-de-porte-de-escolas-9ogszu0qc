-- Migração: Criação do Cadastro de Gênero (grupo Cadastros de Apoio)
-- Tabela: generos
-- Identificador automático GEN-0001, GEN-0002... (sequência + trigger, campo não digitado)
-- Nome do Gênero: obrigatório (NOT NULL + CHECK de conteúdo) e único
-- Valores iniciais: Masculino (GEN-0001) e Feminino (GEN-0002)
-- Vínculo: profissionais.genero_id (nulo = sem vínculo) — exclusão bloqueada quando em uso
-- Permissões: matriz do Administrador e do Operador + usuários já existentes

-- 1. Sequência para identificador de gêneros (GEN-0001, GEN-0002, ...)
CREATE SEQUENCE IF NOT EXISTS seq_generos_codigo START WITH 1 INCREMENT BY 1;

-- 2. Tabela de gêneros
CREATE TABLE IF NOT EXISTS public.generos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo TEXT UNIQUE,
  nome TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_generos_nome_obrigatorio CHECK (char_length(btrim(nome)) > 0)
);

-- 3. Função e Trigger para gerar código GEN-XXXX sequencial
CREATE OR REPLACE FUNCTION public.fn_generate_genero_codigo()
RETURNS trigger AS $$
BEGIN
  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN
    NEW.codigo := 'GEN-' || LPAD(nextval('seq_generos_codigo')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_genero_codigo ON public.generos;
CREATE TRIGGER trg_generate_genero_codigo
  BEFORE INSERT ON public.generos
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_generate_genero_codigo();

-- 4. Habilitar RLS e criar políticas (mesmo padrão dos demais cadastros de apoio)
ALTER TABLE public.generos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_generos" ON public.generos;
CREATE POLICY "authenticated_select_generos" ON public.generos
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "authenticated_insert_generos" ON public.generos;
CREATE POLICY "authenticated_insert_generos" ON public.generos
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_generos" ON public.generos;
CREATE POLICY "authenticated_update_generos" ON public.generos
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_generos" ON public.generos;
CREATE POLICY "authenticated_delete_generos" ON public.generos
  FOR DELETE TO authenticated USING (true);

-- 5. Índices para performance e unicidade do nome (sem espaços/maiúsculas diferentes)
CREATE INDEX IF NOT EXISTS idx_generos_codigo ON public.generos(codigo);
CREATE UNIQUE INDEX IF NOT EXISTS uq_generos_nome ON public.generos (lower(btrim(nome)));

-- 6. Valores iniciais (o trigger gera GEN-0001 e GEN-0002)
INSERT INTO public.generos (nome) VALUES ('Masculino'), ('Feminino');

-- 7. Vínculo com o Cadastro de Profissionais (nullable: profissional sem gênero continua válido)
ALTER TABLE public.profissionais ADD COLUMN IF NOT EXISTS genero_id UUID REFERENCES public.generos(id);
CREATE INDEX IF NOT EXISTS idx_profissionais_genero ON public.profissionais(genero_id);

-- 8. Inclusão de "genero" na matriz de permissões
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
VALUES
  ('Administrador', 'genero', 'Gênero', true, true, true, 16),
  ('Operador', 'genero', 'Gênero', true, true, true, 16)
ON CONFLICT (perfil, menu_key) DO UPDATE SET
  menu_label = EXCLUDED.menu_label,
  suporta_edicao = EXCLUDED.suporta_edicao;

-- Liberar também para todos os usuários já existentes na tabela permissoes_usuario
INSERT INTO public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT
  u.id AS usuario_id,
  'genero' AS menu_key,
  'Gênero' AS menu_label,
  true AS pode_ver,
  true AS pode_editar,
  true AS suporta_edicao,
  16 AS ordem
FROM public.usuarios_sistema u
WHERE u.perfil IN ('Administrador', 'Operador')
ON CONFLICT (usuario_id, menu_key) DO NOTHING;
