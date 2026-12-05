import { supabase } from '@/lib/supabase/client'
import type { Genero } from '@/types/gestao-escolar'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from './auditoria'

const TABELA = 'generos'
const ENTIDADE_AUDITORIA_GENERO = 'Gênero'

export interface SalvarGeneroInput {
  id?: string
  codigo?: string | null
  nome: string
}

/**
 * Valida o Nome do Gênero (obrigatório, não pode ser vazio ou só espaços).
 * Retorna mensagem de erro clara ou null quando válido.
 */
export function validarNomeGenero(nome: string | undefined | null): string | null {
  if (!nome || nome.trim() === '') {
    return 'Informe o Nome do Gênero: o campo é obrigatório e não pode ficar vazio.'
  }
  return null
}

function normalizarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ')
}

/** Lista todos os gêneros (ordenados pela data de criação, GEN-0001 primeiro). */
export async function getGeneros(): Promise<Genero[]> {
  const { data, error } = await (supabase as any)
    .from(TABELA)
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data ?? []) as Genero[]
}

/**
 * Conta quantos profissionais usam o gênero (vínculo por genero_id).
 * Regra permanente do sistema: exclusão bloqueada quando há referência.
 */
export async function contarReferenciasGenero(id: string): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('profissionais')
    .select('id', { count: 'exact', head: true })
    .eq('genero_id', id)

  if (error) {
    console.error('Erro ao contar referências do gênero:', error)
    throw error
  }
  return count ?? 0
}

/**
 * Valida a unicidade do Nome do Gênero (case/acento-insensível, igual ao
 * índice único do banco) antes de gravar, para devolver mensagem amigável
 * em vez do erro cru de índice.
 */
async function validarNomeUnico(nome: string, idEdicao?: string): Promise<string | null> {
  let query = (supabase as any).from(TABELA).select('id, nome').ilike('nome', nome.trim())
  if (idEdicao) query = query.neq('id', idEdicao)

  const { data, error } = await query.limit(1)
  if (error) throw error
  if (data && data.length > 0) {
    return `Já existe um gênero cadastrado com o nome "${(data[0] as any).nome}". Informe outro nome.`
  }
  return null
}

export async function salvarGenero(input: SalvarGeneroInput): Promise<Genero> {
  // Validação obrigatória na gravação (além do formulário)
  const erroValidacao = validarNomeGenero(input.nome)
  if (erroValidacao) throw new Error(erroValidacao)

  const nome = normalizarNome(input.nome)

  const erroUnico = await validarNomeUnico(nome, input.id)
  if (erroUnico) throw new Error(erroUnico)

  const usuario = await getUsuarioAtualParaAuditoria()
  const rotuloIdentificacao = input.codigo || (input.id ? undefined : 'novo gênero')

  if (input.id) {
    const { data, error } = await (supabase as any)
      .from(TABELA)
      .update({ nome, updated_at: new Date().toISOString() })
      .eq('id', input.id)
      .select('*')
      .single()

    if (error) throw error
    const registro = data as Genero

    await registrarAuditoria({
      registro_codigo: registro.codigo ?? rotuloIdentificacao ?? null,
      entidade: ENTIDADE_AUDITORIA_GENERO,
      acao: 'Edição',
      descricao: `Gênero "${registro.nome ?? nome}" editado${
        rotuloIdentificacao && rotuloIdentificacao !== 'novo gênero'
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
  const registro = data as Genero

  await registrarAuditoria({
    registro_codigo: registro.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_GENERO,
    acao: 'Inclusão',
    descricao: `Gênero "${registro.nome}" incluído com identificação ${registro.codigo ?? '—'}.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
  return registro
}

export async function deleteGenero(id: string): Promise<void> {
  const { data: registro, error: erroBusca } = await (supabase as any)
    .from(TABELA)
    .select('id, nome, codigo')
    .eq('id', id)
    .single()

  if (erroBusca) throw erroBusca

  // Verificação de vínculo antes de excluir (profissionais)
  const referencias = await contarReferenciasGenero(id)
  if (referencias > 0) {
    throw new Error(
      `Não é possível excluir o gênero "${(registro as any)?.nome ?? ''}": ` +
        `existem ${referencias} profissional(is) vinculado(s) a ele. ` +
        `Atualize o cadastro dos profissionais antes de excluir.`,
    )
  }

  const { error } = await (supabase as any).from(TABELA).delete().eq('id', id)
  if (error) throw error

  const usuario = await getUsuarioAtualParaAuditoria()
  await registrarAuditoria({
    registro_codigo: (registro as any)?.codigo ?? null,
    entidade: ENTIDADE_AUDITORIA_GENERO,
    acao: 'Exclusão',
    descricao: `Gênero "${(registro as any)?.nome ?? ''}" (${
      (registro as any)?.codigo ?? '—'
    }) excluído.`,
    usuario_nome: usuario?.nome,
    usuario_email: usuario?.email,
  })
}
