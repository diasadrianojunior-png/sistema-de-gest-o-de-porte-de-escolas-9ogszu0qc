/**
 * Motor de casamento por semelhança — usado pela Importação de Vagas para
 * TITULAR/OCUPANTE (nomes), UNIDADE_ESCOLAR, FUNÇÃO e CARGO.
 *
 * Comparação em camadas:
 *   1) igualdade normalizada → score 1;
 *   2) contenção de tokens (todos os tokens de um lado existem no outro —
 *      cobre "JOAO M SILVA" vs "JOAO MACHADO SILVA" e siglas/prefixos);
 *   3) similaridade de edição (Levenshtein normalizado, sem dependência nova).
 *
 * Nunca grava nada: apenas DEVOLVE candidatos ordenados por score. O usuário
 * confirma na prévia (pré-seleção automática só quando há um único candidato
 * com score ≥ SCORE_SUGESTAO_AUTOMATICA).
 */

/** Score mínimo para o registro entrar na lista de candidatos. */
export const SCORE_MINIMO_CANDIDATO = 0.8
/** Candidato único com score ≥ deste valor já vem pré-selecionado na prévia. */
export const SCORE_SUGESTAO_AUTOMATICA = 0.92

export interface CandidatoSemelhanca<T> {
  item: T
  score: number
  /** Nome bruto (não normalizado) do candidato — para exibir na prévia. */
  bruto: string
}

/** Catálogo pré-processado para busca por semelhança. */
export interface ComparadorSemelhanca<T> {
  /** Candidatos com score ≥ scoreMinimo, do melhor para o pior. */
  listar(valor: string, scoreMinimo?: number): CandidatoSemelhanca<T>[]
}

/**
 * Cria um comparador a partir de um catálogo: normaliza os nomes uma única
 * vez e extrai o conjunto de tokens (também uma única vez por execução).
 */
export function criarComparadorSemelhanca<T>(
  itens: readonly T[],
  getNome: (item: T) => string | null | undefined,
): ComparadorSemelhanca<T> {
  const entradas = (itens || [])
    .map((item) => {
      const bruto = (getNome(item) || '').trim()
      const chave = normalizarChaveLocal(bruto)
      return { item, bruto, chave, tokens: tokensDe(chave) }
    })
    .filter((e) => e.chave !== '')

  return {
    listar(valor: string, scoreMinimo: number = SCORE_MINIMO_CANDIDATO): CandidatoSemelhanca<T>[] {
      const alvo = normalizarChaveLocal(valor)
      if (alvo === '') return []
      const tokensAlvo = tokensDe(alvo)
      if (tokensAlvo.length === 0) return []

      const candidatos: CandidatoSemelhanca<T>[] = []
      for (const e of entradas) {
        const score = pontuar(alvo, tokensAlvo, e.chave, e.tokens)
        if (score >= scoreMinimo) candidatos.push({ item: e.item, score, bruto: e.bruto })
      }
      candidatos.sort((a, b) => b.score - a.score || a.bruto.localeCompare(b.bruto, 'pt-BR'))
      return candidatos
    },
  }
}

/** Igualdade normalizada (camada 1) — usada quando o chamador quer só o exato. */
export function casamentoExato<T>(comparador: ComparadorSemelhanca<T>, valor: string): T | null {
  const alvo = normalizarChaveLocal(valor)
  if (alvo === '') return null
  const achado = comparador.listar(alvo, 1)
  return achado.length > 0 && achado[0].score === 1 ? achado[0].item : null
}

/** Formata o score (0..1) como percentual inteiro para exibição na prévia. */
export function formatarScore(score: number): string {
  return `${Math.round(score * 100)}%`
}

// ---------------------------------------------------------------------------
// Internos
// ---------------------------------------------------------------------------

function normalizarChaveLocal(valor: string): string {
  return (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/&/g, ' E ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

/** Quebra em tokens, descartando artigos/partículas sem valor de identidade. */
function tokensDe(chave: string): string[] {
  const ignorar = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'EM', 'A', 'O', 'Nº'])
  return chave.split(' ').filter((t) => t !== '' && !ignorar.has(t))
}

function pontuar(alvo: string, tokensAlvo: string[], ref: string, tokensRef: string[]): number {
  // Camada 1: igualdade normalizada.
  if (alvo === ref) return 1

  // Camada 2: contenção de tokens (direção mais fraca conta menos).
  const covAlvo = cobertura(tokensAlvo, tokensRef)
  const covRef = cobertura(tokensRef, tokensAlvo)
  if (covAlvo === 1) return 0.98
  if (covRef === 1) return 0.95

  // Camada 3: similaridade de edição (Levenshtein normalizado).
  const edi = 1 - levenshtein(alvo, ref) / Math.max(alvo.length, ref.length)
  if (edi >= 0.9 && covAlvo >= 0.5) return edi * 0.96
  return Math.max(edi * 0.9, ((covAlvo + covRef) / 2) * 0.85)
}

/** Fração dos tokens de A que existem em B. */
function cobertura(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0) return 0
  const setB = new Set(tokensB)
  let achados = 0
  for (const t of tokensA) if (setB.has(t)) achados++
  return achados / tokensA.length
}

/** Distância de Levenshtein com duas linhas (sem dependência externa). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let anterior = new Array<number>(b.length + 1)
  let atual = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) anterior[j] = j
  for (let i = 1; i <= a.length; i++) {
    atual[0] = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= b.length; j++) {
      const custo = ca === b.charCodeAt(j - 1) ? 0 : 1
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo)
    }
    const troca = anterior
    anterior = atual
    atual = troca
  }
  return anterior[b.length]
}
