/**
 * Importação de Profissionais — detecção de CPFs problemáticos na PRÉVIA.
 *
 * Camada 2 (conveniência): avisa ANTES de gravar. Detecta:
 *   1. CPF repetido DENTRO do próprio arquivo (linhas com e-mails diferentes
 *      não foram agrupadas → a RPC recusaria o lote inteiro);
 *   2. CPF já cadastrado para OUTRO profissional (a RPC recusaria o lote);
 *   3. CPF já cadastrado para o PRÓPRIO profissional do e-mail da linha
 *      (caminho de ATUALIZAÇÃO — permitido, sem conflito na gravação).
 *
 * Normalização por DÍGITOS (ignora máscara), igual à RPC no banco. A coluna
 * `cpf` do cadastro pode estar mascarada, então a comparação é feita em JS
 * após trazer os candidatos do banco.
 */

import { supabase } from '@/lib/supabase/client'
import type { LinhaPreviaImportacao } from './profissionais-importacao'

export type TipoConflitoCpf = 'NO_ARQUIVO' | 'JA_CADASTRADO' | 'ATUALIZACAO_PROPRIO'

export interface ConflitoCpf {
  cpfFormatado: string
  tipo: TipoConflitoCpf
  /** Linhas afetadas, com o candidato da planilha. */
  linhas: Array<{ linha: number; nome: string; email: string }>
  /** Dono atual do CPF no cadastro (quando tipo ≠ NO_ARQUIVO). */
  cadastrado?: { nome: string | null; email: string | null }
}

export const ROTULO_TIPO_CONFLITO_CPF: Record<TipoConflitoCpf, string> = {
  NO_ARQUIVO: 'Duplicado no arquivo',
  JA_CADASTRADO: 'CPF já cadastrado',
  ATUALIZACAO_PROPRIO: 'Atualização (CPF do próprio e-mail)',
}

export interface ResultadoDeteccaoCpf {
  conflitos: ConflitoCpf[]
  /** Mapa linha do arquivo → tipos de conflito, para sinalizar linha a linha. */
  mapaPorLinha: Map<number, Set<TipoConflitoCpf>>
}

/** Mantém apenas dígitos (ignora máscara/pontos/traços). */
export function apenasDigitosCpf(valor: string | null | undefined): string {
  return (valor ?? '').replace(/\D/g, '')
}

/** Formata 11 dígitos como 000.000.000-00; devolve o original caso contrário. */
export function formatarCpf(valor: string): string {
  const d = apenasDigitosCpf(valor)
  if (d.length !== 11) return valor || '(sem CPF)'
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** Traz os profissionais cadastrados (cpf, nome, e-mail) paginando até esgotar. */
async function carregarCadastrados(): Promise<
  Array<{ nome: string | null; email: string | null; cpfDig: string }>
> {
  const TAM_PAGINA = 1000
  const saida: Array<{ nome: string | null; email: string | null; cpfDig: string }> = []
  let de = 0
  for (;;) {
    const { data, error } = await supabase
      .from('profissionais')
      .select('nome, email_profissional, cpf')
      .not('cpf', 'is', null)
      .range(de, de + TAM_PAGINA - 1)
    if (error) throw error
    for (const p of (data ?? []) as Array<{
      nome: string | null
      email_profissional: string | null
      cpf: string | null
    }>) {
      const cpfDig = apenasDigitosCpf(p.cpf)
      if (cpfDig) saida.push({ nome: p.nome, email: p.email_profissional, cpfDig })
    }
    if (!data || data.length < TAM_PAGINA) break
    de += TAM_PAGINA
  }
  return saida
}

/**
 * Detecta os conflitos de CPF da prévia.
 * `signal` aborta quando o componente desmonta (evita setState pós-desmonte).
 */
export async function detectarConflitosCpf(
  linhas: LinhaPreviaImportacao[],
  signal?: AbortSignal,
): Promise<ResultadoDeteccaoCpf> {
  // ---- 1. Duplicidades dentro do próprio arquivo -------------------------
  const porCpf = new Map<string, LinhaPreviaImportacao[]>()
  for (const l of linhas) {
    const d = apenasDigitosCpf(l.cpf)
    if (!d) continue
    const lista = porCpf.get(d)
    if (lista) lista.push(l)
    else porCpf.set(d, [l])
  }

  const conflitos: ConflitoCpf[] = []
  const mapaPorLinha = new Map<number, Set<TipoConflitoCpf>>()

  const marcar = (l: LinhaPreviaImportacao, tipo: TipoConflitoCpf) => {
    const flags = mapaPorLinha.get(l.linha) ?? new Set<TipoConflitoCpf>()
    flags.add(tipo)
    mapaPorLinha.set(l.linha, flags)
  }

  for (const [cpf, grupo] of porCpf) {
    if (grupo.length > 1) {
      conflitos.push({
        cpfFormatado: formatarCpf(cpf),
        tipo: 'NO_ARQUIVO',
        linhas: grupo.map((l) => ({ linha: l.linha, nome: l.nome, email: l.email })),
      })
      for (const l of grupo) marcar(l, 'NO_ARQUIVO')
    }
  }

  if (signal?.aborted) return { conflitos, mapaPorLinha }

  // ---- 2. CPFs já cadastrados (uma única consulta paginada, por dígitos) --
  if (porCpf.size > 0) {
    let cadastrados: Array<{ nome: string | null; email: string | null; cpfDig: string }>
    try {
      cadastrados = await carregarCadastrados()
    } catch {
      // Sem a consulta a detecção perde precisão — mas a RPC continua
      // recusando na gravação. A prévia não deve travar por isso.
      return { conflitos, mapaPorLinha }
    }
    if (signal?.aborted) return { conflitos, mapaPorLinha }

    const mapaCadastro = new Map<string, { nome: string | null; email: string | null }>()
    for (const c of cadastrados) if (!mapaCadastro.has(c.cpfDig)) mapaCadastro.set(c.cpfDig, c)

    for (const [cpf, grupo] of porCpf) {
      const cadastrado = mapaCadastro.get(cpf)
      if (!cadastrado) continue
      const emailCad = (cadastrado.email ?? '').trim().toLowerCase()
      for (const l of grupo) {
        const emailLinha = (l.email ?? '').trim().toLowerCase()
        const tipo: TipoConflitoCpf =
          emailLinha !== '' && emailLinha === emailCad ? 'ATUALIZACAO_PROPRIO' : 'JA_CADASTRADO'
        marcar(l, tipo)
      }
      const algumProprio = grupo.some((l) => {
        const emailLinha = (l.email ?? '').trim().toLowerCase()
        return emailLinha !== '' && emailLinha === emailCad
      })
      const grupoConflito = algumProprio
        ? grupo.filter((l) => (l.email ?? '').trim().toLowerCase() !== emailCad)
        : grupo
      if (grupoConflito.length > 0) {
        conflitos.push({
          cpfFormatado: formatarCpf(cpf),
          tipo: 'JA_CADASTRADO',
          linhas: grupoConflito.map((l) => ({ linha: l.linha, nome: l.nome, email: l.email })),
          cadastrado: { nome: cadastrado.nome, email: cadastrado.email },
        })
      }
    }
  }

  return { conflitos, mapaPorLinha }
}
