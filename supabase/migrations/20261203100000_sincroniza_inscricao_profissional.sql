-- Inscrição para Processo de Movimentação: sincronização do atributo
-- "Inscrição no Processo Seletivo" do Profissional (card por ano letivo,
-- tabela profissional_ano_inscricoes — rótulo exibido no módulo Profissional).
--
-- O atributo JÁ EXISTE (tabela profissional_ano_inscricoes, unique
-- profissional_id + ano_letivo); esta migração cria SOMENTE a função de
-- sincronização usada pelo serviço de inscrição:
--  - Ao CONFIRMAR uma inscrição  -> inscrito = true  no ano letivo do edital;
--  - Ao CANCELAR a inscrição     -> inscrito = false no ano letivo do edital.
--
-- O profissional correspondente é localizado pelo E-MAIL do usuário logado
-- (auth.users e/ou usuarios_sistema) contra profissionais.email_profissional —
-- o MESMO vínculo estabelecido no Primeiro Acesso (tríade matrícula + e-mail +
-- CPF validada contra public.profissionais; usuarios_sistema.email = e-mail do
-- profissional). Se nenhum profissional corresponder, a função devolve uma
-- linha com sincronizado = false e o chamador registra o aviso na Auditoria —
-- a inscrição em si NÃO falha.
--
-- Segurança: o usuário é derivado de auth.uid() DENTRO da função (nunca de
-- parâmetro), portanto um usuário só consegue sincronizar o SEU próprio
-- profissional. SECURITY DEFINER é necessário para escrever em
-- profissional_ano_inscricoes e ler profissionais mesmo com restrições de RLS
-- por vínculo usuário–unidade do operador.

CREATE OR REPLACE FUNCTION public.sincronizar_inscricao_profissional(
  p_ano_letivo integer,
  p_inscrito boolean
)
RETURNS TABLE (profissional_codigo text, profissional_nome text, sincronizado boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_email_auth text;
  v_email_usuario text;
  v_prof_id uuid;
  v_prof_codigo text;
  v_prof_nome text;
  v_encontrado boolean := false;
  v_inscrito_atual boolean;
BEGIN
  IF p_ano_letivo IS NULL OR p_ano_letivo < 2020 OR p_ano_letivo > 2040 THEN
    RETURN; -- ano inválido: nada a sincronizar (chamador audita o aviso)
  END IF;

  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN; -- sem usuário autenticado: nada a sincronizar
  END IF;

  SELECT COALESCE(NULLIF(TRIM(u.email), ''), '')
    INTO v_email_auth
  FROM auth.users u
  WHERE u.id = v_user_id;

  -- E-mail cadastrado do usuário no sistema (mesma origem do Primeiro Acesso,
  -- em que usuarios_sistema.email recebe o e-mail do profissional).
  SELECT COALESCE(NULLIF(TRIM(us.email), ''), '')
    INTO v_email_usuario
  FROM usuarios_sistema us
  WHERE us.user_id = v_user_id
  LIMIT 1;

  -- 1) E-mail do usuário autenticado.
  IF COALESCE(v_email_auth, '') <> '' THEN
    SELECT p.id, p.codigo, p.nome
      INTO v_prof_id, v_prof_codigo, v_prof_nome
    FROM profissionais p
    WHERE LOWER(TRIM(p.email_profissional)) = LOWER(v_email_auth)
    LIMIT 1;
    v_encontrado := v_prof_id IS NOT NULL;
  END IF;

  -- 2) E-mail do usuário em usuarios_sistema (fallback, regra do Primeiro Acesso).
  IF NOT v_encontrado AND COALESCE(v_email_usuario, '') <> '' THEN
    SELECT p.id, p.codigo, p.nome
      INTO v_prof_id, v_prof_codigo, v_prof_nome
    FROM profissionais p
    WHERE LOWER(TRIM(p.email_profissional)) = LOWER(v_email_usuario)
    LIMIT 1;
    v_encontrado := v_prof_id IS NOT NULL;
  END IF;

  IF NOT v_encontrado THEN
    RETURN; -- sem profissional correspondente (chamador audita o aviso)
  END IF;

  SELECT pai.inscrito
    INTO v_inscrito_atual
  FROM profissional_ano_inscricoes pai
  WHERE pai.profissional_id = v_prof_id
    AND pai.ano_letivo = p_ano_letivo;

  -- Já está exatamente como desejado: nada a fazer (idempotente).
  IF v_inscrito_atual IS NOT NULL AND v_inscrito_atual = p_inscrito THEN
    RETURN QUERY SELECT v_prof_codigo, v_prof_nome, true;
    RETURN;
  END IF;

  INSERT INTO profissional_ano_inscricoes (profissional_id, ano_letivo, inscrito)
  VALUES (v_prof_id, p_ano_letivo, p_inscrito)
  ON CONFLICT (profissional_id, ano_letivo)
  DO UPDATE SET inscrito = excluded.inscrito, updated_at = now();

  RETURN QUERY SELECT v_prof_codigo, v_prof_nome, true;
END;
$$;

-- A função é acionada pelo próprio usuário logado (via PostgREST, com o JWT
-- dele) e nunca pelo anônimo; o usuário é lido de auth.uid() dentro da função.
REVOKE ALL ON FUNCTION public.sincronizar_inscricao_profissional(integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sincronizar_inscricao_profissional(integer, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.sincronizar_inscricao_profissional(integer, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_inscricao_profissional(integer, boolean) TO service_role;
