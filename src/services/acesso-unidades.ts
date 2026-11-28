import { supabase } from '@/lib/supabase/client'
import { getUnidadesPermitidasUsuarioLogado } from './usuario-unidade'

const db = supabase as any

let cacheRestricao: { unidadesIds: string[] | null; expiraEm: number } | null = null

const TTL_CACHE_MS = 10_000

/**
 * Resolve as unidades permitidas para o usuário logado, com um cache curto
 * (10s) para evitar consultas repetidas dentro do mesmo carregamento de tela.
 * null = sem restrição (Administrador ou Operador sem vínculo algum).
 */
export const getUnidadesRestritasDoUsuarioLogado = async (): Promise<string[] | null> => {
  if (cacheRestricao && cacheRestricao.expiraEm > Date.now()) {
    return cacheRestricao.unidadesIds
  }
  const resultado = await getUnidadesPermitidasUsuarioLogado()
  cacheRestricao = {
    unidadesIds: resultado.unidadesIds,
    expiraEm: Date.now() + TTL_CACHE_MS,
  }
  return cacheRestricao.unidadesIds
}

/** Limpa o cache da restrição (usado ao salvar/excluir vínculos e no login). */
export const limparCacheUnidadesRestritas = (): void => {
  cacheRestricao = null
}

/** Aplica a restrição de unidades a uma lista em memória (uso geral). */
export const aplicarRestricaoUnidades = <T extends { id?: string | null }>(
  lista: T[],
  unidadesRestritas: string[] | null,
): T[] => {
  if (!unidadesRestritas) return lista
  return lista.filter((item) => unidadesRestritas.includes(String(item.id)))
}

/** Remove vínculos de unidades fora da restrição do usuário logado. */
export const validarUnidadesPermitidasSalvamento = async (unidadesIds: string[]): Promise<void> => {
  const restritas = await getUnidadesRestritasDoUsuarioLogado()
  if (!restritas) return
  const fora = unidadesIds.filter((id) => !restritas.includes(id))
  if (fora.length > 0) {
    throw new Error(
      'Você só pode salvar registros vinculados às suas Unidades Escolares permitidas.',
    )
  }
}

/** Carrega as unidades escolares já restritas ao usuário logado (para seletores). */
export const getUnidadesEscolaresRestritas = async (): Promise<
  ReturnType<typeof import('./unidades-escolares').getUnidadesEscolares>
> => {
  const [unidades, restritas] = await Promise.all([
    import('./unidades-escolares').then((m) => m.getUnidadesEscolares()),
    getUnidadesRestritasDoUsuarioLogado(),
  ])
  return aplicarRestricaoUnidades(unidades, restritas) as Awaited<
    ReturnType<typeof import('./unidades-escolares').getUnidadesEscolares>
  >
}
