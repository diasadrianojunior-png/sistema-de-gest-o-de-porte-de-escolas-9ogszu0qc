import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria } from './auditoria'

// ===== Etapa 1 do fluxo de inscrição: "Atualização dos Meus Dados" =====
// O candidato logado (vínculo por E-MAIL: conta auth ↔ profissionais.email_profissional)
// vê e atualiza SOMENTE os próprios dados do ano letivo (ano do edital − 1):
// o registro do Profissional e a vaga por ele ocupada. Se inexistirem, são criados
// no momento da gravação. Nenhuma listagem de outros profissionais é acessível aqui.

export type OrigemProfissionalAutoatendimento = 'EXISTENTE' | 'NOVO'

export type VagaOcupadaAutoatendimento = {
  id: string
  codigo: string | null
  funcao: string | null
  status: string | null
  unidade_escolar_id: string | null
  unidade_nome: string | null
  cargo_id: string | null
  turma_id: string | null
  turma_nome: string | null
  periodo: string | null
}

export type MeusDadosProfissional = {
  profissional: {
    id: string
    codigo: string | null
    nome: string
    cpf: string | null
    data_nascimento: string | null
    genero_id: string | null
    etnia_id: string | null
    estado_civil_id: string | null
    fone_residencial: string | null
    fone_celular: string | null
    fone_recados: string | null
    email_profissional: string | null
    matriculas_admissoes: { matricula: string; data_admissao: string | null }[]
    status_profissional: string | null
    classificacao_concurso: string | null
    periodo_fixacao: string | null
  } | null
  vaga: VagaOcupadaAutoatendimento | null
  origem: OrigemProfissionalAutoatendimento
}

export type SalvarMeusDadosInput = {
  nome: string
  cpf: string
  data_nascimento: string | null
  genero_id: string | null
  etnia_id: string | null
  estado_civil_id: string | null
  fone_residencial: string | null
  fone_celular: string | null
  fone_recados: string | null
  matricula: string
  data_admissao: string | null
  status_profissional: string
  classificacao_concurso: string | null
  vaga_unidade_escolar_id: string
  vaga_cargo_id: string
  vaga_turma_id: string | null
  vaga_periodo: string | null
}

export type ResultadoSalvarMeusDados = {
  profissional_id: string
  profissional_codigo: string | null
  profissional_nome: string
  vaga_id: string | null
  vaga_codigo: string | null
  profissional_criado: boolean
  vaga_criada: boolean
  vaga_atualizada: boolean
}

const ERRO_SESSAO = 'Sessão expirada: faça login novamente para atualizar seus dados.'
const ERRO_SEM_EMAIL =
  'Não foi possível identificar seu e-mail institucional. Seu acesso precisa estar vinculado a um e-mail válido.'

export function erroMensagem(err: unknown, fallback: string): string {
  const e = err as { message?: string; details?: string; hint?: string } | null
  if (e && typeof e.message === 'string' && e.message.trim()) return e.message
  if (e && typeof e.details === 'string' && e.details.trim()) return e.details
  return fallback
}

/**
 * Localiza o profissional da conta logada pelo E-MAIL institucional (sem RLS de
 * unidade — o candidato pode não ter vínculo de unidade; vê apenas o próprio).
 * A RPC restringe a leitura ao e-mail do JWT. Retorna null quando nenhum
 * profissional tem esse e-mail (formulário abre vazio para criação).
 */
export async function getMeuProfissional(
  anoLetivoAlvo: number,
): Promise<MeusDadosProfissional | null> {
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) throw new Error(ERRO_SESSAO)
  const email = (userData.user.email || '').trim().toLowerCase()
  if (!email) throw new Error(ERRO_SEM_EMAIL)

  const { data, error } = await supabase.rpc('obter_meus_dados_profissional', {
    p_email: email,
    p_ano_letivo: anoLetivoAlvo,
  })
  if (error) throw new Error(erroMensagem(error, 'Erro ao carregar seus dados.'))

  const row = data as {
    profissional: Record<string, unknown> | null
    vaga: Record<string, unknown> | null
  } | null

  const p = row?.profissional
  if (!p) return null

  const v = row?.vaga
  return {
    profissional: {
      id: String(p.id),
      codigo: (p.codigo as string) ?? null,
      nome: (p.nome as string) ?? '',
      cpf: (p.cpf as string) ?? null,
      data_nascimento: (p.data_nascimento as string) ?? null,
      genero_id: (p.genero_id as string) ?? null,
      etnia_id: (p.etnia_id as string) ?? null,
      estado_civil_id: (p.estado_civil_id as string) ?? null,
      fone_residencial: (p.fone_residencial as string) ?? null,
      fone_celular: (p.fone_celular as string) ?? null,
      fone_recados: (p.fone_recados as string) ?? null,
      email_profissional: ((p.email_profissional as string) ?? email) || null,
      matriculas_admissoes: Array.isArray(p.matriculas_admissoes)
        ? (p.matriculas_admissoes as { matricula: string; data_admissao: string | null }[])
        : [],
      status_profissional: (p.status_profissional as string) ?? null,
      classificacao_concurso: (p.classificacao_concurso as string) ?? null,
      periodo_fixacao: (p.periodo_fixacao as string) ?? null,
    },
    vaga: v
      ? {
          id: String(v.id),
          codigo: (v.codigo as string) ?? null,
          funcao: (v.funcao as string) ?? null,
          status: (v.status as string) ?? null,
          unidade_escolar_id: (v.unidade_escolar_id as string) ?? null,
          unidade_nome: ((v.unidade_nome as string) ?? null) || null,
          cargo_id: (v.cargo_id as string) ?? null,
          turma_id: (v.turma_id as string) ?? null,
          turma_nome: ((v.turma_nome as string) ?? null) || null,
          periodo: (v.periodo as string) ?? null,
        }
      : null,
    origem: 'EXISTENTE',
  }
}

/**
 * Grava a Etapa 1 via RPC `salvar_meus_dados_profissional` (SECURITY DEFINER):
 * atualiza o profissional (sempre o do e-mail logado), cria o profissional se o
 * e-mail não casar com nenhum, e cria/atualiza a vaga ocupada no ano (edital − 1)
 * sem duplicar. Auditoria de autoatendimento com registro_codigo (PRO-XXXX e código
 * da vaga). Recusa e-mail divergente da conta logada (validação na RPC).
 */
export async function salvarMeusDados(
  anoLetivoAlvo: number,
  input: SalvarMeusDadosInput,
): Promise<ResultadoSalvarMeusDados> {
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr || !userData?.user) throw new Error(ERRO_SESSAO)
  const email = (userData.user.email || '').trim().toLowerCase()
  if (!email) throw new Error(ERRO_SEM_EMAIL)

  const { data, error } = await supabase.rpc('salvar_meus_dados_profissional', {
    p_email: email,
    p_ano_letivo: anoLetivoAlvo,
    p_nome: input.nome.trim(),
    p_cpf: (input.cpf || '').replace(/\D/g, ''),
    p_data_nascimento: input.data_nascimento || null,
    p_genero_id: input.genero_id || null,
    p_etnia_id: input.etnia_id || null,
    p_estado_civil_id: input.estado_civil_id || null,
    p_fone_residencial: input.fone_residencial || null,
    p_fone_celular: input.fone_celular || null,
    p_fone_recados: input.fone_recados || null,
    p_codigo_sama: null,
    p_matricula: (input.matricula || '').trim(),
    p_data_admissao: input.data_admissao || null,
    p_status_profissional: input.status_profissional,
    p_classificacao_concurso: input.classificacao_concurso?.trim() || null,
    p_vaga_unidade_escolar_id: input.vaga_unidade_escolar_id,
    p_vaga_cargo_id: input.vaga_cargo_id,
    p_vaga_turma_id: input.vaga_turma_id || null,
    p_vaga_periodo: input.vaga_periodo || null,
  })

  if (error) {
    throw new Error(
      erroMensagem(error, 'Erro ao salvar seus dados. Verifique as informações e tente novamente.'),
    )
  }

  const r = data as ResultadoSalvarMeusDados

  await registrarAuditoria({
    entidade: 'Inscrição Ocupação de Funções',
    acao: r.profissional_criado ? 'Criação (Autoatendimento)' : 'Edição (Autoatendimento)',
    registro_codigo: r.profissional_codigo || null,
    descricao: [
      `Etapa 1 da Inscrição — Atualização dos Meus Dados (autoatendimento do candidato, ano letivo ${anoLetivoAlvo}).`,
      `Profissional "${r.profissional_nome}" (${r.profissional_codigo || 'sem código'}) ${r.profissional_criado ? 'CRIADO' : 'atualizado'} pelo próprio titular.`,
      r.vaga_id
        ? `Vaga "${r.vaga_codigo || 'sem código'}" ${r.vaga_criada ? 'CRIADA' : 'atualizada'} no ano letivo ${anoLetivoAlvo} com o profissional como ocupante.`
        : 'Nenhuma vaga ocupada registrada.',
    ].join(' '),
    detalhes: {
      tipo_evento: 'autoatendimento_inscricao_ocupacao',
      fluxo: 'inscricao_ocupacao_funcoes',
      ano_letivo: anoLetivoAlvo,
      profissional_id: r.profissional_id,
      profissional_codigo: r.profissional_codigo,
      profissional_criado: r.profissional_criado,
      vaga_id: r.vaga_id,
      vaga_codigo: r.vaga_codigo,
      vaga_criada: r.vaga_criada,
      vaga_atualizada: r.vaga_atualizada,
    },
  })

  return r
}
