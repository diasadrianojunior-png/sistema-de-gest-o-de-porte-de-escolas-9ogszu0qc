// Módulo "Gestão de Inscritos por Edital" — operações de Operador/Administrador
// sobre as inscrições do módulo "Inscrição e Manifestação de Interesse na
// Ocupação de Funções". Não cria registros: apenas edita e exclui logicamente.
import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria, getUsuarioAtualParaAuditoria } from '@/services/auditoria'
import { getPermissoesUsuario } from '@/services/permissoes'
import type { SistemaMenuKey } from '@/types/gestao-escolar'

export const MENU_KEY_GESTAO_INSCRITOS: SistemaMenuKey = 'gestao_inscritos_edital'
export const ENTIDADE_AUDITORIA_GESTAO_INSCRITOS = 'Gestão de Inscritos por Edital'
export const ENTIDADE_AUDITORIA_INSCRICAO_OCUPACAO = 'Inscrição de Ocupação de Função'

export const PROCESSOS_OCUPACAO = [
  'SALA_RECURSOS_MULTIFUNCIONAIS',
  'CLASSE_ESPECIAL',
  'NAEE',
  'APOIO_PEDAGOGICO',
] as const

export type ProcessoOcupacaoValor = (typeof PROCESSOS_OCUPACAO)[number]

export const ROTULOS_PROCESSO_OCUPACAO: Record<string, string> = {
  SALA_RECURSOS_MULTIFUNCIONAIS: 'Salas de Recursos Multifuncionais',
  CLASSE_ESPECIAL: 'Classe Especial',
  NAEE: 'NAEE',
  APOIO_PEDAGOGICO: 'Apoio Pedagógico',
}

export const ROTULOS_ANEXO_OCUPACAO: Record<string, string> = {
  CERTIFICADO_FORMACAO_CONTINUADA: 'Certificado de Formação Continuada',
  CERTIFICADO_POS_EJA: 'Certificado de Pós-Graduação em EJA',
  HISTORICO_ESCOLAR: 'Histórico Escolar',
  LAUDO_MEDICO: 'Laudo Médico',
  INSPECAO_MEDICA: 'Inspeção Médica',
}

const BUCKET_ANEXOS_OCUPACAO = 'inscricoes-ocupacao-funcoes'

export interface AnexoGestaoInscricao {
  id: string
  tipo: string
  nome: string
  caminho: string
  tamanho_bytes: number
}

export interface InscricaoGestaoRow {
  id: string
  identificador: string
  edital_id: string
  edital_identificador: string | null
  edital_titulo: string
  user_id: string
  email: string | null
  nome: string | null
  nota_ficha_avaliacao: number | null
  faltas_injustificadas_ano: number | null
  pos_graduacao_eja: boolean
  carga_horaria_pos_eja: number | null
  instituicao_credenciada_mec: string | null
  regime_adaptacao: boolean
  status: string
  data_inscricao: string
  processos: string[] | null
  funcoes_escolhidas: string[] | null
  funcoes_escolhidas_ids: string[] | null
  justificativa_exclusao: string | null
}

export interface FuncaoVinculadaEdital {
  id: string
  nome: string
}

export interface DadosEdicaoInscricao {
  nota_ficha_avaliacao: number | null
  faltas_injustificadas_ano: number | null
  pos_graduacao_eja: boolean
  carga_horaria_pos_eja: number | null
  instituicao_credenciada_mec: string | null
  regime_adaptacao: boolean
  processoValores: string[]
  funcaoIds: string[]
}

export interface SalvarEdicaoInscricaoInput extends DadosEdicaoInscricao {
  id: string
  identificador: string
  dadosAntes: Record<string, unknown>
  dadosDepois: Record<string, unknown>
}

/** Lista TODAS as inscrições (de todos os candidatos) via RPC security definer. */
export async function listarTodasInscricoesGestao(): Promise<InscricaoGestaoRow[]> {
  const { data, error } = await supabase.rpc('listar_inscricoes_ocupacao_gestao')
  if (error) {
    throw new Error('Erro ao carregar inscrições: ' + error.message)
  }
  return (data ?? []) as InscricaoGestaoRow[]
}

/** Funções vinculadas ao edital (opções compatíveis para escolha do candidato). */
export async function listarFuncoesDoEdital(editalId: string): Promise<FuncaoVinculadaEdital[]> {
  const { data, error } = await supabase
    .from('editais_ocupacao_funcoes_vinculos')
    .select('funcoes:funcao_id(id, nome)')
    .eq('edital_id', editalId)
    .order('funcoes(nome)')
  if (error) {
    throw new Error('Erro ao carregar funções do edital: ' + error.message)
  }
  return ((data ?? []) as Array<{ funcoes: FuncaoVinculadaEdital | null }>)
    .map((l) => l.funcoes)
    .filter((f): f is FuncaoVinculadaEdital => !!f)
}

export function validarEdicaoInscricao(dados: DadosEdicaoInscricao): string | null {
  if (dados.nota_ficha_avaliacao !== null && dados.nota_ficha_avaliacao < 0) {
    return 'A nota da ficha de avaliação não pode ser negativa.'
  }
  if (dados.faltas_injustificadas_ano !== null && dados.faltas_injustificadas_ano < 0) {
    return 'As faltas injustificadas não podem ser negativas.'
  }
  if (dados.pos_graduacao_eja) {
    if (dados.carga_horaria_pos_eja === null || dados.carga_horaria_pos_eja < 360) {
      return 'A carga horária da pós-graduação em EJA deve ser de no mínimo 360 horas.'
    }
    if (!dados.instituicao_credenciada_mec || !dados.instituicao_credenciada_mec.trim()) {
      return 'Informe a instituição credenciada pelo MEC da pós-graduação.'
    }
  }
  if (!dados.funcaoIds.length) {
    return 'Selecione ao menos uma função para a inscrição.'
  }
  return null
}

/** Edita a inscrição (dados do formulário do candidato) sem exigir reenvio de anexos. */
export async function salvarEdicaoInscricaoGestao(
  input: SalvarEdicaoInscricaoInput,
): Promise<void> {
  const agora = new Date().toISOString()
  const { error } = await supabase
    .from('inscricoes_ocupacao_funcoes')
    .update({
      nota_ficha_avaliacao: input.nota_ficha_avaliacao,
      faltas_injustificadas_ano: input.faltas_injustificadas_ano,
      pos_graduacao_eja: input.pos_graduacao_eja,
      carga_horaria_pos_eja: input.pos_graduacao_eja ? input.carga_horaria_pos_eja : null,
      instituicao_credenciada_mec: input.pos_graduacao_eja
        ? input.instituicao_credenciada_mec?.trim() || null
        : null,
      regime_adaptacao: input.regime_adaptacao,
      updated_at: agora,
    })
    .eq('id', input.id)
  if (error) {
    throw new Error('Erro ao salvar a inscrição: ' + error.message)
  }

  // Processos seletivos (substitui o conjunto)
  const { error: errProcDel } = await supabase
    .from('inscricoes_ocupacao_processos')
    .delete()
    .eq('inscricao_id', input.id)
  if (errProcDel) {
    throw new Error('Erro ao atualizar os processos seletivos: ' + errProcDel.message)
  }
  if (input.processoValores.length) {
    const { error: errProc } = await supabase
      .from('inscricoes_ocupacao_processos')
      .insert(input.processoValores.map((processo) => ({ inscricao_id: input.id, processo })))
    if (errProc) {
      throw new Error('Erro ao salvar os processos seletivos: ' + errProc.message)
    }
  }

  // Funções escolhidas (substitui o conjunto)
  const { error: errFunDel } = await supabase
    .from('inscricoes_ocupacao_funcoes_escolhidas')
    .delete()
    .eq('inscricao_id', input.id)
  if (errFunDel) {
    throw new Error('Erro ao atualizar as funções escolhidas: ' + errFunDel.message)
  }
  if (input.funcaoIds.length) {
    const { error: errFun } = await supabase
      .from('inscricoes_ocupacao_funcoes_escolhidas')
      .insert(input.funcaoIds.map((funcao_id) => ({ inscricao_id: input.id, funcao_id })))
    if (errFun) {
      throw new Error('Erro ao salvar as funções escolhidas: ' + errFun.message)
    }
  }

  await registrarAuditoriaEdicao(input, input.dadosAntes, input.dadosDepois)
}

/** Exclusão LÓGICA (status='EXCLUIDA' + justificativa_exclusao): exige justificativa. */
export async function excluirInscricaoGestao(
  row: InscricaoGestaoRow,
  justificativa: string,
  dadosSnapshot: Record<string, unknown>,
): Promise<void> {
  if (!justificativa || !justificativa.trim()) {
    throw new Error('A justificativa da exclusão é obrigatória.')
  }
  const { error } = await supabase
    .from('inscricoes_ocupacao_funcoes')
    .update({
      status: 'EXCLUIDA',
      justificativa_exclusao: justificativa.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id)
  if (error) {
    throw new Error('Erro ao excluir a inscrição: ' + error.message)
  }
  await registrarAuditoriaExclusao(row, justificativa.trim(), dadosSnapshot)
}

async function registrarAuditoriaEdicao(
  row: Pick<InscricaoGestaoRow, 'identificador'>,
  dadosAntes: Record<string, unknown>,
  dadosDepois: Record<string, unknown>,
): Promise<void> {
  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    entidade: ENTIDADE_AUDITORIA_INSCRICAO_OCUPACAO,
    registro_codigo: row.identificador,
    acao: 'Edição',
    descricao: `Inscrição ${row.identificador} editada pelo módulo Gestão de Inscritos por Edital`,
    usuario_id: usuario?.id,
    usuario_nome: usuario?.nome,
    detalhes: { antes: dadosAntes, depois: dadosDepois },
  })
}

async function registrarAuditoriaExclusao(
  row: Pick<InscricaoGestaoRow, 'identificador'>,
  justificativa: string,
  dadosSnapshot: Record<string, unknown>,
): Promise<void> {
  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    entidade: ENTIDADE_AUDITORIA_INSCRICAO_OCUPACAO,
    registro_codigo: row.identificador,
    acao: 'Exclusão',
    descricao: `Inscrição ${row.identificador} excluída (lógica) pelo módulo Gestão de Inscritos por Edital. Justificativa: ${justificativa}`,
    usuario_id: usuario?.id,
    usuario_nome: usuario?.nome,
    detalhes: { antes: dadosSnapshot, justificativa_exclusao: justificativa },
  })
}

/**
 * Verifica se o usuário logado pode ver/editar no módulo Gestão de Inscritos por
 * Edital, consultando as permissões do menuKey na matriz do usuário.
 */
export async function verificarPermissaoGestaoInscritos(): Promise<{
  podeVer: boolean
  podeEditar: boolean
}> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { podeVer: false, podeEditar: false }

  try {
    const permissoes = await getPermissoesUsuario(user.id)
    const item = permissoes.find((p) => p.menu_key === MENU_KEY_GESTAO_INSCRITOS)
    if (!item) return { podeVer: false, podeEditar: false }
    return { podeVer: Boolean(item.pode_ver), podeEditar: Boolean(item.pode_editar) }
  } catch {
    return { podeVer: false, podeEditar: false }
  }
}

/** Link assinado para visualizar um anexo existente (somente leitura). */
export async function obterUrlAnexoGestao(caminho: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET_ANEXOS_OCUPACAO)
    .createSignedUrl(caminho, 3600)
  if (error || !data) return null
  return data.signedUrl
}
