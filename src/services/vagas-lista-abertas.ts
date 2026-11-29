/**
 * Serviço de listagem para o módulo "Gera Lista de Vagas Abertas".
 * Reaproveita o modelo e as proteções de src/services/vagas.ts (sanitização
 * contra o valor sentinela "TODOS" em colunas UUID) sem alterar sua lógica.
 */
import { supabase } from '@/lib/supabase/client'
import { VagaCompleta } from '@/services/vagas'
import { getUnidadesPermitidasUsuarioLogado } from './usuario-unidade'
export type { VagaCompleta }

const TABELA = 'vaga' as const

/**
 * Lista as vagas do Ano Letivo informado, ordenadas por Unidade Escolar e código da vaga.
 * Somente leitura: não altera registros, apenas consulta para a lista do novo módulo.
 * Regra de vínculo usuário–unidade: Operador com vínculos vê apenas as vagas das
 * suas unidades; admin e operador sem vínculo veem todas.
 */
export async function listarVagasAbertasAnoLetivo(anoLetivo: number): Promise<VagaCompleta[]> {
  if (!anoLetivo || !Number.isFinite(anoLetivo)) return []

  const permitidas = await getUnidadesPermitidasUsuarioLogado()
  const unidadesIds = permitidas.unidadesIds

  let query = supabase
    .from(TABELA)
    .select(
      `*,
       unidade_escolar:unidade_escolar_id(id, nome, tipo_atendimento),
       cargo:cargo_id(id, nome, codigo),
       funcao_objeto:funcao_id(id, nome, codigo),
       profissional_titular:profissional_titular_id(id, nome, codigo),
       profissional_ocupante:profissional_ocupante_id(id, nome, codigo),
       configuracao_rh:configuracao_rh_id(id, tipo_atendimento, ano_letivo, status)
      `,
    )
    .eq('ano_letivo', anoLetivo)

  if (unidadesIds) {
    if (unidadesIds.length === 0) return []
    query = query.in('unidade_escolar_id', unidadesIds)
  }

  const { data, error } = await query
    .order('unidade_escolar_id', { ascending: true })
    .order('codigo', { ascending: true, nullsFirst: false })
  if (error) throw error
  return (data || []) as unknown as VagaCompleta[]
}
