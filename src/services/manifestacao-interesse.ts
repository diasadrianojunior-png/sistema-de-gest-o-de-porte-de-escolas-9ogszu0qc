/**
 * Serviço do módulo "Manifestação de Interesse" (grupo Processamento).
 *
 * Regras do negócio:
 * - O cargo do profissional NÃO está em `profissionais` (não existe coluna cargo):
 *   vem de `profissional_vagas` (coluna cargo_id), e o profissional é vinculado ao
 *   usuário logado por `profissionais.email_profissional` = e-mail do usuário.
 * - Editais elegíveis = editais em que o usuário está inscrito (tabela
 *   inscricoes_movimentacao, por user_id) E cujo período de inscrição está ABERTO
 *   na data do sistema: entre início/término da Educação Especial OU da Geral.
 * - O usuário escolhe ATÉ 3 vagas ABERTAS do seu cargo com prioridade 1/2/3.
 * - Salvamento = delete das escolhas antigas + insert das novas, em transação
 *   lógica: se o insert falha, refaz o delete original (rollback manual).
 * - Unicidade garantida pelo banco: unique (usuario, edital, vaga) e unique
 *   (usuario, edital, prioridade) — conflitos viram mensagens amigáveis.
 * - Auditoria: Criação/Edição/Exclusão na entidade 'Manifestação de Interesse'.
 */

import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria } from '@/services/auditoria'
import type { EditalMovimentacao } from '@/types/gestao-escolar'

export const MAX_VAGAS_MANIFESTACAO = 3
export const PRIORIDADES_VALIDAS = [1, 2, 3] as const
export type PrioridadeManifestacao = 1 | 2 | 3

export const ERRO_VAGA_DUPLICADA = 'Você já manifestou interesse nesta vaga neste edital.'
export const ERRO_PRIORIDADE_DUPLICADA =
  'Outra vaga da sua lista já está com esta prioridade. Escolha prioridades diferentes.'

export interface EditalElegivelManifestacao {
  edital: EditalMovimentacao
  fase: 'educacao_especial' | 'geral'
}

export interface VagaOpcaoManifestacao {
  id: string
  codigo: string | null
  funcao: string | null
  unidade_nome: string | null
  periodo: string | null
  modalidade: string | null
}

export interface CargoProfissionalInfo {
  profissional_id: string
  cargo_id: string
  cargo_nome: string | null
  periodo_fixacao: string | null
}

export interface EscolhaManifestacao {
  vaga_id: string
  prioridade: PrioridadeManifestacao
}

export interface ManifestacaoInteresse {
  id: string
  identificador: string | null
  edital_id: string
  vaga_id: string
  prioridade: number
  created_at: string
}

export interface ResultadoSalvamentoManifestacao {
  identificador: string | null
  salvas: number
  editou: boolean
}

interface InscricaoComEdital {
  edital_id: string
  edital?: Pick<
    EditalMovimentacao,
    | 'id'
    | 'identificador'
    | 'ano_letivo'
    | 'numero_edital'
    | 'data_inicio_inscricao_educacao_especial'
    | 'data_termino_inscricao_educacao_especial'
    | 'data_inicio_inscricao_geral'
    | 'data_termino_inscricao_geral'
  > | null
}

interface ProfissionalVagaRow {
  profissional_id: string
  cargo_id: string
  cargos?: { nome?: string | null; codigo?: string | null } | null
}

interface VagaRow {
  id: string
  codigo?: string | null
  funcao?: string | null
  periodo?: string | null
  modalidade?: string | null
  unidades_escolares?: { nome?: string | null } | null
}

const hojeISO = (): string => new Date().toISOString().slice(0, 10)

const entreDatas = (
  valor: string | null | undefined,
  inicio: string | null | undefined,
  fim: string | null | undefined,
): boolean => {
  if (!valor || !inicio || !fim) return false
  return valor >= inicio && valor <= fim
}

const mensagemErro = (e: unknown, padrao: string): string =>
  e instanceof Error && e.message ? e.message : padrao

/**
 * A data de hoje está dentro do período de inscrição do edital?
 * Aberto se estiver no intervalo Educação Especial OU no intervalo Geral.
 */
const editalComPeriodoAberto = (
  edital: EditalMovimentacao,
): EditalElegivelManifestacao['fase'] | null => {
  const hoje = hojeISO()
  if (
    entreDatas(
      hoje,
      edital.data_inicio_inscricao_educacao_especial,
      edital.data_termino_inscricao_educacao_especial,
    )
  ) {
    return 'educacao_especial'
  }
  if (entreDatas(hoje, edital.data_inicio_inscricao_geral, edital.data_termino_inscricao_geral)) {
    return 'geral'
  }
  return null
}

/**
 * Editais elegíveis: em que o usuário está INSCRITO (inscricoes_movimentacao por
 * user_id) e com período de inscrição aberto na data do sistema.
 */
export async function listarEditaisElegiveis(): Promise<EditalElegivelManifestacao[]> {
  const { data: sessao, error: erroSessao } = await supabase.auth.getSession()
  if (erroSessao) throw new Error('Sessão não encontrada. Faça login novamente.')
  const userId = sessao.session?.user?.id
  if (!userId) throw new Error('Sessão não encontrada. Faça login novamente.')

  const { data: inscricoes, error } = await supabase
    .from('inscricoes_movimentacao')
    .select(
      `edital_id,
       edital:editais_movimentacao!inner(
         id, identificador, ano_letivo, numero_edital,
         data_inicio_inscricao_educacao_especial, data_termino_inscricao_educacao_especial,
         data_inicio_inscricao_geral, data_termino_inscricao_geral
       )`,
    )
    .eq('user_id', userId)

  if (error)
    throw new Error('Não foi possível carregar suas inscrições em editais: ' + error.message)

  const elegiveis: EditalElegivelManifestacao[] = []
  const vistos = new Set<string>()
  for (const inscricao of (inscricoes ?? []) as unknown as InscricaoComEdital[]) {
    const editalBruto = inscricao.edital
    if (!editalBruto || vistos.has(editalBruto.id)) continue
    const edital: EditalMovimentacao = {
      ...editalBruto,
      cargos: undefined,
    }
    const fase = editalComPeriodoAberto(edital)
    if (fase) {
      vistos.add(edital.id)
      elegiveis.push({ edital, fase })
    }
  }
  return elegiveis
}

/**
 * Cargo do profissional vinculado ao usuário logado. O vínculo é por e-mail
 * (profissionais.email_profissional = e-mail do usuário) e o cargo vem de
 * profissional_vagas.cargo_id (profissionais NÃO tem coluna cargo).
 * Traz também o 'periodo_fixacao' do profissional, usado como critério de
 * seleção das vagas (vaga.periodo === profissional.periodo_fixacao).
 */
export async function getCargoDoProfissionalLogado(): Promise<CargoProfissionalInfo | null> {
  const { data: sessao, error: erroSessao } = await supabase.auth.getSession()
  if (erroSessao) throw new Error('Sessão não encontrada. Faça login novamente.')
  const email = sessao.session?.user?.email?.trim().toLowerCase()
  if (!email) throw new Error('O usuário autenticado não possui e-mail cadastrado.')

  const { data: profissional, error: erroProf } = await supabase
    .from('profissionais')
    .select('id, periodo_fixacao')
    .eq('email_profissional', email)
    .maybeSingle()
  if (erroProf)
    throw new Error('Não foi possível localizar seu cadastro de profissional: ' + erroProf.message)
  if (!profissional) return null

  const periodoFixacao =
    ((profissional as unknown as { periodo_fixacao?: string | null }).periodo_fixacao ?? null) ===
    null
      ? null
      : String((profissional as unknown as { periodo_fixacao?: string | null }).periodo_fixacao)

  const { data: pv, error: erroPv } = await supabase
    .from('profissional_vagas')
    .select(
      'profissional_id, cargo_id, cargo:cargos!profissional_vagas_cargo_id_fkey(nome, codigo)',
    )
    .eq('profissional_id', profissional.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (erroPv)
    throw new Error('Não foi possível identificar o cargo do profissional: ' + erroPv.message)
  if (!pv) return null

  const cargoRow = (pv as unknown as ProfissionalVagaRow).cargos
  return {
    profissional_id: (pv as unknown as ProfissionalVagaRow).profissional_id,
    cargo_id: (pv as unknown as ProfissionalVagaRow).cargo_id,
    cargo_nome: cargoRow?.nome ?? cargoRow?.codigo ?? null,
    periodo_fixacao: periodoFixacao,
  }
}

/**
 * Normaliza um período para comparação: minúsculas, sem espaços nas pontas e
 * sem acentos — evita excluir vagas por diferença de formatação ("MANHÃ" ×
 * "Manhã").
 */
export const normalizarPeriodo = (valor: string | null | undefined): string =>
  (valor ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

/** Vagas com status ABERTA do cargo informado (tabela vaga) E cujo 'periodo'
 * é igual ao 'periodo_fixacao' do profissional (comparação insensível a
 * caixa/espaços/acentos). Sem período de fixação cadastrado, nenhuma vaga é
 * oferecida — o critério do edital não pode ser aplicado. */
export async function listarVagasAbertasDoCargo(
  cargoId: string,
  periodoFixacao: string | null | undefined,
): Promise<VagaOpcaoManifestacao[]> {
  const periodoAlvo = normalizarPeriodo(periodoFixacao)
  if (!periodoAlvo) return []

  const { data, error } = await supabase
    .from('vaga')
    .select(
      `id, codigo, funcao, periodo, modalidade,
       unidade:unidades_escolares!vaga_unidade_escolar_id_fkey(nome)`,
    )
    .eq('cargo_id', cargoId)
    .eq('status', 'ABERTA')
    .order('codigo', { ascending: true })

  if (error)
    throw new Error('Não foi possível carregar as vagas abertas do seu cargo: ' + error.message)

  return ((data ?? []) as unknown as VagaRow[])
    .filter((v) => normalizarPeriodo(v.periodo) === periodoAlvo)
    .map((v) => ({
      id: v.id,
      codigo: v.codigo ?? null,
      funcao: v.funcao ?? null,
      unidade_nome: v.unidades_escolares?.nome ?? null,
      periodo: v.periodo ?? null,
      modalidade: v.modalidade ?? null,
    }))
}

/** Manifestação existente do usuário logado + edital (carrega pré-preenchido). */
export async function getManifestacaoExistente(editalId: string): Promise<ManifestacaoInteresse[]> {
  const { data: sessao, error: erroSessao } = await supabase.auth.getSession()
  if (erroSessao) throw new Error('Sessão não encontrada. Faça login novamente.')
  const userId = sessao.session?.user?.id
  if (!userId) throw new Error('Sessão não encontrada. Faça login novamente.')

  const { data, error } = await supabase
    .from('manifestacao_interesse')
    .select('id, identificador, edital_id, vaga_id, prioridade, created_at')
    .eq('usuario_id', userId)
    .eq('edital_id', editalId)
    .order('prioridade', { ascending: true })

  if (error)
    throw new Error('Não foi possível carregar sua manifestação existente: ' + error.message)
  return (data ?? []) as ManifestacaoInteresse[]
}

/** Mensagem amigável para conflito de unicidade do banco. */
export function mensagemConflitoManifestacao(e: unknown): string | null {
  const texto = e instanceof Error ? `${e.message} ${JSON.stringify(e)}` : String(e)
  if (texto.includes('manifestacao_interesse_uma_por_vaga') || texto.includes('vaga')) {
    return ERRO_VAGA_DUPLICADA
  }
  if (texto.includes('manifestacao_interesse_prioridade_unica')) {
    return ERRO_PRIORIDADE_DUPLICADA
  }
  return null
}

/**
 * Salva (upsert lógico) as escolhas com prioridades. Apaga as escolhas antigas
 * do usuário+edital e insere as novas; se o insert falha, restaura as antigas
 * (rollback manual). As únicas constraints do banco (uma por vaga / prioridade
 * única) ficam impossíveis de violar por construção, mas o erro, se ocorrer,
 * é traduzido para mensagem amigável.
 */
export async function salvarManifestacao(
  editalId: string,
  escolhas: EscolhaManifestacao[],
): Promise<ResultadoSalvamentoManifestacao> {
  if (escolhas.length === 0) {
    throw new Error('Escolha pelo menos uma vaga com prioridade antes de confirmar.')
  }
  if (escolhas.length > MAX_VAGAS_MANIFESTACAO) {
    throw new Error(`Você pode escolher no máximo ${MAX_VAGAS_MANIFESTACAO} vagas.`)
  }
  const prioridades = new Set(escolhas.map((e) => e.prioridade))
  if (prioridades.size !== escolhas.length) {
    throw new Error(ERRO_PRIORIDADE_DUPLICADA)
  }
  const vagas = new Set(escolhas.map((e) => e.vaga_id))
  if (vagas.size !== escolhas.length) {
    throw new Error(ERRO_VAGA_DUPLICADA)
  }

  const { data: sessao, error: erroSessao } = await supabase.auth.getSession()
  if (erroSessao) throw new Error('Sessão não encontrada. Faça login novamente.')
  const userId = sessao.session?.user?.id
  if (!userId) throw new Error('Sessão não encontrada. Faça login novamente.')

  // Manifestação anterior (para saber se é Criação ou Edição e o identificador).
  const anterior = await getManifestacaoExistente(editalId)
  const identificador = anterior[0]?.identificador ?? null
  const editou = anterior.length > 0

  // 1. Apaga as escolhas antigas
  const { error: erroDelete } = await supabase
    .from('manifestacao_interesse')
    .delete()
    .eq('usuario_id', userId)
    .eq('edital_id', editalId)
  if (erroDelete)
    throw new Error('Não foi possível atualizar sua manifestação: ' + erroDelete.message)

  // 2. Insere as novas escolhas
  const { data: inseridas, error: erroInsert } = await supabase
    .from('manifestacao_interesse')
    .insert(
      // identificador: string vazia — o trigger do banco gera o código MAN-XXXX.
      escolhas.map((e) => ({
        usuario_id: userId,
        edital_id: editalId,
        vaga_id: e.vaga_id,
        prioridade: e.prioridade,
        identificador: '',
      })),
    )
    .select('id, identificador')

  if (erroInsert) {
    // 3. Rollback manual: restaura as escolhas antigas
    if (anterior.length > 0) {
      await supabase.from('manifestacao_interesse').insert(
        anterior.map((m) => ({
          usuario_id: userId,
          edital_id: editalId,
          vaga_id: m.vaga_id,
          prioridade: m.prioridade,
          // mantém o MESMO identificador MAN-XXXX da manifestação original
          identificador: m.identificador ?? '',
        })),
      )
    }
    const msgConflito = mensagemConflitoManifestacao(erroInsert)
    throw new Error(
      msgConflito ??
        'Não foi possível salvar sua manifestação: ' +
          mensagemErro(erroInsert, 'erro desconhecido'),
    )
  }

  return {
    identificador:
      (inseridas?.[0] as { identificador?: string | null } | undefined)?.identificador ??
      identificador,
    salvas: escolhas.length,
    editou,
  }
}

/** Remove UMA escolha (usuario+edital+vaga). Retorna quantas linhas saíram. */
export async function removerEscolha(editalId: string, vagaId: string): Promise<number> {
  const { data: sessao, error: erroSessao } = await supabase.auth.getSession()
  if (erroSessao) throw new Error('Sessão não encontrada. Faça login novamente.')
  const userId = sessao.session?.user?.id
  if (!userId) throw new Error('Sessão não encontrada. Faça login novamente.')

  const { data, error } = await supabase
    .from('manifestacao_interesse')
    .delete()
    .eq('usuario_id', userId)
    .eq('edital_id', editalId)
    .eq('vaga_id', vagaId)
    .select('id')

  if (error) throw new Error('Não foi possível remover a escolha: ' + error.message)
  return data?.length ?? 0
}

/** Limpa TODAS as escolhas do usuário+edital. Retorna quantas linhas saíram. */
export async function limparManifestacao(editalId: string): Promise<number> {
  const { data: sessao, error: erroSessao } = await supabase.auth.getSession()
  if (erroSessao) throw new Error('Sessão não encontrada. Faça login novamente.')
  const userId = sessao.session?.user?.id
  if (!userId) throw new Error('Sessão não encontrada. Faça login novamente.')

  const { data, error } = await supabase
    .from('manifestacao_interesse')
    .delete()
    .eq('usuario_id', userId)
    .eq('edital_id', editalId)
    .select('id')

  if (error) throw new Error('Não foi possível limpar as escolhas: ' + error.message)
  return data?.length ?? 0
}

interface AuditoriaManifestacaoParams {
  acao: 'Criação' | 'Edição' | 'Exclusão'
  identificador: string | null
  edital: Pick<EditalMovimentacao, 'identificador' | 'numero_edital' | 'ano_letivo'>
  escolhas?: EscolhaManifestacao[]
  detalhes?: Record<string, unknown>
  descricao: string
}

/** Auditoria padrão do sistema na entidade 'Manifestação de Interesse'. */
export async function registrarAuditoriaManifestacao(
  params: AuditoriaManifestacaoParams,
): Promise<void> {
  try {
    await registrarAuditoria({
      entidade: 'Manifestação de Interesse',
      acao: params.acao,
      registro_codigo: params.identificador,
      descricao: params.descricao,
      detalhes: {
        edital_identificador: params.edital.identificador,
        numero_edital: params.edital.numero_edital,
        ano_letivo: params.edital.ano_letivo,
        vagas: params.escolhas ?? null,
        ...params.detalhes,
      },
    })
  } catch (e) {
    console.warn('Falha ao registrar auditoria da manifestação de interesse:', e)
  }
}

interface RespostaEdgeFunction {
  success?: boolean
  message?: string
  error?: string
}

/**
 * Envia o e-mail de confirmação da manifestação via edge function enviar-email
 * (ação 'manifestacao'), com o JWT da sessão — mesmo padrão de
 * inscricoes-movimentacao.ts. Nunca lança: devolve sucesso/falha para o
 * chamador registrar na auditoria e avisar o usuário.
 */
export async function enviarEmailManifestacao(payload: {
  identificador: string | null
  edital_identificador: string
  numero_edital: string
  ano_letivo: number
  vagas: Array<{ vaga_codigo: string; prioridade: number }>
}): Promise<{ sucesso: boolean; mensagem: string }> {
  try {
    const { data: sessaoData } = await supabase.auth.getSession()
    const jwt = sessaoData.session?.access_token
    if (!jwt) {
      return {
        sucesso: false,
        mensagem: 'Sessão expirada — o e-mail de confirmação não foi enviado.',
      }
    }

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
    if (!supabaseUrl) {
      return { sucesso: false, mensagem: 'Configuração do Supabase ausente — e-mail não enviado.' }
    }

    const resposta = await fetch(`${supabaseUrl}/functions/v1/enviar-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
      body: JSON.stringify({
        acao: 'manifestacao',
        identificador: payload.identificador ?? undefined,
        edital_identificador: payload.edital_identificador,
        numero_edital: payload.numero_edital,
        ano_letivo: payload.ano_letivo,
        vagas: payload.vagas,
      }),
    })

    const dados = (await resposta.json().catch(() => ({}))) as RespostaEdgeFunction
    if (!resposta.ok || !dados.success) {
      return {
        sucesso: false,
        mensagem:
          dados.error ??
          `O e-mail de confirmação não pôde ser enviado (HTTP ${resposta.status}). Sua manifestação permanece salva.`,
      }
    }
    return { sucesso: true, mensagem: dados.message ?? 'E-mail de confirmação enviado.' }
  } catch (e) {
    return {
      sucesso: false,
      mensagem:
        mensagemErro(e, 'Falha inesperada no envio do e-mail.') +
        ' Sua manifestação permanece salva.',
    }
  }
}
