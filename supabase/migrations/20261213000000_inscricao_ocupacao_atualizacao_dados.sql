-- =====================================================================
-- Etapa 1 da Inscrição (Ocupação de Funções): "Atualização dos Meus Dados"
-- O candidato logado atualiza SOMENTE os próprios dados, localizado pelo
-- e-mail institucional da conta auth (mesmo vínculo da RPC
-- sincronizar_inscricao_profissional). Cobre o Profissional e a vaga por
-- ele ocupada no ano letivo (ano do edital − 1); cria quando inexistir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- RPC de leitura: dados do profissional logado + vaga ocupada no ano
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.obter_meus_dados_profissional(
  p_email text,
  p_ano_letivo integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_prof record;
  v_vaga jsonb;
  v_result jsonb;
BEGIN
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'E-mail da conta logada é obrigatório para localizar seus dados.';
  END IF;
  IF p_ano_letivo IS NULL THEN
    RAISE EXCEPTION 'Ano letivo é obrigatório para localizar sua vaga.';
  END IF;

  SELECT * INTO v_prof
  FROM public.profissionais pr
  WHERE lower(btrim(pr.email_profissional)) = v_email
  ORDER BY pr.created_at
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('profissional', NULL, 'vaga', NULL);
  END IF;

  SELECT to_jsonb(x) INTO v_vaga
  FROM (
    SELECT v.id, v.codigo, v.status, v.unidade_escolar_id,
           ue.nome AS unidade_nome, v.cargo_id, v.turma_id,
           t.nome AS turma_nome, v.periodo
    FROM public.vaga v
    LEFT JOIN public.unidades_escolares ue ON ue.id = v.unidade_escolar_id
    LEFT JOIN public.turmas t ON t.id = v.turma_id
    WHERE v.profissional_ocupante_id = v_prof.id
      AND v.ano_letivo = p_ano_letivo
    ORDER BY v.created_at DESC
    LIMIT 1
  ) x;

  v_result := jsonb_build_object(
    'profissional', to_jsonb(v_prof),
    'vaga', v_vaga
  );

  RETURN v_result;
END;
$$;

-- ---------------------------------------------------------------------
-- RPC de gravação: cria/atualiza profissional + vaga ocupada do ano
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.salvar_meus_dados_profissional(
  p_email text,
  p_ano_letivo integer,
  p_nome text,
  p_cpf text,
  p_data_nascimento date,
  p_genero_id uuid,
  p_etnia_id uuid,
  p_estado_civil_id uuid,
  p_fone_residencial text,
  p_fone_celular text,
  p_fone_recados text,
  p_codigo_sama text,
  p_matricula text,
  p_data_admissao date,
  p_status_profissional text,
  p_classificacao_concurso text,
  p_vaga_unidade_escolar_id uuid,
  p_vaga_cargo_id uuid,
  p_vaga_turma_id uuid,
  p_vaga_periodo text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_email_logado text := lower(btrim(coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'email', '')));
  v_prof_id uuid;
  v_prof_codigo text;
  v_criado boolean := false;
  v_vaga_id uuid;
  v_vaga_codigo text;
  v_vaga_criada boolean := false;
  v_vaga_atualizada boolean := false;
  v_admissao date;
  v_matriculas_admissoes jsonb;
BEGIN
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'E-mail da conta logada é obrigatório.';
  END IF;
  IF p_ano_letivo IS NULL THEN
    RAISE EXCEPTION 'Ano letivo é obrigatório.';
  END IF;
  IF btrim(coalesce(p_nome, '')) = '' THEN
    RAISE EXCEPTION 'Nome é obrigatório.';
  END IF;

  -- CPF: obrigatório, 11 dígitos e DV válido (mesmo padrão do módulo de Profissionais)
  IF btrim(coalesce(p_cpf, '')) = '' THEN
    RAISE EXCEPTION 'CPF é obrigatório.';
  END IF;
  IF NOT (btrim(p_cpf) ~ '^[0-9]{11}$') THEN
    RAISE EXCEPTION 'CPF deve conter exatamente 11 dígitos numéricos.';
  END IF;
  IF NOT public.fn_cpf_dv_valido(btrim(p_cpf)) THEN
    RAISE EXCEPTION 'CPF inválido: dígitos verificadores não conferem.';
  END IF;

  -- Defesa em profundidade: só pode gravar os dados da PRÓPRIA conta
  IF v_email_logado IS NULL OR v_email_logado = '' THEN
    RAISE EXCEPTION 'Sessão expirada: faça login novamente.';
  END IF;
  IF v_email_logado IS DISTINCT FROM v_email THEN
    RAISE EXCEPTION 'Você somente pode atualizar os seus próprios dados (e-mail da conta logada difere do informado).';
  END IF;

  -- Unidade/cargo da vaga obrigatórios
  IF p_vaga_unidade_escolar_id IS NULL THEN
    RAISE EXCEPTION 'Unidade Escolar da vaga ocupada é obrigatória.';
  END IF;
  IF p_vaga_cargo_id IS NULL THEN
    RAISE EXCEPTION 'Cargo da vaga ocupada é obrigatório.';
  END IF;

  -- Status do profissional deve casar com o CHECK da tabela
  IF coalesce(p_status_profissional, '') NOT IN ('Fixado', 'PS', 'PSS') THEN
    RAISE EXCEPTION 'Status do Profissional inválido: %', coalesce(p_status_profissional, '(vazio)');
  END IF;

  v_admissao := p_data_admissao;
  v_matriculas_admissoes := CASE
    WHEN btrim(coalesce(p_matricula, '')) = '' THEN '[]'::jsonb
    ELSE jsonb_build_array(jsonb_build_object(
      'matricula', btrim(p_matricula),
      'data_admissao', to_char(v_admissao, 'YYYY-MM-DD')
    ))
  END;

  SELECT id, codigo INTO v_prof_id, v_prof_codigo
  FROM public.profissionais
  WHERE lower(btrim(email_profissional)) = v_email
  ORDER BY created_at
  LIMIT 1;

  IF v_prof_id IS NULL THEN
    -- CRIAÇÃO: código PRO-XXXX via trigger; codigo_sama opcional (matrícula como fallback)
    INSERT INTO public.profissionais (
      nome, unidade_escolar_id, ativo, data_admissao, data_nascimento,
      classificacao_concurso, email_profissional, cpf,
      codigo_sama, matriculas, matriculas_admissoes, status_profissional,
      genero_id, etnia_id, estado_civil_id,
      fone_residencial, fone_celular, fone_recados
    ) VALUES (
      btrim(p_nome), p_vaga_unidade_escolar_id, true, v_admissao, p_data_nascimento,
      nullif(btrim(coalesce(p_classificacao_concurso, '')), ''), v_email, btrim(p_cpf),
      nullif(btrim(coalesce(p_codigo_sama, '')), '') || CASE WHEN nullif(btrim(coalesce(p_codigo_sama, '')), '') IS NULL THEN btrim(p_matricula) ELSE NULL END,
      ARRAY[btrim(p_matricula)], v_matriculas_admissoes, p_status_profissional,
      p_genero_id, p_etnia_id, p_estado_civil_id,
      nullif(btrim(coalesce(p_fone_residencial, '')), ''),
      nullif(btrim(coalesce(p_fone_celular, '')), ''),
      nullif(btrim(coalesce(p_fone_recados, '')), '')
    )
    RETURNING id, codigo INTO v_prof_id, v_prof_codigo;
    v_criado := true;
  ELSE
    -- ATUALIZAÇÃO: somente os campos cobertos pela etapa
    UPDATE public.profissionais SET
      nome = btrim(p_nome),
      cpf = btrim(p_cpf),
      data_nascimento = p_data_nascimento,
      data_admissao = v_admissao,
      genero_id = p_genero_id,
      etnia_id = p_etnia_id,
      estado_civil_id = p_estado_civil_id,
      fone_residencial = nullif(btrim(coalesce(p_fone_residencial, '')), ''),
      fone_celular = nullif(btrim(coalesce(p_fone_celular, '')), ''),
      fone_recados = nullif(btrim(coalesce(p_fone_recados, '')), ''),
      classificacao_concurso = nullif(btrim(coalesce(p_classificacao_concurso, '')), ''),
      status_profissional = p_status_profissional,
      matriculas = ARRAY[btrim(p_matricula)],
      matriculas_admissoes = v_matriculas_admissoes,
      updated_at = now()
    WHERE id = v_prof_id;
  END IF;

  -- ===== Vaga ocupada no ano letivo (edital − 1): atualizar em vez de duplicar =====
  SELECT v.id, v.codigo INTO v_vaga_id, v_vaga_codigo
  FROM public.vaga v
  WHERE v.profissional_ocupante_id = v_prof_id
    AND v.ano_letivo = p_ano_letivo
  ORDER BY v.created_at DESC
  LIMIT 1;

  IF v_vaga_id IS NULL THEN
    -- Criação: código VAGP-XXXX via trigger; ocupante = o profissional;
    -- status OCUPADA (padrão do módulo de vagas para vaga com ocupante);
    -- funcao (NOT NULL) vem do nome do cargo informado.
    INSERT INTO public.vaga (
      ano_letivo, unidade_escolar_id, cargo_id, turma_id, periodo,
      funcao, status, tipo_vinculo, servidor_id, profissional_ocupante_id, nome_ocupante
    )
    SELECT
      p_ano_letivo, p_vaga_unidade_escolar_id, p_vaga_cargo_id, p_vaga_turma_id,
      nullif(btrim(coalesce(p_vaga_periodo, '')), ''),
      coalesce(c.nome, 'A DEFINIR'),
      'OCUPADA', 'CARGO', v_prof_id, v_prof_id, btrim(p_nome)
    FROM public.cargos c
    WHERE c.id = p_vaga_cargo_id
    RETURNING id, codigo INTO v_vaga_id, v_vaga_codigo;

    INSERT INTO public.profissional_vagas (profissional_id, vaga_id, titular, cargo_id)
    VALUES (v_prof_id, v_vaga_id, false, p_vaga_cargo_id);

    v_vaga_criada := true;
  ELSE
    -- Já existe vaga do profissional naquele ano: ATUALIZA em vez de duplicar.
    UPDATE public.vaga SET
      unidade_escolar_id = p_vaga_unidade_escolar_id,
      cargo_id = p_vaga_cargo_id,
      turma_id = p_vaga_turma_id,
      periodo = nullif(btrim(coalesce(p_vaga_periodo, '')), ''),
      funcao = coalesce((SELECT c.nome FROM public.cargos c WHERE c.id = p_vaga_cargo_id), vaga.funcao),
      servidor_id = v_prof_id,
      profissional_ocupante_id = v_prof_id,
      nome_ocupante = btrim(p_nome),
      status = 'OCUPADA',
      tipo_vinculo = 'CARGO',
      updated_at = now()
    WHERE id = v_vaga_id;

    UPDATE public.profissional_vagas SET cargo_id = p_vaga_cargo_id, updated_at = now()
    WHERE profissional_id = v_prof_id AND vaga_id = v_vaga_id;

    v_vaga_atualizada := true;
  END IF;

  RETURN jsonb_build_object(
    'profissional_id', v_prof_id,
    'profissional_codigo', v_prof_codigo,
    'profissional_nome', btrim(p_nome),
    'vaga_id', v_vaga_id,
    'vaga_codigo', v_vaga_codigo,
    'profissional_criado', v_criado,
    'vaga_criada', v_vaga_criada,
    'vaga_atualizada', v_vaga_atualizada
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.obter_meus_dados_professional(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_meus_dados_profissional(text, integer, text, text, date, uuid, uuid, uuid, text, text, text, text, text, date, text, text, uuid, uuid, uuid, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.obter_meus_dados_profissional(text, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.salvar_meus_dados_profissional(text, integer, text, text, date, uuid, uuid, uuid, text, text, text, text, text, date, text, text, uuid, uuid, uuid, text) FROM anon;
