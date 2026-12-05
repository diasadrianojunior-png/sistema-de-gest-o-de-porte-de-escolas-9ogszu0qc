import { supabase } from '@/lib/supabase/client'
import type { TipoDocumento } from '@/types/gestao-escolar'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from './auditoria'

const TABELA = 'tipos_documento'
const ENTIDADE_AUDITORIA_TIPO_DOCUMENTO = 'Tipos de Documento'

export interface SalvarTipoDocumentoInput {
  id?: string
  codigo?: string | null
  nome: string
  /** Valor textual exato gravado no banco: 'Ocupação de Função' | null (não informado) */
  emprego: string | null
}

/**
 * Valida o Nome do Tipo de Documento (obrigatório, não pode ser vazio ou só espaços).
 * Retorna mensagem de erro clara ou null quando válido.
 */
export function validarNomeTipoDocumento(nome: string | undefined | null): string | null {
  if (!nome || nome.trim() === '') {
    return 'Informe o Nome do Tipo de Documento: o campo é obrigatório e não pode ficar vazio.'
  }
  return null
}

/** Valores válidos do Emprego do Tipo de Documento (iguais ao CHECK do banco). */
export const VALORES_EMPREGO_TIPO_DOCUMENTO = ['Ocupação de Função'] as const

function normalizarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ')
}

/** Lista todos os tipos de documento (ordenados pela data de criação, TDO-0001 primeiro). */
export async function getTiposDocumento(): Promise<TipoDocumento[]> {
  const { data, error } = await (supabase as any)
    .from(TABELA)
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data ?? []) as TipoDocumento[]
}

/**
 * Conta quantos registros de outros cadastros usam o tipo de documento.
 * Atualmente: vínculos N:N em funcoes_tipos_documento (Funções — "Tipo(s) de Documento(s) necessário(s)").
 */
export async function contarReferenciasTipoDocumento(id: string): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('funcoes_tipos_documento')
    .select('*', { count: 'exact', head: true })
    .eq('tipo_documento_id', id)

  if (error) throw error
  return count ?? 0
}

/**
 * Valida a unicidade do Nome do Tipo de Documento (case-insensível, igual ao
 * índice único do banco) antes de gravar, para devolver mensagem amigável
 * em vez do erro cru de índice.
 */
async function validarNomeUnico(nome: string, idEdicao?: string): Promise<string | null> {
  let query = (supabase as any).from(TABELA).select('id, nome').ilike('nome', nome.trim())
  if (idEdicao) query = query.neq('id', idEdicao)

  const { data, error } = await query.limit(1)
  if (error) throw error
  if (data && data.length > 0) {
    return `Já existe um tipo de documento cadastrado com o nome "${
      (data[0] as any).nome
    }". Informe outro nome.`
  }
  return null
}

export async function salvarTipoDocumento(input: SalvarTipoDocumentoInput): Promise<TipoDocumento> {
  // Nome obrigatório; Emprego é OPCIONAL (nulo = não informado) e validado contra os valores do banco
  const erroNome = validarNomeTipoDocumento(input.nome)
  if (erroNome) throw new Error(erroNome)
  const emprego =
    input.emprego && input.emprego.trim() !== ''
      ? (VALORES_EMPREGO_TIPO_DOCUMENTO as readonly string[]).includes(input.emprego.trim())
        ? input.emprego.trim()
        : null
      : null

  const nome = normalizarNome(input.nome)

  const erroUnico = await validarNomeUnico(nome, input.id)
  if (erroUnico) throw new Error(erroUnico)

  const usuario = await getUsuarioAtualParaAuditoria()
  const rotuloIdentificacao = input.codigo || (input.id ? undefined : 'novo tipo de documento')

  if (input.id) {
    const { data, error } = await (supabase as any)
      .from(TABELA)
      .update({ nome, emprego, updated_at: new Date().toISOString() })
      .eq('id', input.id)
      .select('*')
      .single()

    if (error) throw error
    const registro = data as TipoDocumento

    await registrarAuditoria({
      registro_codigo: registro.codigo ?? rotuloIdentificacao ?? null,
      entidade: ENTIDADE_AUDITORIA_TIPO_DOCUMENTO,
      acao: 'Edição',
      descricao: `Tipo de Documento "${registro.nome ?? nome}" editado${
        rotuloIdentificacao && rotuloIdentificacao !== 'novo tipo de documento'
          ? ` (${rotuloIdentificacao})`
          : ''
      } — Emprego: ${emprego ?? '(não informado)'}.`,
      usuario_nome: usuario?.nome,
      usuario_email: usuario?.email,
    })
    return registro
  }

  const { data, error } = await (supabase as any)
    .from(TABELA)
    .insert({ nome, emprego })
    .select('*')
    .single()

  if (error) throw error
  const registro = data as TipoDocumento

  await registrarAuditoria({
    registro_codigo: registro.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_TIPO_DOCUMENTO,
    acao: 'Inclusão',
    descricao: `Tipo de Documento "${registro.nome}" incluído com identificação ${
      registro.codigo ?? '—'
    } — Emprego: ${emprego ?? '(não informado)'}.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
  return registro
}

export async function deleteTipoDocumento(id: string): Promise<void> {
  const { data: registro, error: erroBusca } = await (supabase as any)
    .from(TABELA)
    .select('id, nome, codigo, emprego')
    .eq('id', id)
    .single()

  if (erroBusca) throw erroBusca

  // Verificação de vínculo antes de excluir (preparada — sem vínculos nesta rodada)
  const referencias = await contarReferenciasTipoDocumento(id)
  if (referencias > 0) {
    throw new Error(
      `Não é possível excluir o tipo de documento "${
        (registro as any)?.nome ?? ''
      }": existem ${referencias} registro(s) vinculado(s) a ele.`,
    )
  }

  const { error } = await (supabase as any).from(TABELA).delete().eq('id', id)
  if (error) throw error

  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    registro_codigo: (registro as any)?.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_TIPO_DOCUMENTO,
    acao: 'Exclusão',
    descricao: `Tipo de Documento "${(registro as any)?.nome ?? ''}" (${
      (registro as any)?.codigo ?? '—'
    }) excluído.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
}
