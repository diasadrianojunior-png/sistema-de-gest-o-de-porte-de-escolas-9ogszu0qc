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

-- 2. Matriz de permissões do perfil: somente inscrição visível (e editável,
--    pois a inscrição é a ação do módulo); nada mais pode ser visto.
INSERT INTO public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT v.perfil, v.menu_key, v.menu_label, v.pode_ver, v.pode_editar, v.suporta_edicao, v.ordem
FROM (VALUES
  ('painel', 'Painel de Início', false, false, false, 1),
  ('inscricao_movimentacao', 'Inscrição para Processo de Movimentação', true, true, true, 13)
) AS v(menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
CROSS JOIN (SELECT 'Profissional Candidato'::text AS perfil) AS p
ON CONFLICT (perfil, menu_key) DO UPDATE
SET menu_label = EXCLUDED.menu_label,
    pode_ver = EXCLUDED.pode_ver,
    pode_editar = EXCLUDED.pode_editar,
    suporta_edicao = EXCLUDED.suporta_edicao,
    ordem = EXCLUDED.ordem;

-- 3. Garantia extra: nenhuma outra linha do perfil com Pode Ver ativo.
UPDATE public.permissoes_perfil
SET pode_ver = false, pode_editar = false
WHERE perfil = 'Profissional Candidato'
  AND menu_key <> 'inscricao_movimentacao'
  AND (pode_ver OR pode_editar);
