/**
 * Serviço do módulo "Inscrição e Manifestação de Interesse na Ocupação de Funções".
 * Modelo de src/services/inscricoes-movimentacao.ts: formulário do Profissional
 * Candidato com blocos de documentos obrigatórios por processo seletivo.
 */

import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria, getUsuarioAtualParaAuditoria } from '@/services/auditoria'
import {
  derivarSituacaoEditalOcupacao,
  type EditalOcupacaoCarregado,
} from '@/services/editais-ocupacao-funcoes'
import type { Funcao } from '@/types/gestao-escolar'

export const ENTIDADE_AUDITORIA_INSCRICAO_OCUPACAO = 'Inscrição de Ocupação de Função'

export const PROCESSOS_SELETIVOS = [
  'SALA_RECURSOS_MULTIFUNCIONAIS',
  'CLASSE_ESPECIAL',
  'NAEE',
  'APOIO_PEDAGOGICO',
] as const

export type ProcessoSeletivo = (typeof PROCESSOS_SELETIVOS)[number]

export const ROTULO_PROCESSO: Record<ProcessoSeletivo, string> = {
  SALA_RECURSOS_MULTIFUNCIONAIS: 'Sala de Recursos Multifuncionais',
  CLASSE_ESPECIAL: 'Classe Especial',
  NAEE: 'NAEE',
  APOIO_PEDAGOGICO: 'Apoio Pedagógico',
}

export const PROCESSOS_EDUCACAO_ESPECIAL: ProcessoSeletivo[] = [
  'SALA_RECURSOS_MULTIFUNCIONAIS',
  'CLASSE_ESPECIAL',
  'NAEE',
]

export type TipoAnexoOcupacao =
  | 'CERTIFICADO_FORMACAO_CONTINUADA'
  | 'CERTIFICADO_POS_EJA'
  | 'HISTORICO_ESCOLAR'
  | 'LAUDO_MEDICO'
  | 'INSPECAO_MEDICA'

export const ROTULO_ANEXO: Record<TipoAnexoOcupacao, string> = {
  CERTIFICADO_FORMACAO_CONTINUADA:
    'Certificado de Curso de Formação Continuada em Educação Especial',
  CERTIFICADO_POS_EJA:
    'Certificado de Conclusão da Pós-Graduação Lato Sensu em Educação de Jovens e Adultos',
  HISTORICO_ESCOLAR:
    'Histórico Escolar da Pós-Graduação Lato Sensu em Educação de Jovens e Adultos',
  LAUDO_MEDICO: 'Laudo Médico',
  INSPECAO_MEDICA: 'Inspeção Médica',
}

export const MINIMO_CARGA_HORARIA_POS_EJA = 360

export interface AnexoOcupacaoRegistro {
  id: string
  inscricao_id: string
  tipo: TipoAnexoOcupacao
  nome: string
  caminho: string
  tamanho_bytes: number
  created_at: string
}

export interface InscricaoOcupacaoRegistro {
  id: string
  identificador: string | null
  edital_id: string
  user_id: string
  nota_ficha_avaliacao: number | null
  faltas_injustificadas_ano: number | null
  pos_graduacao_eja: boolean
  carga_horaria_pos_eja: number | null
  instituicao_credenciada_mec: string | null
  regime_adaptacao: boolean
  status: string
  created_at: string
  updated_at: string
}

export interface InscricaoOcupacaoCarregada extends InscricaoOcupacaoRegistro {
  processos: ProcessoSeletivo[]
  funcoes: Funcao[]
  anexos: AnexoOcupacaoRegistro[]
  edital_titulo?: string
  edital_identificador?: string | null
}

export interface DocumentoAnexoInput {
  tipo: TipoAnexoOcupacao
  nome: string
  arquivo: File
}

export interface SalvarInscricaoOcupacaoInput {
  edital_id: string
  funcao_ids: string[]
  processos: ProcessoSeletivo[]
  nota_ficha_avaliacao: number | null
  faltas_injustificadas_ano: number | null
  pos_graduacao_eja: boolean
  carga_horaria_pos_eja: number | null
  instituicao_credenciada_mec: string | null
  regime_adaptacao: boolean
  documentos: DocumentoAnexoInput[]
  status?: string
}

const BUCKET = 'inscricoes-ocupacao-funcoes'

/** Documentos obrigatórios a partir dos processos selecionados. */
export const documentosObrigatorios = (
  processos: ProcessoSeletivo[],
  regimeAdaptacao: boolean,
): TipoAnexoOcupacao[] => {
  const obrigatorios = new Set<TipoAnexoOcupacao>()

  if (processos.includes('APOIO_PEDAGOGICO')) {
    obrigatorios.add('CERTIFICADO_FORMACAO_CONTINUADA')
  }

  const temProgramaEspecial = PROCESSOS_EDUCACAO_ESPECIAL.some((p) => processos.includes(p))
  if (temProgramaEspecial) {
    obrigatorios.add('CERTIFICADO_POS_EJA')
    obrigatorios.add('HISTORICO_ESCOLAR')
  }

  if (regimeAdaptacao) {
    obrigatorios.add('LAUDO_MEDICO')
    obrigatorios.add('INSPECAO_MEDICA')
  }

  return [...obrigatorios]
}

/**
 * Validação da inscrição antes de gravar. Retorna lista de mensagens —
 * vazia quando pode gravar. Bloqueia gravação sem documento obrigatório,
 * com mensagem clara dizendo qual falta.
 */
export const validarInscricaoOcupacao = (
  input: SalvarInscricaoOcupacaoInput,
  funcoesDoEdital: Funcao[],
): string[] => {
  const erros: string[] = []

  if (!input.edital_id) erros.push('Selecione o edital de inscrição.')
  if (input.funcao_ids.length === 0) erros.push('Selecione ao menos uma função.')

  if (input.edital_id && funcoesDoEdital.length > 0) {
    const idsDoEdital = new Set(funcoesDoEdital.map((f) => f.id))
    const invalidas = input.funcao_ids.filter((id) => !idsDoEdital.has(id))
    if (invalidas.length > 0) {
      erros.push(
        'Há funções selecionadas que não pertencem ao edital selecionado. Revise a seleção.',
      )
    }
  }

  if (input.nota_ficha_avaliacao !== null && Number.isNaN(input.nota_ficha_avaliacao)) {
    erros.push('A nota da Ficha de Avaliação de Desempenho deve ser numérica.')
  }
  if (
    input.faltas_injustificadas_ano !== null &&
    (input.faltas_injustificadas_ano < 0 || !Number.isInteger(input.faltas_injustificadas_ano))
  ) {
    erros.push('O número de faltas injustificadas no ano em curso deve ser inteiro e não negativo.')
  }

  const temProcessoEspecial = PROCESSOS_EDUCACAO_ESPECIAL.some((p) => input.processos.includes(p))
  if (temProcessoEspecial && !input.pos_graduacao_eja) {
    erros.push(
      'Para os processos da Educação Especial (Sala de Recursos Multifuncionais, Classe Especial ou NAEE) é obrigatório declarar Pós-Graduação em EJA: "Sim".',
    )
  }
  if (temProcessoEspecial && input.pos_graduacao_eja) {
    if (
      input.carga_horaria_pos_eja === null ||
      input.carga_horaria_pos_eja < MINIMO_CARGA_HORARIA_POS_EJA
    ) {
      erros.push(
        `A carga horária do Certificado de Pós-Graduação Lato Sensu em EJA deve ser de no mínimo ${MINIMO_CARGA_HORARIA_POS_EJA} horas.`,
      )
    }
    if (!input.instituicao_credenciada_mec || !input.instituicao_credenciada_mec.trim()) {
      erros.push('Informe a instituição credenciada no MEC da Pós-Graduação em EJA.')
    }
  }

  // Documentos obrigatórios (bloqueia gravação sem o documento, dizendo qual falta)
  const tiposObrigatorios = documentosObrigatorios(input.processos, input.regime_adaptacao)
  for (const tipo of tiposObrigatorios) {
    const tem = input.documentos.some((d) => d.tipo === tipo && d.arquivo.size > 0)
    if (!tem) {
      erros.push(`Anexo obrigatório não informado: "${ROTULO_ANEXO[tipo]}".`)
    }
  }

  return erros
}

/**
 * Revalida a janela de inscrições no banco, na hora da gravação (não confia
 * nas datas vindas do formulário — recarrega o edital pelo banco). Lança erro
 * com o período formatado quando a inscrição está fora da janela.
 */
export const validarJanelaInscricaoOcupacao = async (editalId: string): Promise<void> => {
  if (!editalId) return

  const { data, error } = await supabase
    .from('editais_ocupacao_funcoes')
    .select('data_inicio_inscricao, data_termino_inscricao')
    .eq('id', editalId)
    .maybeSingle()

  if (error) throw new Error(`Erro ao validar o período de inscrições do edital: ${error.message}`)
  if (!data) throw new Error('Edital de inscrição não encontrado. Revise a seleção.')

  const situacao = derivarSituacaoEditalOcupacao(
    data.data_inicio_inscricao,
    data.data_termino_inscricao,
  )
  if (situacao !== 'ABERTO') {
    const formatar = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
    throw new Error(
      `As inscrições deste edital não estão abertas. Período de inscrições: ${formatar(
        data.data_inicio_inscricao,
      )} a ${formatar(data.data_termino_inscricao)}.`,
    )
  }
}

const garantirBucket = async (): Promise<void> => {
  const { data: buckets } = await supabase.storage.listBuckets()
  if (!buckets?.some((b) => b.name === BUCKET)) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: false })
    if (error && !error.message.includes('already exists')) {
      throw new Error(`Erro ao criar bucket de anexos: ${error.message}`)
    }
  }
}

const uploadAnexo = async (
  inscricaoId: string,
  doc: DocumentoAnexoInput,
  userId: string,
): Promise<AnexoOcupacaoRegistro> => {
  const ext = doc.arquivo.name.includes('.') ? doc.arquivo.name.split('.').pop() : 'pdf'
  const caminho = `${userId}/${inscricaoId}/${doc.tipo}.${ext}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(caminho, doc.arquivo, { upsert: true })
  if (error) throw new Error(`Erro ao enviar o anexo "${ROTULO_ANEXO[doc.tipo]}": ${error.message}`)

  const { data, error: errorDb } = await supabase
    .from('inscricoes_ocupacao_anexos')
    .upsert(
      {
        inscricao_id: inscricaoId,
        tipo: doc.tipo,
        nome: doc.nome,
        caminho,
        tamanho_bytes: doc.arquivo.size,
      },
      { onConflict: 'inscricao_id,tipo' },
    )
    .select()
    .single()
  if (errorDb)
    throw new Error(`Erro ao registrar o anexo "${ROTULO_ANEXO[doc.tipo]}": ${errorDb.message}`)
  return data as AnexoOcupacaoRegistro
}

/** Grava a inscrição: registro principal + processos + funções + anexos. */
export const gravarInscricaoOcupacao = async (
  input: SalvarInscricaoOcupacaoInput,
  funcoesDoEdital: Funcao[],
): Promise<InscricaoOcupacaoCarregada> => {
  const erros = validarInscricaoOcupacao(input, funcoesDoEdital)
  if (erros.length > 0) throw new Error(erros.join(' '))

  // Janela de inscrições revalidada no banco ANTES de qualquer escrita:
  // nada é gravado (inscrição, anexos, auditoria) quando está fechada.
  await validarJanelaInscricaoOcupacao(input.edital_id)

  const usuario = await getUsuarioAtualParaAuditoria()

  const payload = {
    edital_id: input.edital_id,
    user_id: usuario.id,
    nota_ficha_avaliacao: input.nota_ficha_avaliacao,
    faltas_injustificadas_ano: input.faltas_injustificadas_ano,
    pos_graduacao_eja: input.pos_graduacao_eja,
    carga_horaria_pos_eja: input.carga_horaria_pos_eja,
    instituicao_credenciada_mec: input.instituicao_credenciada_mec?.trim() || null,
    regime_adaptacao: input.regime_adaptacao,
    status: input.status ?? 'ATIVA',
  }

  // upsert: uma inscrição por (edital, usuário)
  const { data: inscricao, error } = await supabase
    .from('inscricoes_ocupacao_funcoes')
    .upsert(payload, { onConflict: 'edital_id,user_id' })
    .select()
    .single()
  if (error) throw new Error(`Erro ao gravar inscrição: ${error.message}`)

  const inscricaoId = inscricao.id

  // Processos seletivos
  await supabase.from('inscricoes_ocupacao_processos').delete().eq('inscricao_id', inscricaoId)
  if (input.processos.length > 0) {
    const { error: errorProc } = await supabase
      .from('inscricoes_ocupacao_processos')
      .insert(input.processos.map((p) => ({ inscricao_id: inscricaoId, processo: p })))
    if (errorProc) throw new Error(`Erro ao gravar processos seletivos: ${errorProc.message}`)
  }

  // Funções escolhidas
  await supabase
    .from('inscricoes_ocupacao_funcoes_escolhidas')
    .delete()
    .eq('inscricao_id', inscricaoId)
  if (input.funcao_ids.length > 0) {
    const { error: errorFuncoes } = await supabase
      .from('inscricoes_ocupacao_funcoes_escolhidas')
      .insert(input.funcao_ids.map((funcao_id) => ({ inscricao_id: inscricaoId, funcao_id })))
    if (errorFuncoes) throw new Error(`Erro ao gravar funções escolhidas: ${errorFuncoes.message}`)
  }

  // Anexos
  await garantirBucket()
  for (const doc of input.documentos) {
    await uploadAnexo(inscricaoId, doc, inscricao.user_id)
  }

  await registrarAuditoria({
    entidade: ENTIDADE_AUDITORIA_INSCRICAO_OCUPACAO,
    registro_codigo: inscricao.identificador ?? null,
    acao: 'Criação',
    descricao: `Inscrição ${inscricao.identificador ?? ''} no edital gravada`.trim(),
    usuario_id: usuario?.id,
    usuario_nome: usuario?.nome,
  })

  const carregada = await getInscricaoOcupacaoPorId(inscricaoId)
  if (!carregada) throw new Error('Inscrição não encontrada após gravação.')
  return carregada
}

/** Cancela a inscrição (auditoria "cancelar"). */
export const cancelarInscricaoOcupacao = async (
  inscricao: InscricaoOcupacaoCarregada,
): Promise<void> => {
  const { error } = await supabase
    .from('inscricoes_ocupacao_funcoes')
    .update({ status: 'CANCELADA' })
    .eq('id', inscricao.id)
  if (error) throw new Error(`Erro ao cancelar inscrição: ${error.message}`)

  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    entidade: ENTIDADE_AUDITORIA_INSCRICAO_OCUPACAO,
    registro_codigo: inscricao.identificador ?? null,
    acao: 'Cancelamento',
    descricao: `Inscrição ${inscricao.identificador ?? ''} cancelada`.trim(),
    usuario_id: usuario?.id,
    usuario_nome: usuario?.nome,
  })
}

/** Lista as inscrições do usuário logado (ou todas para o admin). */
export const getMinhasInscricoesOcupacao = async (): Promise<InscricaoOcupacaoCarregada[]> => {
  const { data, error } = await supabase
    .from('inscricoes_ocupacao_funcoes')
    .select(
      `*,
       editais_ocupacao_funcoes (identificador, titulo),
       inscricoes_ocupacao_processos (processo),
       inscricoes_ocupacao_funcoes_escolhidas (funcoes:funcao_id (*)),
       inscricoes_ocupacao_anexos (*)`,
    )
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Erro ao carregar inscrições: ${error.message}`)

  return (data ?? []).map((row) => {
    const r = row as unknown as {
      editais_ocupacao_funcoes:
        | { identificador: string; titulo: string }
        | { identificador: string; titulo: string }[]
        | null
      inscricoes_ocupacao_processos: { processo: ProcessoSeletivo }[]
      inscricoes_ocupacao_funcoes_escolhidas: { funcoes: Funcao | Funcao[] }[]
      inscricoes_ocupacao_anexos: AnexoOcupacaoRegistro[]
    }
    const edital = Array.isArray(r.editais_ocupacao_funcoes)
      ? r.editais_ocupacao_funcoes[0]
      : r.editais_ocupacao_funcoes
    const funcoes: Funcao[] = []
    for (const v of r.inscricoes_ocupacao_funcoes_escolhidas ?? []) {
      if (Array.isArray(v.funcoes)) funcoes.push(...v.funcoes)
      else if (v.funcoes) funcoes.push(v.funcoes)
    }
    return {
      ...(row as InscricaoOcupacaoRegistro),
      processos: (r.inscricoes_ocupacao_processos ?? []).map((p) => p.processo),
      funcoes,
      anexos: r.inscricoes_ocupacao_anexos ?? [],
      edital_titulo: edital?.titulo,
      edital_identificador: edital?.identificador ?? null,
    }
  })
}

/** Carrega uma inscrição pelo id. */
export const getInscricaoOcupacaoPorId = async (
  id: string,
): Promise<InscricaoOcupacaoCarregada | null> => {
  const { data, error } = await supabase
    .from('inscricoes_ocupacao_funcoes')
    .select(
      `*,
       editais_ocupacao_funcoes (identificador, titulo),
       inscricoes_ocupacao_processos (processo),
       inscricoes_ocupacao_funcoes_escolhidas (funcoes:funcao_id (*)),
       inscricoes_ocupacao_anexos (*)`,
    )
    .eq('id', id)
    .maybeSingle()

  if (error) throw new Error(`Erro ao carregar inscrição: ${error.message}`)
  if (!data) return null

  const lista = await getMinhasInscricoesOcupacao()
  return lista.find((i) => i.id === id) ?? null
}

export { documentosObrigatorios as calcularDocumentosObrigatorios }
