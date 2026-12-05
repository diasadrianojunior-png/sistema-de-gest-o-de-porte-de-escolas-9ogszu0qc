import { supabase } from '@/lib/supabase/client'
import type { Etnia } from '@/types/gestao-escolar'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from './auditoria'

const TABELA = 'etnias'
const ENTIDADE_AUDITORIA_ETNIA = 'Etnia'

export interface SalvarEtniaInput {
  id?: string
  codigo?: string | null
  nome: string
}

/**
 * Valida o Nome da Etnia (obrigatório, não pode ser vazio ou só espaços).
 * Retorna mensagem de erro clara ou null quando válido.
 */
export function validarNomeEtnia(nome: string | undefined | null): string | null {
  if (!nome || nome.trim() === '') {
    return 'Informe o Nome da Etnia: o campo é obrigatório e não pode ficar vazio.'
  }
  return null
}

function normalizarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ')
}

/** Lista todas as etnias (ordenadas pela data de criação, ETN-0001 primeiro). */
export async function getEtnias(): Promise<Etnia[]> {
  const { data, error } = await (supabase as any)
    .from(TABELA)
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data ?? []) as Etnia[]
}

/**
 * Conta quantos profissionais usam a etnia (vínculo por etnia_id).
 * Regra permanente do sistema: exclusão bloqueada quando há referência.
 */
export async function contarReferenciasEtnia(id: string): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('profissionais')
    .select('id', { count: 'exact', head: true })
    .eq('etnia_id', id)

  if (error) {
    console.error('Erro ao contar referências da etnia:', error)
    throw error
  }
  return count ?? 0
}

/**
 * Valida a unicidade do Nome da Etnia (case/acento-insensível, igual ao
 * índice único do banco) antes de gravar, para devolver mensagem amigável
 * em vez do erro cru de índice.
 */
async function validarNomeUnico(nome: string, idEdicao?: string): Promise<string | null> {
  let query = (supabase as any).from(TABELA).select('id, nome').ilike('nome', nome.trim())
  if (idEdicao) query = query.neq('id', idEdicao)

  const { data, error } = await query.limit(1)
  if (error) throw error
  if (data && data.length > 0) {
    return `Já existe uma etnia cadastrada com o nome "${(data[0] as any).nome}". Informe outro nome.`
  }
  return null
}

export async function salvarEtnia(input: SalvarEtniaInput): Promise<Etnia> {
  // Validação obrigatória na gravação (além do formulário)
  const erroValidacao = validarNomeEtnia(input.nome)
  if (erroValidacao) throw new Error(erroValidacao)

  const nome = normalizarNome(input.nome)

  const erroUnico = await validarNomeUnico(nome, input.id)
  if (erroUnico) throw new Error(erroUnico)

  const usuario = await getUsuarioAtualParaAuditoria()
  const rotuloIdentificacao = input.codigo || (input.id ? undefined : 'nova etnia')

  if (input.id) {
    const { data, error } = await (supabase as any)
      .from(TABELA)
      .update({ nome, updated_at: new Date().toISOString() })
      .eq('id', input.id)
      .select('*')
      .single()

    if (error) throw error
    const registro = data as Etnia

    await registrarAuditoria({
      registro_codigo: registro.codigo ?? rotuloIdentificacao ?? null,
      entidade: ENTIDADE_AUDITORIA_ETNIA,
      acao: 'Edição',
      descricao: `Etnia "${registro.nome ?? nome}" editada${
        rotuloIdentificacao && rotuloIdentificacao !== 'nova etnia'
          ? ` (${rotuloIdentificacao})`
          : ''
      }.`,
      usuario_nome: usuario?.nome,
      usuario_email: usuario?.email,
    })
    return registro
  }

  const { data, error } = await (supabase as any).from(TABELA).insert({ nome }).select('*').single()

  if (error) throw error
  const registro = data as Etnia

  await registrarAuditoria({
    registro_codigo: registro.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_ETNIA,
    acao: 'Inclusão',
    descricao: `Etnia "${registro.nome}" incluída com identificação ${registro.codigo ?? '—'}.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
  return registro
}

export async function deleteEtnia(id: string): Promise<void> {
  const { data: registro, error: erroBusca } = await (supabase as any)
    .from(TABELA)
    .select('id, nome, codigo')
    .eq('id', id)
    .single()

  if (erroBusca) throw erroBusca

  // Verificação de vínculo antes de excluir (profissionais)
  const referencias = await contarReferenciasEtnia(id)
  if (referencias > 0) {
    throw new Error(
      `Não é possível excluir a etnia "${(registro as any)?.nome ?? ''}": ` +
        `existem ${referencias} profissional(is) vinculado(s) a ela. ` +
        `Atualize o cadastro dos profissionais antes de excluir.`,
    )
  }

  const { error } = await (supabase as any).from(TABELA).delete().eq('id', id)
  if (error) throw error

  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    registro_codigo: (registro as any)?.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_ETNIA,
    acao: 'Exclusão',
    descricao: `Etnia "${(registro as any)?.nome ?? ''}" (${
      (registro as any)?.codigo ?? '—'
    }) excluída.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
}
