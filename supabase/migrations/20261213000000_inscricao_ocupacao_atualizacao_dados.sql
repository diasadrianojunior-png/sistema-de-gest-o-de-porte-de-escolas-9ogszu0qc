-- =====================================================================
-- Etapa 1 da Inscrição (Ocupação de Funções): "Atualização dos Meus Dados"
-- O candidato logado atualiza SOMENTE os próprios dados, localizado pelo
-- e-mail institucional da conta auth (mesmo vínculo da RPC
-- sincronizar_inscricao_profissional). Cobre o Profissional e a vaga por
-- ele ocupada no ano letivo (ano do edital − 1); cria quando inexistir.
-- Os códigos PRO-XXXX/VAGP-XXXX vêm dos triggers existentes
-- (fn_generate_profissional_codigo / fn_generate_vaga_codigo): a RPC
-- NUNCA calcula sequência própria — grava codigo nulo quando não informado e
-- deixa o trigger preencher o codigo; codigo_sama (NOT NULL) recebe
-- COALESCE(..., '') com fallback para a matrícula informada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- RPC de leitura: dados do profissional logado + vaga ocupada no ano
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.obter_meus_dados_profissional(
  p_email text,
  p_ano_letivo integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_email_logado text := lower(btrim(coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'email', '')));
  v_prof record;
  v_ano integer := p_ano_letivo;
  v_vaga jsonb;
  v_result jsonb;
BEGIN
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'E-mail da conta logada é obrigatório para localizar seus dados.';
  END IF;

  -- Defesa em profundidade: leitura restrita aos dados da PRÓPRIA conta
  IF v_email_logado IS NULL OR v_email_logado = '' THEN
    RAISE EXCEPTION 'Sessão expirada: faça login novamente.';
  END IF;
  IF v_email_logado IS DISTINCT FROM v_email THEN
    RAISE EXCEPTION 'Você somente pode visualizar os seus próprios dados (e-mail da conta logada difere do informado).';
  END IF;

  SELECT * INTO v_prof
  FROM public.profissionais pr
  WHERE lower(btrim(pr.email_profissional)) = v_email
  ORDER BY pr.created_at
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('profissional', NULL, 'vaga', NULL);
  END IF;

  -- Ano não informado: usa o ano mais recente com vaga ocupada pelo profissional
  IF v_ano IS NULL THEN
    SELECT max(v.ano_letivo) INTO v_ano
    FROM public.vaga v
    WHERE v.profissional_ocupante_id = v_prof.id;
  END IF;

  IF v_ano IS NOT NULL THEN
    SELECT to_jsonb(x) INTO v_vaga
    FROM (
      SELECT v.id, v.codigo, v.status, v.ano_letivo, v.unidade_escolar_id,
             ue.nome AS unidade_nome, v.cargo_id, v.turma_id,
             t.nome AS turma_nome, v.periodo, v.funcao
      FROM public.vaga v
      LEFT JOIN public.unidades_escolares ue ON ue.id = v.unidade_escolar_id
      LEFT JOIN public.turmas t ON t.id = v.turma_id
      WHERE v.profissional_ocupante_id = v_prof.id
        AND v.ano_letivo = v_ano
      ORDER BY v.created_at DESC
      LIMIT 1
    ) x;
  END IF;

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
  v_admissao date := p_data_admissao;
  v_matriculas_admissoes jsonb;
  v_periodo_vaga text;
  v_cargo_nome text;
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
  IF p_vaga_unidade_escolar_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.unidades_escolares ue WHERE ue.id = p_vaga_unidade_escolar_id
  ) THEN
    RAISE EXCEPTION 'Unidade Escolar da vaga ocupada inexistente.';
  END IF;
  SELECT c.nome INTO v_cargo_nome FROM public.cargos c WHERE c.id = p_vaga_cargo_id;
  IF v_cargo_nome IS NULL THEN
    RAISE EXCEPTION 'Cargo da vaga ocupada inexistente.';
  END IF;

  -- Status do profissional deve casar com o CHECK da tabela
  IF coalesce(p_status_profissional, '') NOT IN ('Fixado', 'PS', 'PSS') THEN
    RAISE EXCEPTION 'Status do Profissional inválido: %', coalesce(p_status_profissional, '(vazio)');
  END IF;

  -- Período da vaga: normaliza para os valores aceitos pelo CHECK da tabela vaga
  v_periodo_vaga := CASE upper(translate(btrim(coalesce(p_vaga_periodo, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeeeeeioooooouuuucAAAAAAAAEEEEEEEEIOOOOOOUUUUC'))
    WHEN 'MANHA' THEN 'MANHA'
    WHEN 'TARDE' THEN 'TARDE'
    WHEN 'INTEGRAL' THEN 'INTEGRAL'
    WHEN 'NOITE' THEN 'NOITE'
    ELSE NULL
  END;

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
    -- CRIAÇÃO: código PRO-XXXX via trigger (codigo fica NULL aqui);
    -- codigo_sama é opcional — matrícula como fallback e, em último caso, o próprio e-mail
    INSERT INTO public.profissionais (
      nome, unidade_escolar_id, ativo, data_admissao, data_nascimento,
      classificacao_concurso, email_profissional, cpf,
      codigo_sama, matriculas, matriculas_admissoes, status_profissional,
      genero_id, etnia_id, estado_civil_id,
      fone_residencial, fone_celular, fone_recados
    ) VALUES (
      btrim(p_nome), p_vaga_unidade_escolar_id, true, v_admissao, p_data_nascimento,
      nullif(btrim(coalesce(p_classificacao_concurso, '')), ''), v_email, btrim(p_cpf),
      coalesce(
        nullif(btrim(coalesce(p_codigo_sama, '')), ''),
        nullif(btrim(coalesce(p_matricula, '')), ''),
        ''
      ),
      ARRAY[btrim(coalesce(p_matricula, ''))], v_matriculas_admissoes, p_status_profissional,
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
      matriculas = ARRAY[btrim(coalesce(p_matricula, ''))],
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
      v_periodo_vaga,
      v_cargo_nome,
      'OCUPADA', 'CARGO', v_prof_id, v_prof_id, btrim(p_nome)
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
      periodo = v_periodo_vaga,
      funcao = coalesce(v_cargo_nome, vaga.funcao),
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

GRANT EXECUTE ON FUNCTION public.obter_meus_dados_profissional(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_meus_dados_profissional(text, integer, text, text, date, uuid, uuid, uuid, text, text, text, text, text, date, text, text, uuid, uuid, uuid, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.obter_meus_dados_profissional(text, integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.salvar_meus_dados_profissional(text, integer, text, text, date, uuid, uuid, uuid, text, text, text, text, text, date, text, text, uuid, uuid, uuid, text) FROM anon;

-- ---------------------------------------------------------------------
-- Teste sintético (padrão 20261211000000/20261212100000): asserções
-- embutidas e limpeza total do rastro. O JWT é simulado com
-- set_config(..., true) — transacional, não persiste nada na sessão.
-- ---------------------------------------------------------------------
DO $teste$
DECLARE
  v_email_teste text := 'teste.autoatendimento.inscricao@exemplo.local';
  v_email_outro text := 'outro.usuario.teste@exemplo.local';
  v_unidade uuid;
  v_cargo uuid;
  v_res jsonb;
  v_prof_id uuid;
  v_count integer;
  v_ano integer := 2026;
BEGIN
  -- Dados base reais do banco (somente referenciados, nunca criados)
  SELECT id INTO v_unidade FROM public.unidades_escolares ORDER BY created_at LIMIT 1;
  SELECT id INTO v_cargo FROM public.cargos ORDER BY created_at LIMIT 1;
  IF v_unidade IS NULL OR v_cargo IS NULL THEN
    RAISE EXCEPTION 'Teste sintético: banco sem unidade escolar ou cargo para referenciar';
  END IF;

  -- Limpeza inicial de qualquer resíduo de execução anterior
  DELETE FROM public.profissional_vagas
   WHERE profissional_id IN (SELECT id FROM public.profissionais WHERE email_profissional = v_email_teste);
  DELETE FROM public.vaga
   WHERE profissional_ocupante_id IN (SELECT id FROM public.profissionais WHERE email_profissional = v_email_teste);
  DELETE FROM public.profissionais WHERE email_profissional = v_email_teste;

  -- JWT simulado do próprio candidato
  PERFORM set_config('request.jwt.claims', json_build_object('email', v_email_teste)::text, true);

  -- Cenário 1: e-mail sem profissional → cria profissional + vaga (códigos via trigger)
  v_res := public.salvar_meus_dados_profissional(
    v_email_teste, v_ano, 'Manifestante de Teste', '11144477735', '1985-05-10',
    NULL, NULL, NULL, '40000000', '99999999', NULL,
    '777777', '777777', '2020-02-01', 'PS', NULL,
    v_unidade, v_cargo, NULL, 'MANHA');
  IF (v_res->>'profissional_criado')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'Cenário 1: profissional novo não foi criado';
  END IF;
  IF (v_res->>'vaga_criada')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'Cenário 1: vaga não foi criada';
  END IF;
  v_prof_id := (v_res->>'profissional_id')::uuid;
  IF (v_res->>'profissional_codigo') IS NULL OR (v_res->>'profissional_codigo') NOT LIKE 'PRO-%' THEN
    RAISE EXCEPTION 'Cenário 1: código do profissional não veio do trigger (%s)', v_res->>'profissional_codigo';
  END IF;
  IF (v_res->>'vaga_codigo') IS NULL OR (v_res->>'vaga_codigo') NOT LIKE 'VAGP-%' THEN
    RAISE EXCEPTION 'Cenário 1: código da vaga não veio do trigger (%s)', v_res->>'vaga_codigo';
  END IF;
  SELECT count(*) INTO v_count FROM public.vaga
   WHERE profissional_ocupante_id = v_prof_id AND ano_letivo = v_ano;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Cenário 1: esperada 1 vaga no ano, encontradas %s', v_count;
  END IF;
  IF (SELECT status FROM public.vaga WHERE id = (v_res->>'vaga_id')::uuid) <> 'OCUPADA' THEN
    RAISE EXCEPTION 'Cenário 1: vaga criada deveria estar OCUPADA';
  END IF;

  -- Cenário 2: regravar → atualiza profissional e vaga SEM duplicar
  v_res := public.salvar_meus_dados_profissional(
    v_email_teste, v_ano, 'Manifestante de Teste Editado', '11144477735', '1985-05-10',
    NULL, NULL, NULL, NULL, NULL, NULL,
    '777777', '777777', '2020-02-01', 'PS', NULL,
    v_unidade, v_cargo, NULL, 'TARDE');
  IF (v_res->>'profissional_criado')::boolean THEN
    RAISE EXCEPTION 'Cenário 2: profissional existente foi recriado';
  END IF;
  IF (v_res->>'vaga_atualizada')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'Cenário 2: vaga existente não foi atualizada';
  END IF;
  SELECT count(*) INTO v_count FROM public.vaga
   WHERE profissional_ocupante_id = v_prof_id AND ano_letivo = v_ano;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Cenário 2: vaga duplicada (%s registros no ano)', v_count;
  END IF;
  IF (SELECT nome FROM public.profissionais WHERE id = v_prof_id) <> 'Manifestante de Teste Editado' THEN
    RAISE EXCEPTION 'Cenário 2: nome do profissional não foi atualizado';
  END IF;
  IF (SELECT periodo FROM public.vaga WHERE id = (v_res->>'vaga_id')::uuid) <> 'TARDE' THEN
    RAISE EXCEPTION 'Cenário 2: período da vaga não foi atualizado';
  END IF;

  -- Cenário 3: leitura retorna profissional + vaga do ano
  v_res := public.obter_meus_dados_profissional(v_email_teste, v_ano);
  IF (v_res->>'profissional') IS NULL OR (v_res->>'vaga') IS NULL THEN
    RAISE EXCEPTION 'Cenário 3: leitura não retornou profissional/vaga';
  END IF;
  IF v_res->'vaga'->>'unidade_nome' IS NULL THEN
    RAISE EXCEPTION 'Cenário 3: nome da unidade não veio na leitura da vaga';
  END IF;

  -- Cenário 4: e-mail divergente do JWT → recusado
  BEGIN
    PERFORM public.salvar_meus_dados_profissional(
      v_email_outro, v_ano, 'Outro Usuário', '11144477735', NULL,
      NULL, NULL, NULL, NULL, NULL, NULL,
      '777777', '777777', NULL, 'PS', NULL,
      v_unidade, v_cargo, NULL, NULL);
    RAISE EXCEPTION 'Cenário 4: gravação com e-mail divergente do JWT deveria ser recusada';
  EXCEPTION
    WHEN others THEN
      IF position('somente pode atualizar' in SQLERRM) = 0
         AND position('próprios dados' in SQLERRM) = 0 THEN
        RAISE EXCEPTION 'Cenário 4: erro inesperado ao divergir e-mail: %s', SQLERRM;
      END IF;
  END;

  -- Cenário 5: profissional existente SEM vaga no ano → vaga criada com ele como ocupante
  DELETE FROM public.profissional_vagas WHERE profissional_id = v_prof_id;
  DELETE FROM public.vaga WHERE profissional_ocupante_id = v_prof_id;
  v_res := public.salvar_meus_dados_profissional(
    v_email_teste, v_ano, 'Manifestante de Teste', '11144477735', '1985-05-10',
    NULL, NULL, NULL, NULL, NULL, NULL,
    '777777', '777777', '2020-02-01', 'PS', NULL,
    v_unidade, v_cargo, NULL, 'MANHA');
  IF (v_res->>'vaga_criada')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'Cenário 5: vaga não foi criada para profissional sem vaga no ano';
  END IF;
  IF (v_res->>'profissional_criado')::boolean THEN
    RAISE EXCEPTION 'Cenário 5: profissional existente não deveria ser recriado';
  END IF;

  -- Limpeza total do rastro de teste
  DELETE FROM public.profissional_vagas WHERE profissional_id = v_prof_id;
  DELETE FROM public.vaga WHERE profissional_ocupante_id = v_prof_id;
  DELETE FROM public.profissionais WHERE id = v_prof_id;
  PERFORM set_config('request.jwt.claims', '', true);
END
$teste$;
