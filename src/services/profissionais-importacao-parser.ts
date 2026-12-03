/**
 * Normalização e classificação dos TÍTULOS DE PÓS-GRADUAÇÃO lato sensu das
 * colunas ESPECIALIDADE_1/2/3 do XLSX de profissionais da CAME.
 *
 * Regras (decisões do usuário):
 * - Cada profissional recebe ATÉ 3 títulos de pós como FORMAÇÃO (texto
 *   normalizado, sem horas/observações no título).
 * - O catálogo `especializacoes` NUNCA é alterado (mantém os 4 registros:
 *   Artes, Educação Especial, Educação Física e Inglês).
 * - Classificação: (a) célula inválida (número solto, nome de instituição)
 *   vai para a LISTA DE EXCEÇÃO e não é gravada; (b) título fora da educação
 *   é gravado como formação MAS não atribui especialidade; (c) título da
 *   educação é gravado como formação e, quando casa CLARAMENTE com uma das 4
 *   especialidades do catálogo, alimenta também a especialidade de atuação.
 *   Correspondência ambígua não atribui especialidade.
 */

/** Correção dos typos recorrentes mapeados nas análises do arquivo da CAME. */
export const MAPA_TYPOS_TITULO: Array<[RegExp, string]> = [
  [/\bintectual\b/gi, 'intelectual'],
  [/\bpsicodagogia\b/gi, 'psicopedagogia'],
  [/\bpráricas\b/gi, 'práticas'],
  [/\bdeficiencia\b/gi, 'deficiência'],
  [/\bteecnologias\b/gi, 'tecnologias'],
  [/\balfabetizaçao\b/gi, 'alfabetização'],
  [/\balfabetizção\b/gi, 'alfabetização'],
  [/\bbáscia\b/gi, 'básica'],
  [/\bcínica\b/gi, 'clínica'],
  [/\bpsicomotrocidade\b/gi, 'psicomotricidade'],
  [/\bmwtodologia\b/gi, 'metodologia'],
  [/\badmiistração\b/gi, 'administração'],
  [/\babrangencia\b/gi, 'abrangência'],
  [/\bpratica\/pedagogica\b/gi, 'prática/pedagógica'],
  [/\bpratica\b/gi, 'prática'],
  [/\bpedagogica\b/gi, 'pedagógica'],
]

/** Remove sufixos de instituição (célula que só contém o nome da faculdade). */
const SUFIXOS_INSTITUICAO =
  /(faculdade|universidade|centro universit[aá]rio|instituto federal|instituto|escola de|pós[- ]?gradua[çc][ãa]o|lato sensu|cursos? livres?|mba|ifpr|uemg|unopar|uniciv|fipen|facuminas|minas faculdade)/i

export interface TituloNormalizado {
  /** Título pronto para gravar (sem horas/observações, caixa padrão Título). */
  titulo: string
  /** Horas detectadas na célula (ex.: 360), se houver. */
  horas: number | null
  /** Observação extraída da célula (ex.: "NÃO APRESENTOU MONOGRAFIA", "versão 2011/2012"). */
  observacao: string | null
  /** Texto original da célula, para conferência na lista de exceção. */
  original: string
}

export type ClassificacaoTitulo =
  | 'INVALIDO_EXCECAO'
  | 'FORA_DA_EDUCACAO'
  | 'EDUCACAO_SEM_ESPECIALIDADE'
  | 'EDUCACAO_COM_ESPECIALIDADE'

export const ROTULOS_CLASSIFICACAO: Record<ClassificacaoTitulo, string> = {
  INVALIDO_EXCECAO: 'Exceção (inválido)',
  FORA_DA_EDUCACAO: 'Fora da educação',
  EDUCACAO_SEM_ESPECIALIDADE: 'Educação (sem especialidade)',
  EDUCACAO_COM_ESPECIALIDADE: 'Educação (com especialidade)',
}

const NOMES_ESPECIALIDADES = ['Educação Especial', 'Educação Física', 'Artes', 'Inglês'] as const

/**
 * Padrões que identificam CLARAMENTE uma das 4 especialidades do catálogo.
 * Ambígua (casa com mais de um grupo, ou texto genérico demais) não atribui.
 */
const PADROES_ESPECIALIDADE: Record<(typeof NOMES_ESPECIALIDADES)[number], RegExp[]> = {
  'Educação Especial': [
    /educa[çc][ãa]o especial/,
    /defici[êe]ncia (intelectual|f[íi]sica|m[úu]ltipla|visual)/,
    /surdez|libras|bilinguismo.*surdo|surdos/,
    /\btea\b|transtorno do espectro autista|tgd/,
    /\baee\b|atendimento educacional especializado/,
    /sala (de recursos )?multifuncional/,
    /educa[çc][ãa]o inclusiva/,
    /educa[çc][ãa]o especial.*(intelectual|f[íi]sica|m[úu]ltipla|visual|surdez|libras|tea|tgd|aee)/,
  ],
  'Educação Física': [/educa[çc][ãa]o f[íi]sica/, /ed\s*f[íi]sica/],
  Artes: [
    /artes? (e|na|visuais|visuais na) educ/,
    /arte[- ]?educa[çc][ãa]o/,
    /arte e educa[çc][ãa]o/,
    /educa[çc][ãa]o (art[íi]stica|musical)/,
    /artes visuais/,
    /arteterapia/,
    /\barterapia\b/,
    /metodologia do ensino das artes/,
    /artes\b/,
  ],
  Inglês: [
    /ensino (de|do|da) ingl[êe]s/,
    /did[áa]tica (do|de) ingl[êe]s/,
    /l[íi]ngua inglesa/,
    /l[íi]nguas estrangeiras/,
    /ingl[êe]s/,
  ],
}

/** Aplica correções de typos, padroniza caixa e espaços de um título. */
export function corrigirTyposETitulo(texto: string): string {
  let t = texto
  for (const [padrao, substituto] of MAPA_TYPOS_TITULO) {
    t = t.replace(padrao, substituto)
  }
  // Colapsa espaços múltiplos e trim
  t = t.replace(/\s+/g, ' ').trim()
  // Padroniza caixa: primeira letra maiúscula, restante minúsculo, preservando
  // siglas conhecidas (AEE, TEA, TGD, Libras, SUAS, MBA).
  t = t.toLowerCase()
  t = t.replace(/(^|[\s(\-/]) (\p{L})/gu, '$1$2')
  t = t.replace(/(^\p{L})|([\s\-/(]\p{L})/gu, (m) => m.toUpperCase())
  t = t
    .replace(/\baee\b/gi, 'AEE')
    .replace(/\btea\b/gi, 'TEA')
    .replace(/\btgd\b/gi, 'TGD')
    .replace(/\blibras\b/gi, 'Libras')
    .replace(/\bsuas\b/gi, 'SUAS')
    .replace(/\bmba\b/gi, 'MBA')
    .replace(/\bifpr\b/gi, 'IFPR')
  return t
}

/**
 * Separa horas e observações embutidas do título (ex.: "(360 horas)",
 * "480 - horas", "NÃO APRESENTOU MONOGRAFIA", "versão 2011/2012").
 */
export function separarTituloHorasObservacao(celula: string): TituloNormalizado {
  const original = celula.trim()
  let trabalho = original

  // Horas: "(360 horas)", "480 - horas", "360h", "1000 horas/aula"
  let horas: number | null = null
  const padraoHoras = /\(?\b(\d{2,4})\s*(?:-|–)?\s*(?:horas?\/?aula|horas?|hs?|h)\b\)?:?/gi
  trabalho = trabalho.replace(padraoHoras, (m, num) => {
    const n = parseInt(num, 10)
    if (n >= 20 && n <= 2000) {
      horas = n
      return ''
    }
    return m
  })

  // Observações conhecidas (removidas do título e guardadas em campo próprio)
  const observacoes: string[] = []
  const padroesObservacao = [
    /n[ãa]o apresentou monografia/gi,
    /monografia pendente/gi,
    /vers[ãa]o \d{4}(\/\d{2,4})?/gi,
    /incompleto/gi,
    /cursando/gi,
    /trancado/gi,
  ]
  for (const padrao of padroesObservacao) {
    trabalho = trabalho.replace(padrao, (m) => {
      const limpo = m.replace(/\s+/g, ' ').trim()
      if (limpo) observacoes.push(limpo)
      return ''
    })
  }

  let titulo = corrigirTyposETitulo(trabalho)
  return {
    titulo,
    horas,
    observacao: observacoes.length ? observacoes.join('; ') : null,
    original,
  }
}

/** true quando a célula NÃO é um título de pós (exceção: não grava). */
export function isCelulaInvalida(titulo: string): boolean {
  const t = titulo.trim()
  if (!t) return true
  // Número solto ou algo que começa com dígitos e não tem letras suficientes
  const soDigitos = t.replace(/[^\d]/g, '')
  if (
    soDigitos.length >= 2 &&
    soDigitos.length === t.replace(/[^\d\s]/g, '').length &&
    /[\d]/.test(t[0])
  ) {
    // células como "6", "2018", "2018 - 1"
    return true
  }
  const letras = t.replace(/[^a-zA-ZÀ-ÿ]/g, '')
  if (letras.length < 5) return true // não tem conteúdo textual suficiente
  // Nome de instituição (sem título de curso): contém sufixo e não tem "de/do/da/curso"
  const temSufixoInstituicao = SUFIXOS_INSTITUICAO.test(t)
  const temIndicadorCurso =
    /\b(ensino|educa|metodologia|gest[ãa]o|artes?|f[íi]sica|especial|ingl[êe]s|literatura|infantil|fundamental|surdez|libras|psicopedagogia|alfabetiza)/i.test(
      t,
    )
  if (temSufixoInstituicao && !temIndicadorCurso) return true
  return false
}

/** Detecta o título FORA da educação (regra 3b do usuário). */
export function isTituloForaDaEducacao(titulo: string): boolean {
  const t = titulo.toLowerCase()
  const padroesFora = [
    /oncologia/,
    /hematologia/,
    /sa[úu]de mental/,
    /sa[úu]de p[úu]blica/,
    /sa[úu]de coletiva/,
    /psicologia da sa[úu]de/,
    /comportamento alimentar/,
    /administra[çc][ãa]o de marketing/,
    /marketing e propaganda/,
    /ret[óo]rica/,
    /orat[óo]ria/,
    /fotografia/,
    /planejamento ambiental/,
    /gest[ãa]o ambiental/,
    /auditoria ambiental/,
    /trabalho social com fam[íi]lias/,
    /servi[çc]o social e gest[ãa]o do suas/,
    /teologia/,
    /hist[óo]ria das religi[õo]es/,
    /terapia ocupacional/,
    /acupuntura/,
    /nutri[çc][ãa]o/,
    /fisiologia/,
    /\bfutsal\b/,
    /treinamento desportivo/,
    /museografia/,
    /\bmarketing\b/,
    /bibliotec[áa]rio escolar/,
    /gest[ãa]o no tr[âa]nsito/,
  ]
  return padroesFora.some((p) => p.test(t))
}

/**
 * Tenta casar o título com UMA das 4 especialidades do catálogo.
 * Retorna o nome quando a correspondência é clara, ou null quando é ambígua
 * (casa com mais de um grupo) ou não casa com nenhuma.
 */
export function casarEspecialidade(titulo: string): string | null {
  const t = titulo.toLowerCase()
  const achados: string[] = []
  for (const nome of NOMES_ESPECIALIDADES) {
    if (PADROES_ESPECIALIDADE[nome].some((p) => p.test(t))) {
      achados.push(nome)
    }
  }
  // Ambígua: casa com mais de uma especialidade ao mesmo tempo
  if (achados.length !== 1) return null
  return achados[0]
}

/** Processa UMA célula bruta das colunas ESPECIALIDADE_n para o resultado final. */
export function processarCelulaTitulo(celulaBruta: string | null | undefined): {
  classificacao: ClassificacaoTitulo
  normalizado: TituloNormalizado
  especialidadeAtribuida: string | null
  motivoExcecao: string | null
} {
  const normalizado = separarTituloHorasObservacao(String(celulaBruta ?? ''))
  if (!normalizado.titulo || isCelulaInvalida(normalizado.titulo)) {
    return {
      classificacao: 'INVALIDO_EXCECAO',
      normalizado,
      especialidadeAtribuida: null,
      motivoExcecao: normalizado.titulo
        ? 'Célula não parece um título de pós-graduação (número/instituição).'
        : 'Célula vazia.',
    }
  }
  if (isTituloForaDaEducacao(normalizado.titulo)) {
    return {
      classificacao: 'FORA_DA_EDUCACAO',
      normalizado,
      especialidadeAtribuida: null,
      motivoExcecao: null,
    }
  }
  const especialidade = casarEspecialidade(normalizado.titulo)
  return {
    classificacao:
      especialidade != null ? 'EDUCACAO_COM_ESPECIALIDADE' : 'EDUCACAO_SEM_ESPECIALIDADE',
    normalizado,
    especialidadeAtribuida: especialidade,
    motivoExcecao: null,
  }
}
