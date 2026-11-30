-- Inscrição para Processo de Movimentação: restrição por CARGO do candidato.
--
-- A partir desta migração, a inscrição em um edital só é aceita quando o
-- CARGO do profissional correspondente ao usuário logado está entre os
-- "Cargo(s) do Edital" (tabela auxiliar editais_movimentacao_cargos).
--
-- A proteção é SERVER-SIDE: o frontend não insere mais direto em
-- inscricoes_movimentacao — chama a RPC public.inscrever_em_edital, que
-- valida (nesta ordem):
--   1. usuário autenticado (auth.uid());
--   2. edital existe e está com inscrição aberta HOJE (Educação Especial OU
--      Geral — as duas fases seguem o mesmo filtro de cargo);
--   3. profissional correspondente ao usuário (vínculo por e-mail, o MESMO
--      critério da sincronizar_inscricao_profissional / Primeiro Acesso) tem
--      cargo em profissional_vagas;
--   4. o cargo do candidato está vinculado ao edital (editais_movimentacao_cargos);
--   5. não há inscrição duplicada (unique edital_id + user_id).
-- Só então insere a inscrição (o trigger do banco gera o identificador INS-XXXX).
--
-- Período do edital NÃO faz parte do critério: um edital aceita vários cargos,
-- sem filtro de período (critério cargo+período é exclusivo da Manifestação
-- de Interesse).

CREATE OR REPLACE FUNCTION public.inscrever_em_edital(p_edital_id uuid, p_fase text)
RETURNS TABLE(sucesso boolean, inscricao_id uuid, identificador text, erro text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  v_email_auth text;
  v_email_usuario text;
  v_prof_id uuid;
  v_cargo_id uuid;
  v_erro text := NULL;
  v_edital_id uuid;
  v_novo_id uuid;
  v_novo_identificador text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Sessão expirada. Faça login novamente para se inscrever.'::text;
    RETURN;
  END IF;

  IF p_edital_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Selecione um edital para se inscrever.'::text;
    RETURN;
  END IF;

  -- 1. O edital existe?
  SELECT e.id INTO v_edital_id
  FROM editais_movimentacao e
  WHERE e.id = p_edital_id;
  IF v_edital_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Este edital não foi encontrado. Recarregue a página e verifique as opções.'::text;
    RETURN;
  END IF;

  -- 2. Edital aberto HOJE (Educação Especial OU Geral)?
  IF NOT EXISTS (
    SELECT 1 FROM editais_movimentacao e
    WHERE e.id = p_edital_id
      AND (
        (CURRENT_DATE >= e.data_inicio_inscricao_educacao_especial
          AND CURRENT_DATE <= e.data_termino_inscricao_educacao_especial)
        OR
        (CURRENT_DATE >= e.data_inicio_inscricao_geral
          AND CURRENT_DATE <= e.data_termino_inscricao_geral)
      )
  ) THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Este edital não está mais com inscrições abertas. Recarregue a página e verifique as opções.'::text;
    RETURN;
  END IF;

  -- 3. Duplicidade (unique edital_id + user_id).
  IF EXISTS (
    SELECT 1 FROM inscricoes_movimentacao i
    WHERE i.edital_id = p_edital_id AND i.user_id = v_user_id
  ) THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Você já está inscrito neste edital. Não é possível se inscrever mais de uma vez no mesmo edital.'::text;
    RETURN;
  END IF;

  -- 4. Profissional correspondente ao usuário (vínculo por e-mail — mesmo
  --    critério da sincronização com o Profissional / Primeiro Acesso).
  SELECT COALESCE(NULLIF(TRIM(u.email), ''), '') INTO v_email_auth
  FROM auth.users u WHERE u.id = v_user_id;

  SELECT COALESCE(NULLIF(TRIM(us.email), ''), '') INTO v_email_usuario
  FROM usuarios_sistema us WHERE us.user_id = v_user_id LIMIT 1;

  IF COALESCE(v_email_auth, '') <> '' THEN
    SELECT p.id INTO v_prof_id
    FROM profissionais p
    WHERE LOWER(TRIM(p.email_profissional)) = LOWER(v_email_auth)
    LIMIT 1;
  END IF;
  IF v_prof_id IS NULL AND COALESCE(v_email_usuario, '') <> '' THEN
    SELECT p.id INTO v_prof_id
    FROM profissionais p
    WHERE LOWER(TRIM(p.email_profissional)) = LOWER(v_email_usuario)
    LIMIT 1;
  END IF;

  IF v_prof_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Não foi possível identificar o seu cadastro de Profissional (vínculo pelo e-mail cadastrado). ' ||
      'Verifique o e-mail do seu cadastro com a administração do sistema.'::text;
    RETURN;
  END IF;

  -- 5. Cargo do candidato (profissional_vagas.cargo_id — profissionais não
  --    tem coluna cargo).
  SELECT pv.cargo_id INTO v_cargo_id
  FROM profissional_vagas pv
  WHERE pv.profissional_id = v_prof_id
  ORDER BY pv.created_at ASC
  LIMIT 1;

  IF v_cargo_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Não foi possível identificar o seu Cargo. Sem o cargo do seu cadastro, não é possível ' ||
      'verificar a compatibilidade com os editais. Procure a administração do sistema.'::text;
    RETURN;
  END IF;

  -- 6. O cargo do candidato está entre os Cargo(s) do Edital?
  IF NOT EXISTS (
    SELECT 1 FROM editais_movimentacao_cargos ec
    WHERE ec.edital_id = p_edital_id AND ec.cargo_id = v_cargo_id
  ) THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text,
      'Este edital não contempla o seu Cargo. Você só pode se inscrever em editais que incluem ' ||
      'o cargo do seu cadastro na lista "Cargo(s) do Edital".'::text;
    RETURN;
  END IF;

  -- Tudo válido: grava a inscrição (o trigger gera o INS-XXXX).
  INSERT INTO inscricoes_movimentacao (edital_id, user_id, fase, concordou_termos)
  VALUES (p_edital_id, v_user_id, p_fase, true)
  RETURNING id, identificador INTO v_novo_id, v_novo_identificador;

  RETURN QUERY SELECT true, v_novo_id, v_novo_identificador, NULL::text;
END;
$function$;
