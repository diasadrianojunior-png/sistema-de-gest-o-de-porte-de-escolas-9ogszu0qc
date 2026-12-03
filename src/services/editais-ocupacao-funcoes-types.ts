/**
 * Tipos e validações do módulo "Editais de Ocupação de Funções".
 * Separam o modelo de dados do acesso ao Supabase.
 */

export interface EditalOcupacaoFuncao {
  id: string
  identificador: string | null
  titulo: string
  data_inicio_inscricao: string
  data_termino_inscricao: string
  created_at: string
  updated_at: string
}

export interface SalvarEditalOcupacaoInput {
  id?: string
  titulo: string
  data_inicio_inscricao: string
  data_termino_inscricao: string
  funcao_ids: string[]
}

/** Validação: título obrigatório, datas presentes e coerentes. */
export const validarEditalOcupacao = (input: SalvarEditalOcupacaoInput): string | null => {
  if (!input.titulo || !input.titulo.trim()) return 'Informe o título do edital.'
  if (!input.data_inicio_inscricao) return 'Informe a data de início das inscrições.'
  if (!input.data_termino_inscricao) return 'Informe a data de término das inscrições.'
  if (input.data_termino_inscricao < input.data_inicio_inscricao)
    return 'A data de término das inscrições deve ser igual ou posterior à data de início.'
  return null
}
