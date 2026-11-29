-- Migração de Vagas (grupo Processamento)
-- Função server-side migrar_vagas_ano_letivo: copia/edita as vagas do Ano Letivo
-- de Origem para o Ano Letivo de Destino, na MESMA unidade escolar. Profissionais
-- (titular/ocupante, vínculos em profissional_vagas e distribuição) migram somente
-- de vagas cujo Cargo tem cargos.permite_migracao_profissionais = true (coluna já
-- criada pela migração 20261128184600); as demais vagas migram SEM profissionais.
-- Executada pela edge function migracao-vagas com service role (atomicidade).
-- Permissões: menu 'migracao_vagas' na matriz (Administrador e Operador) e para
-- usuários já existentes (regra permanente).

-- 1. Função de migração (security definer: executa com o dono, ignora RLS,
--    garantindo que TODAS as vagas de todas as unidades sejam processadas)
create or replace function public.migrar_vagas_ano_letivo(
  p_ano_origem integer,
  p_ano_destino integer,
  p_usuario_nome text default null,
  p_usuario_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total_origem integer := 0;
  v_criadas integer := 0;
  v_editadas integer := 0;
  v_com_prof integer := 0;
  v_sem_prof integer := 0;
  v_vinculos integer := 0;
  v_dist integer := 0;
  v_rec record;
  v_usados uuid[] := '{}';
  v_vaga_destino_id uuid;
  v_leva boolean;
  v_titular uuid;
  v_ocupante uuid;
  v_nome text;
  v_cfg uuid;
  v_vinculos_origem integer := 0;
  v_prof_dist uuid;
  v_usuario_nome text;
  v_usuario_email text;
begin
  if p_ano_origem is null or p_ano_destino is null
     or p_ano_origem < 2020 or p_ano_origem > 2040
     or p_ano_destino < 2020 or p_ano_destino > 2040 then
    raise exception 'Anos Letivos inválidos (permitidos de 2020 a 2040).';
  end if;
  if p_ano_origem = p_ano_destino then
    raise exception 'O Ano Letivo de Origem e o Ano Letivo de Destino devem ser diferentes.';
  end if;

  v_usuario_nome := coalesce(nullif(p_usuario_nome, ''), 'Sistema');
  v_usuario_email := coalesce(nullif(p_usuario_email, ''), '');

  select count(*) into v_total_origem from public.vaga where ano_letivo = p_ano_origem;

  if v_total_origem = 0 then
    return jsonb_build_object(
      'total_origem', 0, 'criadas', 0, 'editadas', 0,
      'com_profissionais', 0, 'sem_profissionais', 0,
      'vinculos_criados', 0, 'distribuicoes', 0,
      'ano_origem', p_ano_origem, 'ano_destino', p_ano_destino
    );
  end if;

  for v_rec in
    select * from public.vaga
    where ano_letivo = p_ano_origem
    order by unidade_escolar_id, created_at
  loop
    -- Regra de migração de profissionais: somente cargos marcados com
    -- permite_migracao_profissionais = true levam titular/ocupante/vínculos.
    v_leva := v_rec.cargo_id is not null and exists (
      select 1 from public.cargos c
      where c.id = v_rec.cargo_id and c.permite_migracao_profissionais
    );
    if v_leva then
      v_titular := v_rec.profissional_titular_id;
      v_ocupante := v_rec.profissional_ocupante_id;
      v_nome := v_rec.nome_ocupante;
    else
      v_titular := null;
      v_ocupante := null;
      v_nome := null;
    end if;

    -- A Configuração de RH é por ano letivo (sem unidade na tabela): a vaga do
    -- destino usa a configuração ATIVA do ano de destino com o mesmo tipo de
    -- atendimento da configuração da vaga de origem; sem equivalente, mantém a
    -- da origem (FK sempre válida).
    select c2.id into v_cfg
    from public.configuracao_rh c1
    join public.configuracao_rh c2
      on c2.ano_letivo = p_ano_destino
     and c2.tipo_atendimento = c1.tipo_atendimento
     and c2.status = 'Ativa'
    where c1.id = v_rec.configuracao_rh_id
    order by c2.updated_at desc
    limit 1;
    if v_cfg is null then
      v_cfg := v_rec.configuracao_rh_id;
    end if;

    -- Vaga equivalente no ano de destino (mesma unidade, vínculo, cargo/função,
    -- período e modalidade), que ainda não foi usada nesta migração.
    select v2.id into v_vaga_destino_id
    from public.vaga v2
    where v2.unidade_escolar_id = v_rec.unidade_escolar_id
      and v2.ano_letivo = p_ano_destino
      and v2.tipo_vinculo = v_rec.tipo_vinculo
      and coalesce(v2.cargo_id, '00000000-0000-0000-0000-000000000000'::uuid)
        = coalesce(v_rec.cargo_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and coalesce(v2.funcao_id, '00000000-0000-0000-0000-000000000000'::uuid)
        = coalesce(v_rec.funcao_id, '00000000-0000-0000-0000-000000000000'::uuid)
      and coalesce(v2.periodo, '~') = coalesce(v_rec.periodo, '~')
      and v2.modalidade = v_rec.modalidade
      and not (v2.id = any(v_usados))
    limit 1;

    if v_vaga_destino_id is not null then
      -- EDITA o registro existente do ano de destino (sem bloquear o fluxo)
      update public.vaga set
        profissional_titular_id = v_titular,
        profissional_ocupante_id = v_ocupante,
        nome_ocupante = v_nome,
        status = case when v_ocupante is not null then 'OCUPADA' else 'ABERTA' end,
        vaga_excedente = v_rec.vaga_excedente,
        observacao = v_rec.observacao,
        configuracao_rh_id = v_cfg,
        updated_at = now()
      where id = v_vaga_destino_id;
      v_editadas := v_editadas + 1;
    else
      -- GERA novo registro (código VAG-XXXX vem do trigger trg_generate_vaga_codigo;
      -- turma_id nulo porque a turma pertence ao ano de origem)
      insert into public.vaga (
        unidade_escolar_id, ano_letivo, configuracao_rh_id, configuracao_rh_linha_id,
        funcao, periodo, modalidade, dias_semana, cargo_id, nome_ocupante, status,
        observacao, vaga_excedente, tipo_vinculo, funcao_id,
        profissional_titular_id, profissional_ocupante_id, turma_id
      ) values (
        v_rec.unidade_escolar_id, p_ano_destino, v_cfg, v_rec.configuracao_rh_linha_id,
        v_rec.funcao, v_rec.periodo, v_rec.modalidade, v_rec.dias_semana, v_rec.cargo_id,
        v_nome, case when v_ocupante is not null then 'OCUPADA' else 'ABERTA' end,
        v_rec.observacao, v_rec.vaga_excedente, v_rec.tipo_vinculo, v_rec.funcao_id,
        v_titular, v_ocupante, null
      ) returning id into v_vaga_destino_id;
      v_criadas := v_criadas + 1;
    end if;
    v_usados := array_append(v_usados, v_vaga_destino_id);

    -- Vínculos N:N de profissionais (profissional_vagas) da vaga de origem
    v_vinculos_origem := 0;
    if v_leva then
      select count(*) into v_vinculos_origem
      from public.profissional_vagas where vaga_id = v_rec.id;
      if v_vinculos_origem > 0 then
        delete from public.profissional_vagas where vaga_id = v_vaga_destino_id;
        insert into public.profissional_vagas (profissional_id, vaga_id, titular, cargo_id)
        select profissional_id, v_vaga_destino_id, titular, cargo_id
        from public.profissional_vagas
        where vaga_id = v_rec.id;
        v_vinculos := v_vinculos + v_vinculos_origem;
      end if;
    end if;

    -- Distribuição da vaga de origem (única por ano_letivo + vaga)
    if v_leva then
      select d.profissional_id into v_prof_dist
      from public.distribuicao d
      where d.ano_letivo = p_ano_origem and d.vaga_id = v_rec.id
      limit 1;
      if v_prof_dist is not null then
        insert into public.distribuicao (identificador, ano_letivo, vaga_id, profissional_id)
        values (
          'DIS-MV-' || substr(replace(v_rec.id::text, '-', ''), 1, 12) || '-' || p_ano_destino,
          p_ano_destino, v_vaga_destino_id, v_prof_dist
        )
        on conflict (ano_letivo, vaga_id) do update
          set profissional_id = excluded.profissional_id,
              updated_at = now();
        v_dist := v_dist + 1;
      end if;
    end if;

    if v_leva and (v_titular is not null or v_ocupante is not null or v_vinculos_origem > 0) then
      v_com_prof := v_com_prof + 1;
    else
      v_sem_prof := v_sem_prof + 1;
    end if;
  end loop;

  -- Auditoria da operação (ação "Migração de Vagas", com contagens)
  insert into public.auditoria (
    entidade, acao, descricao, usuario_id, usuario_nome, usuario_email, detalhes
  ) values (
    'Vaga',
    'Migração de Vagas',
    format(
      'Migração de Vagas do Ano Letivo %s para %s: %s vaga(s) na origem — %s criada(s), %s editada(s) no destino; %s com profissionais, %s sem profissionais; %s vínculo(s) em profissional_vagas; %s distribuição(ões).',
      p_ano_origem, p_ano_destino, v_total_origem, v_criadas, v_editadas,
      v_com_prof, v_sem_prof, v_vinculos, v_dist
    ),
    null,
    v_usuario_nome,
    v_usuario_email,
    jsonb_build_object(
      'modulo', 'migracao_vagas',
      'ano_origem', p_ano_origem,
      'ano_destino', p_ano_destino,
      'total_origem', v_total_origem,
      'criadas', v_criadas,
      'editadas', v_editadas,
      'com_profissionais', v_com_prof,
      'sem_profissionais', v_sem_prof,
      'vinculos_criados', v_vinculos,
      'distribuicoes', v_dist
    )
  );

  return jsonb_build_object(
    'total_origem', v_total_origem,
    'criadas', v_criadas,
    'editadas', v_editadas,
    'com_profissionais', v_com_prof,
    'sem_profissionais', v_sem_prof,
    'vinculos_criados', v_vinculos,
    'distribuicoes', v_dist,
    'ano_origem', p_ano_origem,
    'ano_destino', p_ano_destino
  );
end;
$$;

revoke execute on function public.migrar_vagas_ano_letivo(integer, integer, text, text) from anon;
grant execute on function public.migrar_vagas_ano_letivo(integer, integer, text, text)
  to authenticated, service_role;

-- 2. Matriz de permissões: perfis Administrador e Operador
insert into public.permissoes_perfil (perfil, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
values
  ('Administrador', 'migracao_vagas', 'Migração de Vagas', true, true, true, 13),
  ('Operador', 'migracao_vagas', 'Migração de Vagas', true, true, true, 13)
on conflict (perfil, menu_key) do update
  set menu_label = excluded.menu_label,
      pode_ver = true,
      pode_editar = true,
      suporta_edicao = true;

-- 3. Liberar também para usuários já existentes (regra permanente)
insert into public.permissoes_usuario (usuario_id, menu_key, menu_label, pode_ver, pode_editar, suporta_edicao, ordem)
select u.id, 'migracao_vagas', 'Migração de Vagas', true, true, true, 13
from public.usuarios_sistema u
on conflict (usuario_id, menu_key) do nothing;
