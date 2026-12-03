-- =====================================================================
-- Módulo "Gestão de Inscritos por Edital" (menuKey: gestao_inscritos_edital)
-- Permite a Operadores/Administradores editarem e excluírem (logicamente)
-- inscrições do módulo "Inscrição e Manifestação de Interesse na Ocupação
-- de Funções". A tela do Profissional Candidato NÃO é alterada.
-- =====================================================================

-- 1) Coluna de justificativa da exclusão lógica
ALTER TABLE public.inscricoes_ocupacao_funcoes
  ADD COLUMN IF NOT EXISTS justificativa_exclusao text;

-- 2) RPC security definer para a LISTAGEM da gestão: devolve TODAS as
--    inscrições (de todos os candidatos) com dados de apoio, apenas para
--    usuários autenticados com permissão de leitura do menu.
CREATE OR REPLACE FUNCTION public.listar_inscricoes_ocupacao_gestao()
RETURNS TABLE (
  id uuid,
  identificador text,
  edital_id uuid,
  edital_identificador text,
  edital_titulo text,
  user_id uuid,
  email text,
  nome text,
  nota_ficha_avaliacao numeric,
  faltas_injustificadas_ano integer,
  pos_graduacao_eja boolean,
  carga_horaria_pos_eja numeric,
  instituicao_credenciada_mec text,
  regime_adaptacao boolean,
  status text,
  data_inscricao timestamptz,
  processos text[],
  funcoes_escolhidas text[],
  funcoes_escolhidas_ids uuid[],
  justificativa_exclusao text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    i.id,
    i.identificador,
    i.edital_id,
    e.identificador AS edital_identificador,
    e.titulo AS edital_titulo,
    i.user_id,
    u.email,
    u.nome_completo AS nome,
    i.nota_ficha_avaliacao,
    i.faltas_injustificadas_ano,
    i.pos_graduacao_eja,
    i.carga_horaria_pos_eja,
    i.instituicao_credenciada_mec,
    i.regime_adaptacao,
    i.status,
    i.created_at AS data_inscricao,
    (
      SELECT array_agg(p.processo ORDER BY p.processo)
      FROM public.inscricoes_ocupacao_processos p
      WHERE p.inscricao_id = i.id
    ) AS processos,
    (
      SELECT array_agg(fe.nome ORDER BY fe.nome)
      FROM public.inscricoes_ocupacao_funcoes_escolhidas f
      JOIN public.funcoes fe ON fe.id = f.funcao_id
      WHERE f.inscricao_id = i.id
    ) AS funcoes_escolhidas,
    (
      SELECT array_agg(f.funcao_id)
      FROM public.inscricoes_ocupacao_funcoes_escolhidas f
      WHERE f.inscricao_id = i.id
    ) AS funcoes_escolhidas_ids,
    i.justificativa_exclusao
  FROM public.inscricoes_ocupacao_funcoes i
  LEFT JOIN public.editais_ocupacao_funcoes e ON e.id = i.edital_id
  LEFT JOIN public.usuarios_sistema u
    ON u.user_id = i.user_id OR (u.user_id IS NULL AND u.email IS NULL)
  WHERE EXISTS (
    SELECT 1
    FROM public.usuarios_sistema uo
    WHERE (uo.user_id = auth.uid() OR uo.email = (auth.jwt() ->> 'email'))
      AND EXISTS (
        SELECT 1
        FROM public.permissoes_usuario p
        WHERE p.usuario_id = uo.id
          AND p.menu_key = 'gestao_inscritos_edital'
          AND p.pode_ver
      )
  )
  ORDER BY i.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.listar_inscricoes_ocupacao_gestao() FROM anon;
GRANT EXECUTE ON FUNCTION public.listar_inscricoes_ocupacao_gestao() TO authenticated;

-- 3) RLS da tabela de inscrições (padrão das tabelas administrativas):
--    SELECT liberado para autenticados (a listagem de gestão usa a RPC;
--    o candidato continua lendo a própria inscrição pela política original).
DROP POLICY IF EXISTS authenticated_select_inscricoes_ocupacao_gestao ON public.inscricoes_ocupacao_funcoes;
CREATE POLICY authenticated_select_inscricoes_ocupacao_gestao
  ON public.inscricoes_ocupacao_funcoes
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.usuarios_sistema uo
      WHERE (uo.user_id = auth.uid() OR uo.email = (auth.jwt() ->> 'email'))
        AND EXISTS (
          SELECT 1
          FROM public.permissoes_usuario p
          WHERE p.usuario_id = uo.id
            AND p.menu_key = 'gestao_inscritos_edital'
            AND p.pode_ver
        )
    )
  );

-- UPDATE (edição e exclusão lógica via status) para quem tem pode_editar —
-- sem DELETE de linhas (exclusão é sempre lógica).
DROP POLICY IF EXISTS admin_update_inscricoes_ocupacao_gestao ON public.inscricoes_ocupacao_funcoes;
CREATE POLICY admin_update_inscricoes_ocupacao_gestao
  ON public.inscricoes_ocupacao_funcoes
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.usuarios_sistema uo
      WHERE (uo.user_id = auth.uid() OR uo.email = (auth.jwt() ->> 'email'))
        AND EXISTS (
          SELECT 1
          FROM public.permissoes_usuario p
          WHERE p.usuario_id = uo.id
            AND p.menu_key = 'gestao_inscritos_edital'
            AND p.pode_editar
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.usuarios_sistema uo
      WHERE (uo.user_id = auth.uid() OR uo.email = (auth.jwt() ->> 'email'))
        AND EXISTS (
          SELECT 1
          FROM public.permissoes_usuario p
          WHERE p.usuario_id = uo.id
            AND p.menu_key = 'gestao_inscritos_edital'
            AND p.pode_editar
        )
    )
  );

-- 4) Permissões do novo menu: matriz padrão (MENUS_SISTEMA_PADRAO espelha
--    o frontend) + liberar para operadores existentes.
INSERT INTO public.permissoes_usuario
  (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
SELECT us.id,
       'gestao_inscritos_edital',
       'Gestão de Inscritos por Edital',
       TRUE,
       TRUE,
       TRUE,
       13
FROM public.usuarios_sistema us
WHERE us.perfil IN ('Administrador', 'Operador')
ON CONFLICT (usuario_id, menu_key) DO NOTHING;
