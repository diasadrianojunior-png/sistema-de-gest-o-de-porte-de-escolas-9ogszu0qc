import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria } from './auditoria'

const db = supabase as any

export interface VinculoUsuarioUnidade {
  id: string
  identificador: string | null
  usuario_id: string
  unidade_escolar_id: string
  created_at: string
  updated_at: string
  usuarios_sistema?: {
    id: string
    codigo: string | null
    nome_completo: string
    email: string
  } | null
  unidades_escolares?: { id: string; codigo: string | null; nome: string } | null
}

export interface SalvarVinculoInput {
  usuario_id: string
  unidades_escolares_ids: string[]
}

export interface UsuarioOperador {
  id: string
  codigo: string | null
  nome_completo: string
  email: string
  perfil: string
  estado: string
}

/** Lista apenas usuários com perfil Operador (ativo) — dependência dinâmica do seletor "Usuário". */
export const getUsuariosOperadores = async (): Promise<UsuarioOperador[]> => {
  const { data, error } = await db
    .from('usuarios_sistema')
    .select('id, codigo, nome_completo, email, perfil, estado')
    .eq('perfil', 'Operador')
    .eq('estado', 'Ativo')
    .order('nome_completo', { ascending: true })

  if (error) {
    console.error('Erro ao buscar usuários operadores:', error)
    throw error
  }
  return (data as UsuarioOperador[]) || []
}

/** Lista todos os vínculos, com usuário e unidade aninhados. */
export const getVinculosUsuarioUnidade = async (): Promise<VinculoUsuarioUnidade[]> => {
  const { data, error } = await db
    .from('usuario_unidade_escolar')
    .select(
      `id, identificador, usuario_id, unidade_escolar_id, created_at, updated_at,
       usuarios_sistema(id, codigo, nome_completo, email),
       unidades_escolares(id, codigo, nome)`,
    )
    .order('identificador', { ascending: true })

  if (error) {
    console.error('Erro ao buscar vínculos usuário-unidade:', error)
    throw error
  }
  return (data as VinculoUsuarioUnidade[]) || []
}

/** IDs das unidades vinculadas a um usuário. */
export const getUnidadesDoUsuario = async (usuarioId: string): Promise<string[]> => {
  const { data, error } = await db
    .from('usuario_unidade_escolar')
    .select('unidade_escolar_id')
    .eq('usuario_id', usuarioId)

  if (error) {
    console.error('Erro ao buscar unidades do usuário:', error)
    throw error
  }
  return ((data as Array<{ unidade_escolar_id: string }>) || []).map((r) => r.unidade_escolar_id)
}

export interface UnidadesPermitidasResultado {
  /** null = sem restrição (Administrador ou operador sem vínculo algum — vê tudo, como hoje) */
  unidadesIds: string[] | null
  operador: boolean
}

/**
 * Resolve as unidades permitidas para o usuário logado.
 * Regra do sistema (mantida): Administrador vê tudo; Operador SEM vínculo nenhum também vê tudo
 * (comportamento atual dos módulos). Operador COM vínculos: apenas as unidades vinculadas.
 */
export const getUnidadesPermitidasUsuarioLogado =
  async (): Promise<UnidadesPermitidasResultado> => {
    const { data: userData } = await db.auth.getUser()
    const authUser = userData?.user
    if (!authUser) return { unidadesIds: null, operador: false }

    const email = authUser.email ?? ''
    const { data: usuarioSistema } = await db
      .from('usuarios_sistema')
      .select('id, perfil')
      .or(`user_id.eq.${authUser.id},email.eq.${email}`)
      .maybeSingle()

    if (!usuarioSistema || usuarioSistema.perfil !== 'Operador') {
      return { unidadesIds: null, operador: false }
    }

    const unidades = await getUnidadesDoUsuario(usuarioSistema.id as string)
    if (unidades.length === 0) return { unidadesIds: null, operador: true }
    return { unidadesIds: unidades, operador: true }
  }

/** Monta a descrição curta do vínculo para auditoria. */
const descreverVinculo = async (usuarioId: string, unidadesIds: string[]) => {
  const [{ data: usuario }, { data: unidades }] = await Promise.all([
    db.from('usuarios_sistema').select('nome_completo, email').eq('id', usuarioId).maybeSingle(),
    db.from('unidades_escolares').select('nome, codigo').in('id', unidadesIds),
  ])
  const nomeUsuario = usuario?.nome_completo || usuario?.email || usuarioId
  const nomesUnidades = (unidades || []).map((u: { nome: string }) => u.nome).join(', ')
  return { nomeUsuario, nomesUnidades }
}

/**
 * Salva (cria ou atualiza) os vínculos de um usuário: substitui o conjunto de unidades
 * pelo informado. Pelo menos uma unidade é obrigatória (validado aqui e na tela).
 */
export const salvarVinculosUsuario = async (input: SalvarVinculoInput): Promise<void> => {
  if (!input.usuario_id) {
    throw new Error('Usuário é obrigatório.')
  }
  if (!input.unidades_escolares_ids || input.unidades_escolares_ids.length === 0) {
    throw new Error('Vincule pelo menos uma Unidade Escolar.')
  }

  const unidadesAntes = await getUnidadesDoUsuario(input.usuario_id)
  const isEdicao = unidadesAntes.length > 0
  const novas = input.unidades_escolares_ids.filter((id) => !unidadesAntes.includes(id))
  const removidas = unidadesAntes.filter((id) => !input.unidades_escolares_ids.includes(id))

  // Remove vínculos que saíram
  if (removidas.length > 0) {
    const { error: delError } = await db
      .from('usuario_unidade_escolar')
      .delete()
      .eq('usuario_id', input.usuario_id)
      .in('unidade_escolar_id', removidas)
    if (delError) {
      console.error('Erro ao remover vínculos:', delError)
      throw delError
    }
  }

  // Insere os novos (o trigger do banco gera o identificador VUU-XXXX)
  if (novas.length > 0) {
    const { error: insError } = await db
      .from('usuario_unidade_escolar')
      .insert(
        novas.map((unidadeId) => ({ usuario_id: input.usuario_id, unidade_escolar_id: unidadeId })),
      )
    if (insError) {
      console.error('Erro ao criar vínculos:', insError)
      throw insError
    }
  }

  const antes = await descreverVinculo(input.usuario_id, unidadesAntes)
  const depois = await descreverVinculo(input.usuario_id, input.unidades_escolares_ids)

  const detalhes: Record<string, unknown> = {
    usuario_id: input.usuario_id,
    unidades_antes: unidadesAntes,
    unidades_depois: input.unidades_escolares_ids,
  }
  if (isEdicao) {
    await registrarAuditoria({
      entidade: 'VINCULO_USUARIO_UNIDADE',
      acao: 'Edição',
      registro_codigo: null,
      descricao: `Edição do vínculo do usuário "${depois.nomeUsuario}": Unidades Escolares "${antes.nomesUnidades || '(nenhuma)'}" → "${depois.nomesUnidades || '(nenhuma)'}".`,
      detalhes,
    })
  } else {
    await registrarAuditoria({
      entidade: 'VINCULO_USUARIO_UNIDADE',
      acao: 'Criação',
      registro_codigo: null,
      descricao: `Criação de vínculo do usuário "${depois.nomeUsuario}" às Unidades Escolares: ${depois.nomesUnidades}.`,
      detalhes,
    })
  }
}

/** Exclui TODOS os vínculos de um usuário (exclusão da "linha" do usuário na listagem). */
export const excluirVinculosUsuario = async (usuarioId: string): Promise<void> => {
  const unidadesAntes = await getUnidadesDoUsuario(usuarioId)
  if (unidadesAntes.length === 0) {
    throw new Error('Nenhum vínculo encontrado para este usuário.')
  }

  const antes = await descreverVinculo(usuarioId, unidadesAntes)

  const { error } = await db.from('usuario_unidade_escolar').delete().eq('usuario_id', usuarioId)
  if (error) {
    console.error('Erro ao excluir vínculos:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'VINCULO_USUARIO_UNIDADE',
    acao: 'Exclusão',
    registro_codigo: null,
    descricao: `Exclusão dos vínculos do usuário "${antes.nomeUsuario}" (Unidades Escolares: ${antes.nomesUnidades}).`,
    detalhes: { usuario_id: usuarioId, unidades_antes: unidadesAntes },
  })
}
