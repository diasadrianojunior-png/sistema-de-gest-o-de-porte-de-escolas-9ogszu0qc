import { supabase } from '@/lib/supabase/client'

/**
 * Migração de Vagas — grupo Processamento.
 *
 * O processamento é 100% server-side: a edge function `migracao-vagas`
 * (service role) valida o JWT, a permissão do menu 'migracao_vagas' e executa
 * a função plpgsql SECURITY DEFINER `migrar_vagas_ano_letivo` — atômica.
 * Aqui ficam apenas as checagens prévias (contagem de vagas por ano) usadas
 * para os alertas da tela e a chamada à edge function.
 */

export interface ResultadoMigracao {
  total_origem: number
  criadas: number
  editadas: number
  com_profissionais: number
  sem_profissionais: number
  vinculos_criados: number
  distribuicoes: number
  ano_origem: number
  ano_destino: number
}

export interface RespostaMigracao {
  success: boolean
  motivo?: 'ORIGEM_SEM_VAGAS'
  error?: string
  resultado?: ResultadoMigracao
}

/** Conta quantas vagas existem no Ano Letivo informado (todas as unidades). */
export async function contarVagasAno(anoLetivo: number): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('vaga')
    .select('id', { count: 'exact', head: true })
    .eq('ano_letivo', anoLetivo)
  if (error) throw error
  return count ?? 0
}

/**
 * Processa a migração: pega todas as vagas de cada unidade escolar do Ano de
 * Origem e gera (ou edita, quando o Ano de Destino já tem a vaga equivalente)
 * os registros na MESMA unidade no Ano de Destino. Profissionais migram junto
 * somente de vagas cujo Cargo tem "Permite Migração de Profissionais" = Sim.
 */
export async function processarMigracaoVagas(
  anoOrigem: number,
  anoDestino: number,
): Promise<RespostaMigracao> {
  if (!Number.isInteger(anoOrigem) || !Number.isInteger(anoDestino)) {
    throw new Error('Informe o Ano Letivo de Origem e o Ano Letivo de Destino.')
  }
  if (anoOrigem === anoDestino) {
    throw new Error('O Ano Letivo de Origem deve ser diferente do Ano Letivo de Destino.')
  }

  const { data, error } = await (supabase as any).functions.invoke('migracao-vagas', {
    body: { ano_origem: anoOrigem, ano_destino: anoDestino },
  })
  if (error) {
    throw new Error(error.message || 'Falha ao chamar o serviço de Migração de Vagas.')
  }

  const resposta = (data ?? {}) as RespostaMigracao
  if (!resposta.success) {
    // Erros amigáveis vindos do servidor (ex.: ORIGEM_SEM_VAGAS) seguem como
    // resultado, para a tela exibir o alerta adequado.
    return resposta
  }
  return resposta
}
