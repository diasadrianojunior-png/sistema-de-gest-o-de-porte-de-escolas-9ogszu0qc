/**
 * Importação de Vagas 2026 — parser/classificação do XLSX da Câmbé e fluxo de
 * gravação/reversão server-side (RPCs importar_vagas_lote / reverter_importacao_vagas).
 *
 * XLSX esperado (colunas): CODIGO, ANO_LETIVO, UNIDADE_ESCOLAR, CARGO, FUNCAO,
 * PERIODO, MODALIDADE, STATUS, TITULAR, OCUPANTE, TURMA. Matrícula/Nome/Gênero
 * seguem aceitos (opcional) para planilhas antigas. A pré-visualização é
 * OBRIGATÓRIA antes de gravar.
 * Regra central: o status gravado da vaga decorre EXCLUSIVAMENTE do OCUPANTE
 * resolvido (resolvido → OCUPADA + vínculo em profissional_vagas; vazio/ambíguo/
 * inexistente → ABERTA). O STATUS da planilha é apenas informativo e NUNCA gera
 * exceção. TITULAR é só referência (profissional_titular_id) — NÃO gera vínculo.
 */
import { supabase } from '@/lib/supabase/client'
import { getCargos, getFuncoes } from '@/services/apoio'
import { getUnidadesEscolares } from '@/services/unidades-escolares'
import { carregarSheetJS } from '@/services/profissionais-importacao'
import { normalizarTexto } from '@/components/LocalizacaoUnidadeSection'
import type { Cargo, Funcao, UnidadeEscolar } from '@/types/gestao-escolar'

export const COLUNAS_ESPERADAS_VAGAS = [
  'CODIGO',
  'ANO_LETIVO',
  'UNIDADE_ESCOLAR',
  'CARGO',
  'FUNCAO',
  'PERIODO',
  'MODALIDADE',
  'STATUS',
  'TITULAR',
  'OCUPANTE',
  'TURMA',
] as const

export type ExcecaoImportacaoVaga = {
  campo: 'CARGO' | 'FUNCAO' | 'ESCOLA' | 'GENERO' | 'TITULAR' | 'OCUPANTE' | 'GERAL'
  original: string
  motivo: string
}

export type LinhaPreviaVagas = {
  linha: number
  /** Opcional: só existe em planilhas antigas (MATRICULA/NOME). */
  matricula: string
  nome: string
  genero: string
  /** CODIGO da planilha — vira codigo_origem (idempotência da reimportação). */
  codigo: string
  anoLetivoPlanilha: string
  cargoOriginal: string
  funcaoOriginal: string
  escola: string
  vinculo: string
  cargaHoraria: string
  cargoResolvido: string
  cargoId: string | null
  funcaoResolvida: string
  funcaoId: string | null
  turma: string
  /** Período normalizado (MANHA/TARDE/INTEGRAL/NOITE; '' = Geral/NULL). */
  periodo: string
  periodoPlanilha: string
  /** Modalidade normalizada (FIXO/ITINERANTE). */
  modalidade: string
  modalidadePlanilha: string
  /** STATUS da planilha — apenas informativo, nunca define o status da vaga. */
  statusPlanilha: string
  /** Status resultante da vaga: decorre SÓ do ocupante resolvido. */
  statusResultante: 'OCUPADA' | 'ABERTA'
  titularNome: string
  titularResolvido: string
  titularId: string | null
  ocupanteNome: string
  ocupanteResolvido: string
  ocupanteId: string | null
  excecoes: ExcecaoImportacaoVaga[]
}

export type PreviaImportacaoVagas = {
  arquivoNome: string
  linhas: LinhaPreviaVagas[]
  totalLinhas: number
  comFuncao: number
  semFuncaoSoTurma: number
  comOcupante: number
  /** ANO_LETIVO único da planilha (sugestão para a tela; o usuário prevalece). */
  anoLetivoSugerido: number | null
  excecoes: number
  porFuncao: { funcao: string; quantidade: number }[]
}

export type ResultadoGravacaoVagas = {
  lote_id: string
  total_linhas: number
  vagas_novas: number
  vagas_atualizadas: number
  sem_funcao: number
  sem_profissional: number
  excecoes: number
}

export type LoteImportacaoVagas = {
  id: string
  codigo: string
  arquivo_nome: string
  total_linhas: number
  vagas_novas: number
  vagas_atualizadas: number
  sem_funcao: number
  sem_profissional: number
  excecoes: number
  status: string
  usuario_nome: string
  usuario_email: string
  created_at: string
}

type VagaLinhaPayload = {
  linha: string
  codigo_origem: string
  ano_letivo: number | ''
  unidade_nome: string
  cargo_id: string | null
  funcao_id: string | null
  funcao_texto: string
  periodo: string
  modalidade: string
  status: string
  titular_id: string | null
  titular_nome: string
  ocupante_id: string | null
  ocupante_nome: string
  turma_nome: string
  observacao: string
  excecoes: ExcecaoImportacaoVaga[]
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

const normalizarChave = (valor: string): string =>
  normalizarTexto(String(valor ?? ''))
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()

const apenasDigitos = (valor: string): string => String(valor ?? '').replace(/\D/g, '')

/** Números de linha do Excel vêm como "3.º ANO", "1o ANO", "3°ANO" etc. */
const normalizarNumeroAno = (valor: string): string =>
  normalizarChave(valor)
    .replace(/[.º°O]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const ANO_POR_EXTENSO: Record<string, string> = {
  PRIMEIRO: '1',
  SEGUNDO: '2',
  TERCEIRO: '3',
  QUARTO: '4',
  QUINTO: '5',
}

const normalizarAnoTurma = (valor: string): string => {
  const base = normalizarNumeroAno(valor)
  const m = base.match(/^(\d)\s*ANO$/)
  if (m) return `${m[1]} ANO`
  const extenso = base.match(/^(PRIMEIRO|SEGUNDO|TERCEIRO|QUARTO|QUINTO)\s*ANO$/)
  if (extenso) return `${ANO_POR_EXTENSO[extenso[1]]} ANO`
  return base
}

const rotuloCargo = (cargo: { codigo: string; nome: string }): string =>
  `${cargo.codigo} — ${cargo.nome}`

/* ------------------------------------------------------------------ */
/* PERÍODO, MODALIDADE, STATUS (informativo) e resolução de nomes      */
/* ------------------------------------------------------------------ */

const MAPA_PERIODO: Record<string, string> = {
  MANHA: 'MANHA',
  MATUTINO: 'MANHA',
  TARDE: 'TARDE',
  VESPERTINO: 'TARDE',
  INTEGRAL: 'INTEGRAL',
  NOITE: 'NOITE',
  NOTURNO: 'NOITE',
}

/** PERIODO da planilha → valor do catálogo (MANHA/TARDE/INTEGRAL/NOITE); '' = Geral (NULL). */
const normalizarPeriodo = (valor: string): string => MAPA_PERIODO[normalizarChave(valor)] ?? ''

/** MODALIDADE da planilha: "Fixo"→FIXO (padrão), "Itinerante"→ITINERANTE. */
const normalizarModalidade = (valor: string): string => {
  const chave = normalizarChave(valor)
  return chave.startsWith('ITIN') ? 'ITINERANTE' : 'FIXO'
}

/** STATUS da planilha normalizado só para exibição — NUNCA define o status da vaga. */
const normalizarStatusPlanilha = (valor: string): string => {
  const chave = normalizarChave(valor)
  if (!chave) return ''
  if (chave.startsWith('PREENCH') || chave.startsWith('OCUP')) return 'Preenchida'
  if (chave.startsWith('ABERT') || chave.startsWith('VAG')) return 'Aberta'
  return chave
}

export type ProfissionalResolvido = { id: string; nome: string }

/** Mapa nome normalizado → profissionais ativos (para resolver TITULAR/OCUPANTE). */
const construirIndiceProfissionais = (profs: ProfissionalResolvido[]) => {
  const mapa = new Map<string, ProfissionalResolvido[]>()
  for (const p of profs) {
    const chave = normalizarChave(p.nome)
    if (!chave) continue
    const lista = mapa.get(chave)
    if (lista) lista.push(p)
    else mapa.set(chave, [p])
  }
  return mapa
}

/**
 * Resolve um nome de TITULAR/OCUPANTE contra os profissionais ativos.
 * Comparação tolerante a case/acento/espaços (normalizarChave).
 * - 1 correspondência → resolvido;
 * - mais de uma → ambíguo (exceção — o usuário decide por linha);
 * - nenhuma → inexistente (exceção). Sem resolução a vaga permanece ABERTA.
 */
const resolverProfissionalPorNome = (
  nome: string,
  indice: Map<string, ProfissionalResolvido[]>,
): { profissional: ProfissionalResolvido | null; motivo: string } => {
  const chave = normalizarChave(nome)
  if (!chave) return { profissional: null, motivo: '' }
  const lista = indice.get(chave) ?? []
  if (lista.length === 1) return { profissional: lista[0], motivo: '' }
  if (lista.length > 1) {
    return {
      profissional: null,
      motivo: `Nome ambíguo: ${lista.length} profissionais ativos com este nome — decidir manualmente`,
    }
  }
  return {
    profissional: null,
    motivo: 'Profissional não encontrado entre os profissionais ativos do cadastro',
  }
}

/* ------------------------------------------------------------------ */
/* Classificação de CARGO                                              */
/* ------------------------------------------------------------------ */

/** Exceções literais de CARGO (nunca casam com catálogo). */
const isCargoExcecaoLiteral = (valor: string): boolean => {
  const v = normalizarChave(valor)
  return v === '6' || v === 'MARIA'
}

/** "Cargo Comissionado": cargo fica vazio — a decisão vem da FUNCAO. */
const isCargoComissionado = (valor: string): boolean =>
  normalizarChave(valor).startsWith('CARGO COMISSIONADO')

const CARGOS_SEM_SUFIXO: Record<
  string,
  { masculino: string; feminino: string; semGenero?: string }
> = {
  'AGENTE ED. I': {
    masculino: 'AGENTE EDUCACIONAL I MASC.',
    feminino: 'AGENTE EDUCACIONAL I FEM.',
  },
  'AGENTE EDUCACIONAL I': {
    masculino: 'AGENTE EDUCACIONAL I MASC.',
    feminino: 'AGENTE EDUCACIONAL I FEM.',
  },
  'SERVICOS GERAIS': {
    masculino: 'AUXILIAR DE SERVICOS GERAIS MASCULINO',
    feminino: 'AUXILIAR DE SERVICOS GERAIS FEMININO',
  },
  'AUXILIAR DE SERVICOS GERAIS': {
    masculino: 'AUXILIAR DE SERVICOS GERAIS MASCULINO',
    feminino: 'AUXILIAR DE SERVICOS GERAIS FEMININO',
  },
}

const SUFIXO_MASCULINO = ['MASCULINO', 'MASC.', 'MASC', 'M', 'MASCULINOS']
const SUFIXO_FEMININO = ['FEMININO', 'FEM.', 'FEM', 'F', 'FEMININOS']

const casarCargoNoCatalogo = (
  valor: string,
  genero: string,
  cargos: Cargo[],
): { cargo: Cargo | null; motivo?: string } => {
  const chave = normalizarChave(valor)
  if (!chave) return { cargo: null }

  // 1) Dedução de gênero para cargos sem sufixo ("Agente Ed. I", "Serviços Gerais")
  const semSufixo = CARGOS_SEM_SUFIXO[chave]
  if (semSufixo) {
    const g = normalizarChave(genero)
    const alvo = g.startsWith('M')
      ? semSufixo.masculino
      : g.startsWith('F')
        ? semSufixo.feminino
        : semSufixo.masculino
    const achou = cargos.find((c) => normalizarChave(c.nome) === alvo)
    if (achou) return { cargo: achou }
    return {
      cargo: null,
      motivo: `Cargo sem sufixo e gênero "${genero}" sem correspondência no catálogo`,
    }
  }

  // 2) Casamento direto/normalizado
  const direto = cargos.find((c) => normalizarChave(c.nome) === chave)
  if (direto) return { cargo: direto }

  // 3) Casamento pelo início do nome (ex.: "Auxiliar de Serviços Gerais - Feminino")
  const parcial = cargos.find((c) => normalizarChave(c.nome).startsWith(chave))
  if (parcial) return { cargo: parcial }

  return { cargo: null, motivo: `Cargo "${valor}" não encontrado no catálogo de cargos` }
}

const classificarCargo = (
  valor: string,
  genero: string,
  cargos: Cargo[],
): { cargo: Cargo | null; excecao?: ExcecaoImportacaoVaga } => {
  const original = String(valor ?? '').trim()
  if (!original) return { cargo: null }

  if (isCargoExcecaoLiteral(original)) {
    return {
      cargo: null,
      excecao: {
        campo: 'CARGO',
        original,
        motivo: 'Valor sem correspondência no catálogo — decidir manualmente',
      },
    }
  }
  if (isCargoComissionado(original)) {
    return { cargo: null } // decisão vem da FUNCAO
  }
  const r = casarCargoNoCatalogo(original, genero, cargos)
  if (r.cargo) return { cargo: r.cargo }
  return {
    cargo: null,
    excecao: {
      campo: 'CARGO',
      original,
      motivo: r.motivo ?? 'Cargo sem correspondência no catálogo',
    },
  }
}

/* ------------------------------------------------------------------ */
/* Classificação de FUNÇÃO                                             */
/* ------------------------------------------------------------------ */

const SUFIXO_READAPTADO = /[-–]\s*READAPTAD[OA]/i

/** Valores de FUNCAO que são apenas TURMA/ANO — função fica vazia, turma no campo próprio. */
const isValorTurma = (valor: string): { turma: boolean; normalizada: string } => {
  const chave = normalizarChave(valor)
  if (!chave) return { turma: false, normalizada: '' }

  // "3º ANO", "1º/2º ANO", "4º/5º ANO"
  if (/^\d([º°.])?\s*(\/\s*\d([º°.])?\s*)?ANO$/.test(normalizarNumeroAno(chave))) {
    return { turma: true, normalizada: normalizarAnoTurma(chave) }
  }
  // "EJA - 4º E 5º ANO" (só ano/turma, sem outra função)
  if (
    /^EJA\s*[-–]?\s*\d+([º°.])?\s*(E|AND)\s*\d+([º°.])?\s*ANO$/.test(normalizarNumeroAno(chave))
  ) {
    return { turma: true, normalizada: normalizarAnoTurma(chave) }
  }
  // "Infantil 1", "Infantil 2 A/B", "Inf 2", "Inf 4", "Infantil A"
  if (/^(INFANTIL|INF)\b/.test(chave) && !/\bSUPORTE\b/.test(chave)) {
    return { turma: true, normalizada: chave }
  }
  return { turma: false, normalizada: '' }
}

const isFuncaoExcecaoLiteral = (valor: string): boolean => {
  const chave = normalizarChave(valor)
  return chave === '6' || chave === 'MARIA'
}

/** Casamentos diretos/normalizados FUNCAO → função do catálogo. */
const MAPA_FUNCAO_DIRETA: Record<string, string> = {
  DIRECAO: 'DIRETOR ESCOLAR',
  'COORDENACAO PEDAGOGICA': 'COORDENADOR ESCOLAR',
  'ASSESSOR PEDAGOGICO': 'ASSESSOR PEDAGÓGICO',
  'REGENTE 2': 'PROF REGENTE II (TURMAS FUND. E ED. INFANTIL PARCIAIS)',
  'PROF REGENTE 2': 'PROF REGENTE II (TURMAS FUND. E ED. INFANTIL PARCIAIS)',
  'R2 / SUPORTE': 'PROF. REGENTE II/ SUPORTE (CMEIS INTEGRAIS E FUND. INTEGRAIS)',
  'R2/SUPORTE': 'PROF. REGENTE II/ SUPORTE (CMEIS INTEGRAIS E FUND. INTEGRAIS)',
  'SUPORTE PEDAGOGICO': 'PROF. SUPORTE PEDAGÓGICO GERAL (FUND. E CMEIS PARCIAIS)',
  'SUPORTE PEDAGÓGICO': 'PROF. SUPORTE PEDAGÓGICO GERAL (FUND. E CMEIS PARCIAIS)',
  'PROF. ARTE': 'PROF. REGENTE ARTE',
  'PROF ARTE': 'PROF. REGENTE ARTE',
  'PROF. ED. FISICA': 'PROF. REGENTE DE ED. FÍSICA',
  'PROF ED FISICA': 'PROF. REGENTE DE ED. FÍSICA',
  MULTIFUNCIONAL: 'PROF. SALA DE RECURSOS MULTIFUNCIONAIS',
  'SALA DE RECURSOS MULTIFUNCIONAIS': 'PROF. SALA DE RECURSOS MULTIFUNCIONAIS',
  '2 ZDP': 'PROF. SALA ZDP',
  '3 ZDP': 'PROF. SALA ZDP',
  '4 ZDP': 'PROF. SALA ZDP',
  ZDP: 'PROF. SALA ZDP',
  NUTRICIONISTA: 'NUTRICIONISTA',
  MOTORISTA: 'MOTORISTA',
  ELETRICISTA: 'ELETRICISTA',
  'SECRETARIA ESCOLAR': 'Secretaria Escolar',
  'SECRETARIA DE EDUCACAO': 'Secretária de Educação',
  'CHEFE DA DIVISAO DE RECURSOS HUMANOS DA EDUCACAO':
    'Chefe da Divisão de Recursos Humanos da Educação',
  'RESPONSAVEL TECNICO PELA COORDENACAO DOS SERVICOS DE ALMOXARIFADO E ESTOQUE':
    'Responsável técnico pela coordenação dos serviços de almoxarifado e estoque',
  'CHEFE DO SETOR DE ESTRUTURA E FUNCIONAMENTO': 'Chefe do Setor de Estrutura e Funcionamento',
  'DIRETORA DO DEPARTAMENTO ADMINISTRATIVO DA EDUCACAO':
    'Diretora do Departamento Administrativo da Educação',
  'CHEFE DA DIVISAO DE SERVICOS DO GABINETE E PROTOCOLO':
    'Chefe da Divisão de Serviços do Gabinete e Protocolo',
}

/** Laboratórios → PROF. LABORATÓRIOS PEDAGÓGICOS. */
const isValorLaboratorio = (chave: string): boolean => {
  const v = normalizarNumeroAno(chave)
  if (v.startsWith('LAB')) return true
  if (/RACIOCINIO LOGICO/.test(v)) return true
  if (/LEITURA LITERARIA/.test(v)) return true
  if (/MATEMATICA/.test(v)) return true
  if (/INICIACAO/.test(v)) return true
  if (/LITERATURA/.test(v)) return true
  if (/INGLES/.test(v)) return true
  return false
}

/** "EJA - Xº e Xº ANO" / "EJA - Xº ANO" → PROF. REGENTE EJA. */
const isValorEja = (chave: string): boolean => {
  const v = normalizarNumeroAno(chave)
  return /^EJA\b/.test(v) && /ANO/.test(v)
}

/** Suporte integral: "Suporte", "Suporte Geral", "Suporte Geral - Masculino". */
const isSuporteIntegral = (chave: string): boolean => {
  const v = normalizarChave(chave).replace(/\s+/g, ' ')
  return /^SUPORTE(\s+GERAL)?$/.test(v) || /^SUPORTE\s+GERAL\s*[-–].+$/.test(v)
}

/** Suporte parcial ligado ao Infantil: "Inf X Suporte", "Suporte Infantil X/A/B", "Inf X - Suporte". */
const isSuporteParcialInfantil = (chave: string): boolean => {
  const v = normalizarChave(chave).replace(/\s+/g, ' ')
  if (!/\bSUPORTE\b/.test(v)) return false
  if (/\b(INFANTIL|INF)\b/.test(v) || /-?\s*SU PORTE/.test(v)) {
    return true // "Inf X Suporte", "Suporte Infantil X", "Inf X - Suporte", "Infantil - Suporte"
  }
  return false
}

const FUNCAO_SUINTEGRAL = 'SUINTEGRAL'
const FUNCAO_SUPARCIAL = 'SUPARCIAL'
const FUNCAO_READAPTADO = 'PROF. READAPTADO (A DEPENDER DO LAUDO)'

const funcaoPorCodigoOuNome = (alvo: string, funcoes: Funcao[]): Funcao | null => {
  const chave = normalizarChave(alvo)
  return (
    funcoes.find((f) => normalizarChave(f.codigo) === chave) ??
    funcoes.find((f) => normalizarChave(f.nome) === chave) ??
    null
  )
}

type SegmentoResultado = { funcao: Funcao | null; turma: string; excecao?: ExcecaoImportacaoVaga }

const classificarSegmentoFuncao = (valor: string, funcoes: Funcao[]): SegmentoResultado => {
  const original = String(valor ?? '').trim()
  if (!original) return { funcao: null, turma: '' }

  const chave = normalizarChave(original)

  if (isFuncaoExcecaoLiteral(original)) {
    return {
      funcao: null,
      turma: '',
      excecao: {
        campo: 'FUNCAO',
        original,
        motivo: 'Valor sem correspondência — decidir manualmente',
      },
    }
  }

  // b) TURMA/ANO — função vazia, turma no campo próprio
  const turma = isValorTurma(original)
  if (turma.turma) return { funcao: null, turma: turma.normalizada }

  // c) "Apoio" é cargo, não função
  if (chave === 'APOIO') {
    return {
      funcao: null,
      turma: '',
      excecao: {
        campo: 'FUNCAO',
        original,
        motivo: '"Apoio" é cargo, não função — decidir manualmente',
      },
    }
  }

  // e) "- Readaptada/- Readaptado"
  if (SUFIXO_READAPTADO.test(original)) {
    const readaptada = funcaoPorCodigoOuNome(FUNCAO_READAPTADO, funcoes)
    if (readaptada) return { funcao: readaptada, turma: '' }
  }

  // d) Suporte (integral / parcial infantil)
  if (isSuporteIntegral(chave)) {
    const su = funcaoPorCodigoOuNome(FUNCAO_SUINTEGRAL, funcoes)
    if (su) return { funcao: su, turma: '' }
  }
  if (isSuporteParcialInfantil(chave)) {
    const sp = funcaoPorCodigoOuNome(FUNCAO_SUPARCIAL, funcoes)
    if (sp) return { funcao: sp, turma: '' }
  }

  // a) Casamento direto/normalizado
  const direta = MAPA_FUNCAO_DIRETA[chave]
  if (direta) {
    const f = funcaoPorCodigoOuNome(direta, funcoes)
    if (f) return { funcao: f, turma: '' }
  }

  // Laboratórios / EJA
  if (isValorLaboratorio(chave)) {
    const lab = funcaoPorCodigoOuNome(
      'PROF. LABORATÓRIOS PEDAGÓGICOS (ESCOLAS INTEGRAIS FUNDAMENTAL)',
      funcoes,
    )
    if (lab) return { funcao: lab, turma: '' }
  }
  if (isValorEja(chave)) {
    const eja = funcaoPorCodigoOuNome('PROF. REGENTE EJA', funcoes)
    if (eja) return { funcao: eja, turma: '' }
  }

  // Psicóloga/Fonoaudióloga: cargo existe, função não
  if (chave === 'PSICOLOGA' || chave === 'PSICOLOGO') {
    return {
      funcao: null,
      turma: '',
      excecao: {
        campo: 'FUNCAO',
        original,
        motivo: 'Cargo existe, função não — valor sem correspondência no catálogo de funções',
      },
    }
  }
  if (chave === 'FONOAUDIOLOGA' || chave === 'FONOAUDIOLOGO') {
    return {
      funcao: null,
      turma: '',
      excecao: {
        campo: 'FUNCAO',
        original,
        motivo: 'Cargo existe, função não — valor sem correspondência no catálogo de funções',
      },
    }
  }

  // "Regente 2 / Suporte" combinado cai na regra (g) do chamador; aqui cai o fallback:
  return {
    funcao: null,
    turma: '',
    excecao: {
      campo: 'FUNCAO',
      original,
      motivo: 'Função sem correspondência no catálogo — decidir manualmente',
    },
  }
}

/**
 * g) Valores combinados tipo "Infantil 1 / Infantil 4", "Inf 2 - Suporte / Inf 1 - Suporte",
 *    "Limpeza / Cozinha - Readaptada", "R2 / Suporte / Coordenação Pedagógica":
 *    processa por segmento (separadores " / ", " / " com espaço) com as MESMAS regras.
 */
const classificarFuncaoCombinada = (valor: string, funcoes: Funcao[]): SegmentoResultado => {
  const original = String(valor ?? '').trim()
  const segmentos = original
    .split(/\s*[/|]\s*/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (segmentos.length <= 1) return classificarSegmentoFuncao(original, funcoes)

  let funcao: Funcao | null = null
  const turmas: string[] = []
  let excecao: ExcecaoImportacaoVaga | undefined

  for (const seg of segmentos) {
    const r = classificarSegmentoFuncao(seg, funcoes)
    if (r.funcao && !funcao) funcao = r.funcao
    if (r.turma) turmas.push(r.turma)
    if (r.excecao && !excecao) excecao = r.excecao
  }

  if (turmas.length) {
    return { funcao, turma: turmas.join(' / '), excecao }
  }
  return { funcao, turma: '', excecao }
}

/* ------------------------------------------------------------------ */
/* Leitura do XLSX                                                     */
/* ------------------------------------------------------------------ */

const pegaColuna = (row: Record<string, unknown>, nomes: string[]): string => {
  const chaves = Object.keys(row)
  for (const alvo of nomes) {
    const chaveReal = chaves.find((c) => normalizarChave(c) === normalizarChave(alvo))
    if (chaveReal) {
      const valor = row[chaveReal]
      if (valor === null || valor === undefined) return ''
      return String(valor).trim()
    }
  }
  return ''
}

const COLUNA_CARGO = ['CARGO', 'CARGO EFETIVO', 'DESCRIÇÃO DO CARGO']
const COLUNA_FUNCAO = ['FUNCAO', 'FUNÇÃO', 'FUNCAO EXERCIDA', 'DESCRIÇÃO DA FUNÇÃO']
const COLUNA_ESCOLA = ['ESCOLA', 'UNIDADE_ESCOLAR', 'UNIDADE ESCOLAR', 'UNIDADE']
const COLUNA_NOME = ['NOME', 'NOME DO PROFISSIONAL', 'SERVIDOR']
const COLUNA_GENERO = ['GENERO', 'GÊNERO', 'SEXO']
const COLUNA_VINCULO = ['VINCULO', 'VÍNCULO', 'TIPO DE VINCULO']
const COLUNA_CARGA = ['CARGA HORARIA', 'CARGA HORÁRIA', 'CH']
const COLUNA_MATRICULA = ['MATRICULA', 'MATRÍCULA']
const COLUNA_CODIGO = ['CODIGO', 'CÓDIGO', 'CODIGO_ORIGEM']
const COLUNA_ANO_LETIVO = ['ANO_LETIVO', 'ANO LETIVO', 'ANO']
const COLUNA_PERIODO = ['PERIODO', 'PERÍODO']
const COLUNA_MODALIDADE = ['MODALIDADE']
const COLUNA_STATUS = ['STATUS', 'SITUACAO', 'SITUAÇÃO']
const COLUNA_TITULAR = ['TITULAR', 'PROFISSIONAL TITULAR']
const COLUNA_OCUPANTE = ['OCUPANTE', 'PROFISSIONAL OCUPANTE', 'OCUPANTE DA VAGA']
const COLUNA_TURMA = ['TURMA']

export const previaImportacaoVagas = async (arquivo: File): Promise<PreviaImportacaoVagas> => {
  const XLSX = await carregarSheetJS()
  const buffer = await arquivo.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const primeira = workbook.SheetNames[0]
  const sheet = workbook.Sheets[primeira]
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' }) as Record<string, unknown>[]

  const [cargos, funcoes, unidades] = await Promise.all([
    getCargos(),
    getFuncoes(),
    getUnidadesEscolares(),
  ])

  const nomesUnidades = new Set(unidades.map((u) => normalizarChave(u.nome)))

  // Profissionais ativos para resolver TITULAR/OCUPANTE por nome (case/acento/espaços).
  const { data: profsData, error: profsError } = await supabase
    .from('profissionais')
    .select('id, nome')
    .eq('ativo', true)
  if (profsError) throw new Error(profsError.message)
  const indiceProfissionais = construirIndiceProfissionais(
    (profsData ?? []) as ProfissionalResolvido[],
  )

  const linhas: LinhaPreviaVagas[] = []
  const anosPlanilha = new Set<number>()
  let comFuncao = 0
  let semFuncaoSoTurma = 0
  let comOcupante = 0
  let totalExcecoes = 0

  rows.forEach((row, idx) => {
    const nome = pegaColuna(row, COLUNA_NOME)
    const matricula = pegaColuna(row, COLUNA_MATRICULA)
    const genero = pegaColuna(row, COLUNA_GENERO)
    const codigo = pegaColuna(row, COLUNA_CODIGO)
    const anoPlanilha = pegaColuna(row, COLUNA_ANO_LETIVO)
    const cargoOriginal = pegaColuna(row, COLUNA_CARGO)
    const funcaoOriginal = pegaColuna(row, COLUNA_FUNCAO)
    const escola = pegaColuna(row, COLUNA_ESCOLA)
    const periodoPlanilha = pegaColuna(row, COLUNA_PERIODO)
    const modalidadePlanilha = pegaColuna(row, COLUNA_MODALIDADE)
    const statusPlanilha = pegaColuna(row, COLUNA_STATUS)
    const titularNome = pegaColuna(row, COLUNA_TITULAR)
    const ocupanteNome = pegaColuna(row, COLUNA_OCUPANTE)
    const turmaDireta = pegaColuna(row, COLUNA_TURMA)
    const vinculo = pegaColuna(row, COLUNA_VINCULO)
    const cargaHoraria = pegaColuna(row, COLUNA_CARGA)

    const excecoes: ExcecaoImportacaoVaga[] = []

    const c = classificarCargo(cargoOriginal, genero, cargos)
    if (c.excecao) excecoes.push(c.excecao)

    const f = classificarFuncaoCombinada(funcaoOriginal, funcoes)
    if (f.excecao) excecoes.push(f.excecao)

    if (escola && !nomesUnidades.has(normalizarChave(escola))) {
      excecoes.push({
        campo: 'ESCOLA',
        original: escola,
        motivo: 'Unidade escolar não encontrada no cadastro (vínculo é pelo nome)',
      })
    }

    // TITULAR/OCUPANTE: nomes → profissionais ativos. Ambíguo/inexistente vira
    // exceção (o usuário decide); sem resolução a vaga permanece ABERTA.
    const titular = resolverProfissionalPorNome(titularNome, indiceProfissionais)
    if (titularNome && titular.motivo) {
      excecoes.push({ campo: 'TITULAR', original: titularNome, motivo: titular.motivo })
    }
    const ocupante = resolverProfissionalPorNome(ocupanteNome, indiceProfissionais)
    if (ocupanteNome && ocupante.motivo) {
      excecoes.push({ campo: 'OCUPANTE', original: ocupanteNome, motivo: ocupante.motivo })
    }

    const periodo = normalizarPeriodo(periodoPlanilha)
    const modalidade = normalizarModalidade(modalidadePlanilha)
    // TURMA da coluna tem precedência; sem coluna, usa a extraída da FUNCAO.
    const turma = turmaDireta || f.turma

    // REGRA CENTRAL: o status decorre SÓ do ocupante resolvido. O STATUS da
    // planilha é informativo — nenhum valor gera exceção.
    const statusResultante: 'OCUPADA' | 'ABERTA' = ocupante.profissional ? 'OCUPADA' : 'ABERTA'

    const anoNumero = Number(apenasDigitos(anoPlanilha))
    if (anoNumero >= 2020 && anoNumero <= 2040) anosPlanilha.add(anoNumero)

    if (ocupante.profissional) comOcupante += 1

    const linhaNum = idx + 2 // linha 1 é o cabeçalho
    const temExcecao = excecoes.length > 0

    if (!temExcecao) {
      if (f.funcao) comFuncao += 1
      else if (turma) semFuncaoSoTurma += 1
    } else {
      totalExcecoes += 1
    }

    linhas.push({
      linha: linhaNum,
      matricula,
      nome,
      genero,
      codigo,
      anoLetivoPlanilha: anoPlanilha,
      cargoOriginal,
      funcaoOriginal,
      escola,
      vinculo,
      cargaHoraria,
      cargoResolvido: c.cargo
        ? rotuloCargo({ codigo: c.cargo.codigo ?? '', nome: c.cargo.nome })
        : '',
      cargoId: c.cargo?.id ?? null,
      funcaoResolvida: f.funcao ? `${f.funcao.codigo} — ${f.funcao.nome}` : '',
      funcaoId: f.funcao?.id ?? null,
      turma,
      periodo,
      periodoPlanilha,
      modalidade,
      modalidadePlanilha,
      statusPlanilha: normalizarStatusPlanilha(statusPlanilha),
      statusResultante,
      titularNome,
      titularResolvido: titular.profissional?.nome ?? '',
      titularId: titular.profissional?.id ?? null,
      ocupanteNome,
      ocupanteResolvido: ocupante.profissional?.nome ?? '',
      ocupanteId: ocupante.profissional?.id ?? null,
      excecoes,
    })
  })

  const porFuncao = new Map<string, number>()
  for (const l of linhas) {
    const chave = l.funcaoResolvida || (l.turma ? `(só turma) ${l.turma}` : '(sem função)')
    porFuncao.set(chave, (porFuncao.get(chave) ?? 0) + 1)
  }

  const anoUnico = anosPlanilha.size === 1 ? [...anosPlanilha][0] : null

  return {
    arquivoNome: arquivo.name,
    linhas,
    totalLinhas: linhas.length,
    comFuncao,
    semFuncaoSoTurma,
    comOcupante,
    anoLetivoSugerido: anoUnico,
    excecoes: totalExcecoes,
    porFuncao: [...porFuncao.entries()]
      .map(([funcao, quantidade]) => ({ funcao, quantidade }))
      .sort((a, b) => b.quantidade - a.quantidade),
  }
}

/* ------------------------------------------------------------------ */
/* Gravação / Reversão (RPCs server-side)                              */
/* ------------------------------------------------------------------ */

export type UsuarioImportacao = { nome: string; email: string }

const mapearLinhaParaRpc = (l: LinhaPreviaVagas, anoLetivo: number): VagaLinhaPayload => ({
  linha: String(l.linha),
  // CODIGO da planilha vira codigo_origem (idempotência da reimportação);
  // sem CODIGO, planilhas antigas caem no marcador IMPV- pela matrícula.
  codigo_origem:
    l.codigo || (apenasDigitos(l.matricula) ? `IMPV-${apenasDigitos(l.matricula)}-${l.linha}` : ''),
  ano_letivo: anoLetivo,
  unidade_nome: l.escola,
  cargo_id: l.cargoId,
  funcao_id: l.funcaoId,
  funcao_texto: l.funcaoResolvida,
  periodo: l.periodo,
  modalidade: l.modalidade || 'FIXO',
  // Informativo: a RPC decide o status gravado pelo ocupante resolvido.
  status: l.statusResultante,
  titular_id: l.titularId,
  titular_nome: l.titularResolvido || l.titularNome,
  ocupante_id: l.ocupanteId,
  ocupante_nome: l.ocupanteResolvido || l.ocupanteNome,
  turma_nome: l.turma,
  observacao:
    l.vinculo || l.cargaHoraria
      ? `Vínculo: ${l.vinculo}${l.cargaHoraria ? ` — Carga horária: ${l.cargaHoraria}` : ''}`.trim()
      : '',
  excecoes: l.excecoes,
})

export const gravarImportacaoVagas = async (
  previa: PreviaImportacaoVagas,
  anoLetivo: number,
  usuario: UsuarioImportacao,
): Promise<{ sucesso: boolean; resultado?: ResultadoGravacaoVagas; erro?: string }> => {
  try {
    const payload = previa.linhas.map((l) => mapearLinhaParaRpc(l, anoLetivo))
    const { data, error } = await supabase.rpc('importar_vagas_lote', {
      p_arquivo_nome: previa.arquivoNome,
      p_linhas: payload,
      p_usuario_nome: usuario.nome,
      p_usuario_email: usuario.email,
    })
    if (error) return { sucesso: false, erro: error.message }
    return { sucesso: true, resultado: data as ResultadoGravacaoVagas }
  } catch (e) {
    return { sucesso: false, erro: e instanceof Error ? e.message : 'Erro inesperado na gravação' }
  }
}

export const reverterImportacaoVagas = async (
  loteId: string,
  usuario: UsuarioImportacao,
): Promise<{ sucesso: boolean; vagasRemovidas?: number; erro?: string }> => {
  try {
    const { data, error } = await supabase.rpc('reverter_importacao_vagas', {
      p_lote_id: loteId,
      p_usuario_nome: usuario.nome,
      p_usuario_email: usuario.email,
    })
    if (error) return { sucesso: false, erro: error.message }
    const r = data as { vagas_removidas?: number }
    return { sucesso: true, vagasRemovidas: r?.vagas_removidas ?? 0 }
  } catch (e) {
    return { sucesso: false, erro: e instanceof Error ? e.message : 'Erro inesperado na reversão' }
  }
}

export const carregarLotesImportacaoVagas = async (limite = 10): Promise<LoteImportacaoVagas[]> => {
  const { data, error } = await supabase
    .from('importacoes_vagas_lote')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limite)
  if (error) throw new Error(error.message)
  return (data ?? []) as LoteImportacaoVagas[]
}

export const carregarExcecoesDoLoteVagas = async (
  loteId: string,
): Promise<ExcecaoGravadaVaga[]> => {
  const { data, error } = await supabase
    .from('importacoes_vagas_excecoes')
    .select('*')
    .eq('importacao_lote_id', loteId)
    .order('linha', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as ExcecaoGravadaVaga[]
}

export type ExcecaoGravadaVaga = {
  id: string
  importacao_lote_id: string
  linha: number | null
  unidade_nome: string | null
  codigo_origem: string | null
  campo: string
  original: string
  motivo: string
  resolvido: boolean
  created_at: string
}

export const carregarUltimoLoteGravado = async (): Promise<LoteImportacaoVagas | null> => {
  const lotes = await carregarLotesImportacaoVagas(1)
  return lotes[0] ?? null
}
