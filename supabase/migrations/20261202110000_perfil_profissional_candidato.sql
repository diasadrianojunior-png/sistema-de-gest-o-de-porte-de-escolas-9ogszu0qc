-- Perfil de acesso "Profissional Candidato": acesso SOMENTE ao módulo
-- Inscrição para Processo de Movimentação (menuKey inscricao_movimentacao,
-- grupo Processamento). Pode Ver falso em todos os demais menus.
-- Idempotente: safe para reexecutar.

-- 1. Permitir o novo perfil na tabela de usuários do sistema
ALTER TABLE public.usuarios_sistema
  DROP CONSTRAINT usuarios_sistema_perfil_check;
ALTER TABLE public.usuarios_sistema
  ADD CONSTRAINT usuarios_sistema_perfil_check
  CHECK (perfil = ANY (ARRAY['Administrador'::text, 'Operador'::text, 'Profissional Candidato'::text]));

-- 2. Matriz de permissões do perfil: para CADA menu_key existente no perfil
--    'Operador', criar a linha do novo perfil com Pode Ver/Editar FALSO,
--    EXCETO inscricao_movimentacao, onde Pode Ver fica verdadeiro (e
--    pode_editar/suporta_edicao/ordem copiados do Operador).
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT
  'Profissional Candidato'::text AS perfil,
  o.menu_key,
  o.menu_label,
  (o.menu_key = 'inscricao_movimentacao') AS pode_ver,
  o.pode_editar,
  o.suporta_edicao,
  o.ordem
FROM public.permissoes_perfil o
WHERE o.perfil = 'Operador'
ON CONFLICT (perfil, menu_key) DO NOTHING;

-- 3. Garantia extra: nenhuma outra linha do perfil com Pode Ver/Editar ativo.
UPDATE public.permissoes_perfil
SET pode_ver = false, pode_editar = false
WHERE perfil = 'Profissional Candidato'
  AND menu_key <> 'inscricao_movimentacao'
  AND (pode_ver OR pode_editar);
