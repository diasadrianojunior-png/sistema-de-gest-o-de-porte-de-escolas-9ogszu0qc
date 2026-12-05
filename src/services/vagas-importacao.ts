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
 *
 * Casamento por semelhança (motor src/utils/similaridade.ts): aplicado como
 * última camada de TITULAR/OCUPANTE, UNIDADE_ESCOLAR, FUNCAO e CARGO. O sistema
 * SÓ SUGERE — nunca vincula em silêncio. Candidato único com score ≥ 0,92 vem
 * pré-selecionado na prévia ("sugerido por semelhança"); dois ou mais
 * candidatos viram exceção com lista de opções; nenhum candidato ≥ 0,80 vira a
 * exceção "não encontrado" de antes. A RPC importar_vagas_lote NÃO muda: chega
 * a ela o mesmo payload de ids resolvidos (ou pré-selecionados) de sempre.
 */
import { supabase } from '@/lib/supabase/client'
import { getCargos, getFuncoes } from '@/services/apoio'
import { getUnidadesEscolares } from '@/services/unidades-escolares'
import { carregarSheetJS } from '@/services/profissionais-importacao'
import { normalizarTexto } from '@/components/LocalizacaoUnidadeSection'
import {
  SCORE_MINIMO_CANDIDATO,
  SCORE_SUGESTAO_AUTOMATICA,
  criarComparadorSemelhanca,
  formatarScore,
} from '@/utils/similaridade'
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

export type CampoExcecaoVaga =
  | 'CARGO'
  | 'FUNCAO'
  | 'ESCOLA'
  | 'GENERO'
  | 'TITULAR'
  | 'OCUPANTE'
  | 'GERAL'

/** Opção apresentada na exceção quando há candidatos por semelhança. */
export type OpcaoExcecao = {
  /** id do item do catálogo a vincular (cargo/função/unidade/profissional). */
  id: string | null
  /** null = nenhuma opção (ex.: criar nova função). */
  rotulo: string
  score: number | null
}

export type ExcecaoImportacaoVaga = {
  campo: CampoExcecaoVaga
  original: string
  motivo: string
  /** Candidatos por semelhança (vazio = sem sugestão). */
  opcoes?: OpcaoExcecao[]
  /** Índice da opção pré-selecionada na prévia (só quando é sugestão automática). */
  indiceSugerido?: number
  /** true quando o candidato único é ≥ 0,92 — sugestão pronta, resolução em 1 clique. */
  sugerido?: boolean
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
  /** Nome do cadastro escolhido por decisão do usuário (sugestão/opção aceita). */
  unidadeResolvidaNome?: string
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
  /** Exceções com sugestão pronta (único candidato ≥ 0,92) — resolução em 1 clique. */
  excecoesComSugestao: number
  /** Exceções sem nenhum candidato por semelhança ("não encontrado"). */
  excecoesSemSugestao: number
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

/** Mapa nome normalizado → profissionais ativos (igualdade exata de TITULAR/OCUPANTE). */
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
 * Comparação tolerante a case/acento/espaços (normalizarChave), e quando a
 * igualdade falha busca candidatos por semelhança (tokens/Levenshtein).
 * - 1 correspondência → resolvido;
 * - mais de uma → ambíguo (exceção — o usuário decide por linha);
 * - nenhuma igualdade → candidatos por semelhança: 1 único ≥ 0,92 vira sugestão
 *   pré-selecionada (o usuário aceita/rejeita na prévia); ≥ 2 vira exceção com
 *   lista de opções; nenhum ≥ 0,80 vira "não encontrado" (exceção como antes).
 */
const resolverProfissionalPorNome = (
  nome: string,
  campo: CampoExcecaoVaga,
  indice: Map<string, ProfissionalResolvido[]>,
  comparador: ComparadorProfissionais | null,
): {
  profissional: ProfissionalResolvido | null
  motivo: string
  excecao?: ExcecaoImportacaoVaga
} => {
  const chave = normalizarChave(nome)
  if (!chave) return { profissional: null, motivo: '' }
  const lista = indice.get(chave) ?? []
  if (lista.length === 1) return { profissional: lista[0], motivo: '' }
  if (lista.length > 1) {
    return {
      profissional: null,
      motivo: `Nome ambíguo: ${lista.length} profissionais ativos com este nome — decidir manualmente`,
      excecao: {
        campo,
        original: nome,
        motivo: `Nome ambíguo: ${lista.length} profissionais ativos com este nome — decidir manualmente`,
        opcoes: lista.map((p) => ({ id: p.id, rotulo: p.nome, score: null })),
      },
    }
  }

  const candidatos = comparador ? comparador.listar(nome, SCORE_MINIMO_CANDIDATO) : []
  if (candidatos.length === 0) {
    return {
      profissional: null,
      motivo: 'Profissional não encontrado entre os profissionais ativos do cadastro',
    }
  }
  if (candidatos.length === 1 && candidatos[0].score >= SCORE_SUGESTAO_AUTOMATICA) {
    return {
      profissional: null,
      motivo: `Profissional não casado por igualdade — sugerido por semelhança (${Math.round(
        candidatos[0].score * 100,
      )}%): ${candidatos[0].bruto}`,
      excecao: {
        campo,
        original: nome,
        motivo: 'Profissional não casado por igualdade — sugerido por semelhança',
        opcoes: candidatos.map((c) => ({ id: c.item.id, rotulo: c.bruto, score: c.score })),
        indiceSugerido: 0,
        sugerido: true,
      },
    }
  }
  return {
    profissional: null,
    motivo:
      candidatos.length > 1
        ? `Nome ambíguo por semelhança: ${candidatos.length} candidatos plausíveis — decidir manualmente`
        : `Profissional não casado por igualdade — candidato por semelhança abaixo do corte de sugestão automática (${Math.round(
            candidatos[0].score * 100,
          )}%)`,
    excecao: {
      campo,
      original: nome,
      motivo: `Nome ambíguo por semelhança: ${candidatos.length} candidatos plausíveis — decidir manualmente`,
      opcoes: candidatos.map((c) => ({ id: c.item.id, rotulo: c.bruto, score: c.score })),
    },
  }
}

/* ------------------------------------------------------------------ */
/* Comparadores de semelhança (catálogo pré-processado)                */
/* ------------------------------------------------------------------ */

export type ComparadorProfissionais = ReturnType<
  typeof criarComparadorSemelhanca<ProfissionalResolvido>
>
export type ComparadorCargos = ReturnType<typeof criarComparadorSemelhanca<Cargo>>
export type ComparadorFuncoes = ReturnType<typeof criarComparadorSemelhanca<Funcao>>
export type ComparadorUnidades = ReturnType<typeof criarComparadorSemelhanca<UnidadeEscolar>>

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
  comparador: ComparadorCargos | null,
): { cargo: Cargo | null; motivo?: string; opcoes?: OpcaoExcecao[] } => {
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

  // 4) Semelhança (última camada antes da exceção) — nunca vincula em silêncio.
  const candidatos = comparador ? comparador.listar(valor, SCORE_MINIMO_CANDIDATO) : []
  if (candidatos.length > 0) {
    return {
      cargo: null,
      motivo:
        candidatos.length === 1
          ? `Cargo sem correspondência exata — sugerido por semelhança (${Math.round(
              candidatos[0].score * 100,
            )}%): ${candidatos[0].bruto}`
          : `Cargo sem correspondência exata — ${candidatos.length} cargos plausíveis no catálogo — decidir manualmente`,
      opcoes: candidatos.map((c) => ({ id: c.item.id, rotulo: c.bruto, score: c.score })),
    }
  }

  return { cargo: null, motivo: `Cargo "${valor}" não encontrado no catálogo de cargos` }
}

const classificarCargo = (
  valor: string,
  genero: string,
  cargos: Cargo[],
  comparador: ComparadorCargos | null,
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
  const r = casarCargoNoCatalogo(original, genero, cargos, comparador)
  if (r.cargo) return { cargo: r.cargo }
  return {
    cargo: null,
    excecao: {
      campo: 'CARGO',
      original,
      motivo: r.motivo ?? 'Cargo sem correspondência no catálogo',
      opcoes: r.opcoes,
      ...(r.opcoes &&
      r.opcoes.length === 1 &&
      r.opcoes[0].score !== null &&
      r.opcoes[0].score >= SCORE_SUGESTAO_AUTOMATICA
        ? { indiceSugerido: 0, sugerido: true }
        : {}),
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

type SegmentoResultado = {
  funcao: Funcao | null
  turma: string
  excecao?: ExcecaoImportacaoVaga
}

const excecaoFuncaoComOpcoes = (
  original: string,
  candidatos: { item: Funcao; score: number }[],
): ExcecaoImportacaoVaga => ({
  campo: 'FUNCAO',
  original,
  motivo:
    candidatos.length === 1
      ? `Função sem correspondência — sugerido por semelhança (${Math.round(
          candidatos[0].score * 100,
        )}%): ${candidatos[0].bruto}`
      : `Função sem correspondência — ${candidatos.length} funções plausíveis no catálogo — decidir manualmente`,
  opcoes: [
    ...candidatos.map((c) => ({ id: c.item.id, rotulo: c.bruto, score: c.score })),
    { id: null, rotulo: 'Criar nova função', score: null },
  ],
  ...(candidatos.length === 1 && candidatos[0].score >= SCORE_SUGESTAO_AUTOMATICA
    ? { indiceSugerido: 0, sugerido: true }
    : {}),
})

const classificarSegmentoFuncao = (
  valor: string,
  funcoes: Funcao[],
  comparadorFuncoes: ComparadorFuncoes | null,
): SegmentoResultado => {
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
      exceção: undefined,
      excecao: {
        campo: 'FUNCAO',
        original,
        motivo: 'Cargo existe, função não — valor sem correspondência no catálogo de funções',
      },
    }
  }

  // Fallback (antes: exceção seca). Agora: candidatos por semelhança no catálogo,
  // incluindo a opção "Criar nova função" (padrão FUN-0070+, decisão do usuário).
  const candidatos = comparadorFuncoes
    ? comparadorFuncoes.listar(original, SCORE_MINIMO_CANDIDATO)
    : []
  return {
    funcao: null,
    turma: '',
    excecao: excecaoFuncaoComOpcoes(original, candidatos),
  }
}
