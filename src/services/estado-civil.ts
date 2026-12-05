import { supabase } from '@/lib/supabase/client'
import type { EstadoCivil } from '@/types/gestao-escolar'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from './auditoria'

const TABELA = 'estados_civis'
const ENTIDADE_AUDITORIA_ESTADO_CIVIL = 'Estado Civil'

export interface SalvarEstadoCivilInput {
  id?: string
  codigo?: string | null
  nome: string
}

/**
 * Valida o Nome do Estado Civil (obrigatório, não pode ser vazio ou só espaços).
 * Retorna mensagem de erro clara ou null quando válido.
 */
export function validarNomeEstadoCivil(nome: string | undefined | null): string | null {
  if (!nome || nome.trim() === '') {
    return 'Informe o Nome do Estado Civil: o campo é obrigatório e não pode ficar vazio.'
  }
  return null
}

function normalizarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ')
}

/** Lista todos os estados civis (ordenados pela data de criação, ESC-0001 primeiro). */
export async function getEstadosCivis(): Promise<EstadoCivil[]> {
  const { data, error } = await (supabase as any)
    .from(TABELA)
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data ?? []) as EstadoCivil[]
}

/**
 * Conta quantos profissionais usam o estado civil.
 * Regra permanente do sistema: exclusão bloqueada quando há referência.
 * A coluna de vínculo (profissionais.estado_civil_id) ainda não existe — o
 * serviço já está preparado para quando ela for criada (mesma abordagem do
 * Etnia antes de profissionais.etnia_id).
 */
export async function contarReferenciasEstadoCivil(id: string): Promise<number> {
  // A coluna de vínculo (profissionais.estado_civil_id) ainda não existe no banco
  // (confirmado por query em information_schema). Quando ela for criada em uma
  // migração futura — mesma abordagem de profissionais.etnia_id no Etnia — basta
  // trocar esta constante por 'estado_civil_id' e a exclusão volta a ser bloqueada.
  const COLUNA_VINCULO_PROFISSIONAIS: string | null = null
  if (!COLUNA_VINCULO_PROFISSIONAIS) return 0

  const { count, error } = await (supabase as any)
    .from('profissionais')
    .select('id', { count: 'exact', head: true })
    .eq(COLUNA_VINCULO_PROFISSIONAIS, id)

  if (error) {
    console.error('Erro ao contar referências do estado civil:', error)
    return 0
  }
  return count ?? 0
}

/**
 * Valida a unicidade do Nome do Estado Civil (case/acento-insensível, igual ao
 * índice único do banco) antes de gravar, para devolver mensagem amigável
 * em vez do erro cru de índice.
 */
async function validarNomeUnico(nome: string, idEdicao?: string): Promise<string | null> {
  let query = (supabase as any).from(TABELA).select('id, nome').ilike('nome', nome.trim())
  if (idEdicao) query = query.neq('id', idEdicao)

  const { data, error } = await query.limit(1)
  if (error) throw error
  if (data && data.length > 0) {
    return `Já existe um estado civil cadastrado com o nome "${(data[0] as any).nome}". Informe outro nome.`
  }
  return null
}

export async function salvarEstadoCivil(input: SalvarEstadoCivilInput): Promise<EstadoCivil> {
  // Validação obrigatória na gravação (além do formulário)
  const erroValidacao = validarNomeEstadoCivil(input.nome)
  if (erroValidacao) throw new Error(erroValidacao)

  const nome = normalizarNome(input.nome)

  const erroUnico = await validarNomeUnico(nome, input.id)
  if (erroUnico) throw new Error(erroUnico)

  const usuario = await getUsuarioAtualParaAuditoria()
  const rotuloIdentificacao = input.codigo || (input.id ? undefined : 'novo estado civil')

  if (input.id) {
    const { data, error } = await (supabase as any)
      .from(TABELA)
      .update({ nome, updated_at: new Date().toISOString() })
      .eq('id', input.id)
      .select('*')
      .single()

    if (error) throw error
    const registro = data as EstadoCivil

    await registrarAuditoria({
      registro_codigo: registro.codigo ?? rotuloIdentificacao ?? null,
      entidade: ENTIDADE_AUDITORIA_ESTADO_CIVIL,
      acao: 'Edição',
      descricao: `Estado Civil "${registro.nome ?? nome}" editado${
        rotuloIdentificacao && rotuloIdentificacao !== 'novo estado civil'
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
  const registro = data as EstadoCivil

  await registrarAuditoria({
    registro_codigo: registro.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_ESTADO_CIVIL,
    acao: 'Inclusão',
    descricao: `Estado Civil "${registro.nome}" incluído com identificação ${registro.codigo ?? '—'}.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
  return registro
}

export async function deleteEstadoCivil(id: string): Promise<void> {
  const { data: registro, error: erroBusca } = await (supabase as any)
    .from(TABELA)
    .select('id, nome, codigo')
    .eq('id', id)
    .single()

  if (erroBusca) throw erroBusca

  // Verificação de vínculo antes de excluir (profissionais)
  const referencias = await contarReferenciasEstadoCivil(id)
  if (referencias > 0) {
    throw new Error(
      `Não é possível excluir o estado civil "${(registro as any)?.nome ?? ''}": ` +
        `existem ${referencias} profissional(is) vinculado(s) a ele. ` +
        `Atualize o cadastro dos profissionais antes de excluir.`,
    )
  }

  const { error } = await (supabase as any).from(TABELA).delete().eq('id', id)
  if (error) throw error

  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    registro_codigo: (registro as any)?.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_ESTADO_CIVIL,
    acao: 'Exclusão',
    descricao: `Estado Civil "${(registro as any)?.nome ?? ''}" (${
      (registro as any)?.codigo ?? '—'
    }) excluído.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
}
