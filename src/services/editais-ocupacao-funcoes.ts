/**
 * Serviço do módulo "Editais de Ocupação de Funções".
 * Modelo de src/services/editais-movimentacao.ts: CRUD do cadastro de
 * editais + vínculos edital ↔ função (adicionar/remover no próprio cadastro).
 */

import { supabase } from '@/lib/supabase/client'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from '@/services/auditoria'
import type {
  EditalOcupacaoFuncao,
  SalvarEditalOcupacaoInput,
} from '@/services/editais-ocupacao-funcoes-types'
import { validarEditalOcupacao } from '@/services/editais-ocupacao-funcoes-types'
import type { Funcao } from '@/types/gestao-escolar'

export type { EditalOcupacaoFuncao, SalvarEditalOcupacaoInput }
export { validarEditalOcupacao }

export const ENTIDADE_AUDITORIA_EDITAL_OCUPACAO = 'Edital de Ocupação de Função'

export interface EditalOcupacaoCarregado extends EditalOcupacaoFuncao {
  funcoes: Funcao[]
}

export interface ErroValidacaoEditalOcupacao {
  campo?: 'titulo' | 'data_inicio' | 'data_termino' | 'datas'
  mensagem: string
}

const isDataPassada = (iso: string): boolean => {
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return new Date(`${iso}T00:00:00`) < hoje
}

/** Situação derivada das datas de inscrição. */
export const derivarSituacaoEditalOcupacao = (
  dataInicio: string,
  dataTermino: string,
): 'AGENDADO' | 'ABERTO' | 'ENCERRADO' => {
  const agora = new Date()
  agora.setHours(0, 0, 0, 0)
  const inicio = new Date(`${dataInicio}T00:00:00`)
  const termino = new Date(`${dataTermino}T00:00:00`)
  if (agora < inicio) return 'AGENDADO'
  if (agora > termino) return 'ENCERRADO'
  return 'ABERTO'
}

/** Lista todos os editais, já com as funções vinculadas. */
export const getEditaisOcupacaoFuncoes = async (): Promise<EditalOcupacaoCarregado[]> => {
  const { data: editais, error } = await supabase
    .from('editais_ocupacao_funcoes')
    .select('*')
    .order('data_inicio_inscricao', { ascending: false })

  if (error) throw new Error(`Erro ao carregar editais: ${error.message}`)

  const { data: vinculos, error: errorVinculos } = await supabase
    .from('editais_ocupacao_funcoes_vinculos')
    .select('edital_id, funcoes:funcao_id (*)')

  if (errorVinculos)
    throw new Error(`Erro ao carregar vínculos de funções: ${errorVinculos.message}`)

  const porEdital = new Map<string, Funcao[]>()
  for (const v of (vinculos ?? []) as unknown as Array<{
    edital_id: string
    funcoes: Funcao | Funcao[]
  }>) {
    const lista = porEdital.get(v.edital_id) ?? []
    if (Array.isArray(v.funcoes)) lista.push(...v.funcoes)
    else if (v.funcoes) lista.push(v.funcoes)
    porEdital.set(v.edital_id, lista)
  }

  return (editais ?? []).map((e) => ({
    ...e,
    funcoes: porEdital.get(e.id) ?? [],
  }))
}

/** Lista apenas editais com inscrição aberta (dependência dinâmica do formulário). */
export const getEditaisAbertosOcupacao = async (): Promise<EditalOcupacaoCarregado[]> => {
  const hoje = new Date().toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from('editais_ocupacao_funcoes')
    .select('*, editais_ocupacao_funcoes_vinculos(funcoes:funcao_id (*))')
    .lte('data_inicio_inscricao', hoje)
    .gte('data_termino_inscricao', hoje)
    .order('data_termino_inscricao', { ascending: true })

  if (error) throw new Error(`Erro ao carregar editais abertos: ${error.message}`)

  return (data ?? []).map((e) => {
    const vinculos =
      (
        e as unknown as {
          editais_ocupacao_funcoes_vinculos?: Array<{ funcoes: Funcao | Funcao[] }>
        }
      ).editais_ocupacao_funcoes_vinculos ?? []
    const funcoes: Funcao[] = []
    for (const v of vinculos) {
      if (Array.isArray(v.funcoes)) funcoes.push(...v.funcoes)
      else if (v.funcoes) funcoes.push(v.funcoes)
    }
    const { editais_ocupacao_funcoes_vinculos: _omit, ...edital } = e as Record<string, unknown>
    return { ...(edital as unknown as EditalOcupacaoFuncao), funcoes }
  })
}

/** Carrega um edital com as funções vinculadas. */
export const getEditalOcupacaoPorId = async (
  id: string,
): Promise<EditalOcupacaoCarregado | null> => {
  const { data, error } = await supabase
    .from('editais_ocupacao_funcoes')
    .select('*, editais_ocupacao_funcoes_vinculos(funcoes:funcao_id (*))')
    .eq('id', id)
    .maybeSingle()

  if (error) throw new Error(`Erro ao carregar edital: ${error.message}`)
  if (!data) return null

  const vinculos =
    (
      data as unknown as {
        editais_ocupacao_funcoes_vinculos?: Array<{ funcoes: Funcao | Funcao[] }>
      }
    ).editais_ocupacao_funcoes_vinculos ?? []
  const funcoes: Funcao[] = []
  for (const v of vinculos) {
    if (Array.isArray(v.funcoes)) funcoes.push(...v.funcoes)
    else if (v.funcoes) funcoes.push(v.funcoes)
  }
  const { editais_ocupacao_funcoes_vinculos: _omit, ...edital } = data as Record<string, unknown>
  return { ...(edital as unknown as EditalOcupacaoFuncao), funcoes }
}

/** Salva (cria ou edita) o edital e reaplica a lista completa de vínculos. */
export const salvarEditalOcupacao = async (
  input: SalvarEditalOcupacaoInput,
): Promise<EditalOcupacaoCarregado> => {
  const erro = validarEditalOcupacao(input)
  if (erro) throw new Error(erro)

  const usuario = await getUsuarioAtualParaAuditoria()

  const payload = {
    titulo: input.titulo.trim(),
    ano_letivo: input.ano_letivo,
    data_inicio_inscricao: input.data_inicio_inscricao,
    data_termino_inscricao: input.data_termino_inscricao,
  }

  let editalId: string

  if (input.id) {
    const { data, error } = await supabase
      .from('editais_ocupacao_funcoes')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single()
    if (error) throw new Error(`Erro ao atualizar edital: ${error.message}`)
    editalId = data.id

    await registrarAuditoria({
      entidade: ENTIDADE_AUDITORIA_EDITAL_OCUPACAO,
      registro_codigo: data.identificador ?? null,
      acao: 'Edição',
      descricao:
        `Edital ${data.identificador ?? ''} — ${data.titulo} atualizado (Ano Letivo: ${data.ano_letivo})`.trim(),
      usuario_id: usuario?.id,
      usuario_nome: usuario?.nome,
    })
  } else {
    const { data, error } = await supabase
      .from('editais_ocupacao_funcoes')
      .insert(payload)
      .select()
      .single()
    if (error) throw new Error(`Erro ao criar edital: ${error.message}`)
    editalId = data.id

    await registrarAuditoria({
      entidade: ENTIDADE_AUDITORIA_EDITAL_OCUPACAO,
      registro_codigo: data.identificador ?? null,
      acao: 'Criação',
      descricao:
        `Edital ${data.identificador ?? ''} — ${data.titulo} criado (Ano Letivo: ${data.ano_letivo})`.trim(),
      usuario_id: usuario?.id,
      usuario_nome: usuario?.nome,
    })
  }

  // Reaplica a lista completa de vínculos (adicionar/remover no próprio cadastro)
  const { error: errorDelete } = await supabase
    .from('editais_ocupacao_funcoes_vinculos')
    .delete()
    .eq('edital_id', editalId)
  if (errorDelete) throw new Error(`Erro ao atualizar funções do edital: ${errorDelete.message}`)

  if (input.funcao_ids.length > 0) {
    const { error: errorInsert } = await supabase
      .from('editais_ocupacao_funcoes_vinculos')
      .insert(input.funcao_ids.map((funcao_id) => ({ edital_id: editalId, funcao_id })))
    if (errorInsert) throw new Error(`Erro ao vincular funções ao edital: ${errorInsert.message}`)
  }

  const carregado = await getEditalOcupacaoPorId(editalId)
  if (!carregado) throw new Error('Edital não encontrado após gravação.')
  return carregado
}

/** Remove o edital (vínculos caem em cascata). */
export const deleteEditalOcupacao = async (edital: EditalOcupacaoCarregado): Promise<void> => {
  const { error } = await supabase.from('editais_ocupacao_funcoes').delete().eq('id', edital.id)
  if (error) throw new Error(`Erro ao excluir edital: ${error.message}`)

  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    entidade: ENTIDADE_AUDITORIA_EDITAL_OCUPACAO,
    registro_codigo: edital.identificador ?? null,
    acao: 'Exclusão',
    descricao:
      `Edital ${edital.identificador ?? ''} — ${edital.titulo} excluído (Ano Letivo: ${edital.ano_letivo})`.trim(),
    usuario_id: usuario?.id,
    usuario_nome: usuario?.nome,
  })
}
