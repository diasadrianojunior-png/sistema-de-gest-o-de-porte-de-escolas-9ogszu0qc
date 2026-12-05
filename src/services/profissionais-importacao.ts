/**
 * Importação de Profissionais — serviço cliente.
 *
 * Lê o XLSX da CAME (aba "Profissionais 2") no navegador com o SheetJS carregado
 * em RUNTIME via CDN jsdelivr (padrão do projeto, igual ao pdf.js em
 * profissionais-indice.ts: package.json é bloqueado por preventAI, nenhuma
 * dependência nova via npm).
 *
 * Pré-visualização obrigatória antes de gravar; a gravação é 100% server-side
 * via RPC SECURITY DEFINER `importar_profissionais_lote`, chamada com o
 * cliente autenticado do Supabase (auditoria e lote reversível no banco).
 */

import { supabase } from '@/lib/supabase/client'
import type { Json } from '@/lib/supabase/types'
import { getUsuarioAtualParaAuditoria } from '@/services/auditoria'
import {
  processarCelulaTitulo,
  ClassificacaoTitulo,
  TituloNormalizado,
  ROTULOS_CLASSIFICACAO,
} from './profissionais-importacao-parser'
// Validação do dígito verificador reutilizada do cadastro (mesma regra do
// cadastro manual — nunca uma segunda versão divergente).
import {
  formatarCpf,
  normalizarCpf,
  normalizarTelefone,
  validarDigitosVerificadoresCpf,
} from './profissionais'
import type { Genero, Etnia, EstadoCivil } from '@/types/gestao-escolar'

const URL_SHEETJS_CDN = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'

let carregandoSheetJS: Promise<any> | null = null

/** Carrega o SheetJS via CDN uma única vez por sessão (sem npm). */
export async function carregarSheetJS(): Promise<any> {
  const w = window as any
  if (w.XLSX) return w.XLSX
  if (!carregandoSheetJS) {
    carregandoSheetJS = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = URL_SHEETJS_CDN
      script.async = true
      script.onload = () => {
        if ((window as any).XLSX) resolve((window as any).XLSX)
        else reject(new Error('SheetJS não ficou disponível após o carregamento.'))
      }
      script.onerror = () =>
        reject(new Error('Falha ao carregar o leitor de planilhas (CDN). Verifique a conexão.'))
      document.head.appendChild(script)
    })
  }
  return carregandoSheetJS
}

export interface LinhaProfissionalXlsx {
  linha: number
  nome: string
  email: string
  unidade_nome: string
  cpf: string
  cargos: string[]
  codigos_sama: string[]
  celulasBrutas: (string | null)[]
  /** Status da planilha normalizado ('Fixado' | 'PSS' | 'PS') ou null quando ilegível. */
  status: 'Fixado' | 'PSS' | 'PS' | null
  /** Status cru da célula, para a prévia sinalizar o ilegível. */
  status_original: string
  /** Período de fixação normalizado (catálogo) ou '' quando fora do catálogo/vazio. */
  periodo_fixacao: string
  /** Período cru da célula, para sinalizar "fora do catálogo". */
  periodo_fixacao_original: string
  /** Pares Matrícula + Data de ingresso lidos da planilha. */
  matriculas: Array<{ matricula: string; data: string | null }>
  /** Matrícula presente sem data legível (sinalizado na prévia). */
  matriculaSemData: boolean
  /** Data de nascimento lida da planilha ('AAAA-MM-DD') ou null quando ausente/ilegível. */
  data_nascimento: string | null
  /** Nascimento preenchido na planilha mas ilegível (sinalizado na prévia). */
  nascimentoIlegivel: boolean
  /** Nome cru do Gênero na planilha; '' quando a coluna está ausente ou vazia. */
  genero_nome: string
  /** Nome cru da Etnia na planilha; '' quando a coluna está ausente ou vazia. */
  etnia_nome: string
  /** Nome cru do Estado Civil na planilha; '' quando a coluna está ausente ou vazia. */
  estado_civil_nome: string
  /** Telefone residencial normalizado; '' quando a coluna está ausente ou vazia. */
  fone_residencial: string
  /** Telefone celular normalizado; '' quando a coluna está ausente ou vazia. */
  fone_celular: string
  /** Telefone de recados normalizado; '' quando a coluna está ausente ou vazia. */
  fone_recado: string
  /**
   * true quando a planilha TEM a coluna correspondente (mesmo que a célula esteja
   * vazia). A RPC decide sobrescrever × preservar pela PRESENÇA da chave no
   * payload (v_linha ? 'genero'): sem a coluna na planilha, o valor atual do
   * profissional é preservado; com a coluna, sobrescreve (vazio → NULL).
   */
  tem_coluna_genero: boolean
  tem_coluna_etnia: boolean
  tem_coluna_estado_civil: boolean
  tem_coluna_fone_residencial: boolean
  tem_coluna_fone_celular: boolean
  tem_coluna_fone_recado: boolean
  /** Gênero preenchido na planilha mas não resolvido no catálogo (sinalizado na prévia). */
  generoNaoEncontrado: boolean
  /** Etnia preenchida na planilha mas não resolvida no catálogo (sinalizado na prévia). */
  etniaNaoEncontrada: boolean
  /** Estado Civil preenchido na planilha mas não resolvido no catálogo (sinalizado na prévia). */
  estadoCivilNaoEncontrado: boolean
}

export interface FormacaoPrevia {
  titulo: string
  horas: number | null
  observacao: string | null
  original: string
  ordem: 1 | 2 | 3
  classificacao: ClassificacaoTitulo
  especialidade: string | null
  motivoExcecao: string | null
}

export type SituacaoCpfLinha = 'OK' | 'VAZIO' | 'INVALIDO'

/** Normaliza o Status da planilha: trim, case-insensitive, remove sufixos "(a)". */
export function normalizarStatusPlanilha(valor: string | null | undefined): {
  status: 'Fixado' | 'PSS' | 'PS' | null
  original: string
} {
  const original = String(valor ?? '').trim()
  let t = original.toLowerCase()
  // Remove sufixos "(a)" / "[a]" de Flexado(a), PS(a), PSS(a) etc.
  t = t.replace(/\s*\([a-zà-ÿ]\)\s*$/i, '').trim()
  t = t.replace(/\s+/g, ' ')
  const compacto = t.replace(/\s+/g, '')
  if (!compacto) return { status: null, original }
  if (compacto === 'fixado' || compacto === 'fixada') return { status: 'Fixado', original }
  if (compacto === 'pss') return { status: 'PSS', original }
  if (compacto === 'ps') return { status: 'PS', original }
  return { status: null, original }
}

/** Normaliza o período de fixação para o catálogo Manhã|Tarde|Integral|Noite. */
export function normalizarPeriodoFixacao(valor: string | null | undefined): {
  periodo: string
  original: string
} {
  const original = String(valor ?? '').trim()
  const t = original
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!t) return { periodo: '', original }
  if (t === 'manha') return { periodo: 'Manhã', original }
  if (t === 'tarde') return { periodo: 'Tarde', original }
  if (t === 'integral') return { periodo: 'Integral', original }
  if (t === 'noite') return { periodo: 'Noite', original }
  return { periodo: '', original }
}

/** Converte uma data da planilha (dd/mm/aaaa ou ISO) para 'AAAA-MM-DD' ou null. */
export function converterDataPlanilha(valor: string | null | undefined): string | null {
  const t = String(valor ?? '').trim()
  if (!t) return null
  // ISO: aaaa-mm-dd
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) {
    const [, a, m, d] = iso
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31)
      return `${a}-${m}-${d}`
    return null
  }
  // Brasileiro: dd/mm/aaaa (aceita separador - ou .)
  const br = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/)
  if (br) {
    const d = Number(br[1])
    const m = Number(br[2])
    let a = Number(br[3])
    if (a < 100) a += a < 50 ? 2000 : 1900
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && a >= 1900 && a <= 2200) {
      const p2 = (n: number) => String(n).padStart(2, '0')
      return `${a}-${p2(m)}-${p2(d)}`
    }
    return null
  }
  // Número serial do Excel (dias desde 1899-12-30)
  if (/^\d{4,6}(\.\d+)?$/.test(t)) {
    const serial = Number(t)
    if (serial > 20000 && serial < 80000) {
      const ms = (serial - 25569) * 86400000
      const dt = new Date(ms)
      const p2 = (n: number) => String(n).padStart(2, '0')
      return `${dt.getUTCFullYear()}-${p2(dt.getUTCMonth() + 1)}-${p2(dt.getUTCDate())}`
    }
  }
  return null
}

export interface LinhaPreviaImportacao extends LinhaProfissionalXlsx {
  _chave: string
  acao: 'CRIAR' | 'ATUALIZAR' | 'IGNORAR'
  formacoes: FormacaoPrevia[]
  temEspecialidadeAtribuida: boolean
  temExcecao: boolean
  /**
   * Situação do CPF na linha (regra do usuário):
   * - VAZIO: permitido gravar, mas sinalizado na prévia;
   * - INVALIDO: CPF preenchido com dígito verificador inválido (módulo 11)
   *   ou sequência repetida — RECUSA a gravação;
   * - OK: CPF válido ou ausente tratado em VAZIO.
   */
  situacaoCpf: SituacaoCpfLinha
  /** Id do Gênero resolvido na prévia (catálogo generos); null quando vazio ou não resolvido. */
  genero_resolvido_id: string | null
  /** Id da Etnia resolvida na prévia (catálogo etnias); null quando vazio ou não resolvido. */
  etnia_resolvida_id: string | null
  /** Id do Estado Civil resolvido na prévia (catálogo estados_civis); null quando vazio/não resolvido. */
  estado_civil_resolvido_id: string | null
}

/** Classifica o CPF da linha: vazio (permitido) × inválido (recusa) × OK. */
export function situacaoCpfDaLinha(cpf: string | null | undefined): SituacaoCpfLinha {
  const digitos = normalizarCpf(cpf)
  if (!digitos) return 'VAZIO'
  if (digitos.length !== 11 || !validarDigitosVerificadoresCpf(digitos)) return 'INVALIDO'
  return 'OK'
}

export interface PreviaImportacao {
  totalLinhas: number
  importados: number
  atualizados: number
  ignorados: number
  comEspecialidadeAtribuida: number
  foraDaEducacao: number
  emExcecao: number
  /** Linhas sem CPF — gravam sem o documento, sinalizadas na prévia. */
  semCpf: number
  /** Linhas com CPF preenchido e dígito verificador inválido — recusa a gravação. */
  cpfInvalido: number
  /** Linhas com Status ilegível/vazio — a RPC assume 'PS'. */
  statusIlegivel: number
  /** Linhas com período de fixação fora do catálogo (preenchido mas inválido). */
  periodoForaCatalogo: number
  /** Títulos educacionais sem casamento claro — criarão especialização nova. */
  especializacoesNovas: string[]
  /** Linhas com matrícula sem data de ingresso legível. */
  matriculasSemData: number
  /** Linhas com Data de Nascimento preenchida mas ilegível (não recusa o lote). */
  nascimentoIlegivel: number
  /** Linhas com Gênero preenchido mas não resolvido no catálogo. */
  generoNaoEncontrado: number
  /** Linhas com Etnia preenchida mas não resolvida no catálogo. */
  etniaNaoEncontrada: number
  /** Linhas com Estado Civil preenchido mas não resolvido no catálogo. */
  estadoCivilNaoEncontrado: number
  /** Valores de Gênero preenchidos na planilha sem casamento no catálogo (não repetidos). */
  generosNaoEncontrados: string[]
  /** Valores de Etnia preenchidos na planilha sem casamento no catálogo (não repetidos). */
  etniasNaoEncontradas: string[]
  /** Valores de Estado Civil preenchidos na planilha sem casamento no catálogo (não repetidos). */
  estadosCivisNaoEncontrados: string[]
  titulosNormalizados: Array<{
    original: string
    titulo: string
    horas: number | null
    observacao: string | null
  }>
  linhas: LinhaPreviaImportacao[]
}

export interface ResultadoImportacao {
  success: boolean
  error?: string
  resultado?: {
    importados: number
    atualizados: number
    formacoes_criadas: number
    formacoes_atualizadas: number
    especialidades_atribuidas: number
    excecoes: number
  }
  excecoes?: Array<{ nome: string; email: string; original: string; motivo: string }>
}

function celulaTexto(v: unknown): string {
  if (v === null || v === undefined) return ''
  return String(v).trim()
}

/**
 * Normaliza uma chave de coluna (cabeçalho ou nome esperado) para o casamento:
 * - remove acentos (NFD + faixa diacrítica);
 * - troca "_" e "-" por espaço (padrão underscore da planilha da CAME);
 * - remove pontos ("Dt Nasc." → "dt nasc");
 * - colapsa espaços múltiplos e corta as pontas;
 * - caixa ignorada (minúsculas).
 * Assim "DT_NASCIMENTO", "dt-nascimento", "Dt Nasc." e "DATA DE NASCIMENTO"
 * todas viram o mesmo lado da comparação.
 */
export function normalizarChaveColuna(chave: string): string {
  return String(chave ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_.-]+/g, ' ')
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Campos que o parser casa pelo cabeçalho (chave da resolução de colunas). */
export const CAMPO = {
  NOME: 'nome',
  EMAIL: 'email',
  UNIDADE: 'unidade',
  CPF: 'cpf',
  CARGOS: 'cargos',
  CODIGO_SAMA: 'codigoSama',
  ESPECIALIDADE: 'especialidade',
  STATUS: 'status',
  PERIODO_FIXACAO: 'periodo',
  MATRICULA: 'matricula',
  DATA_ADMISSAO: 'dataAdmissao',
  GENERO: 'genero',
  ETNIA: 'etnia',
  ESTADO_CIVIL: 'estadoCivil',
  FONE_RESIDENCIAL: 'foneResidencial',
  FONE_CELULAR: 'foneCelular',
  FONE_RECADO: 'foneRecado',
  NASCIMENTO: 'nascimento',
} as const
/** Um dos campos casáveis pelo cabeçalho. */
export type CampoColuna = (typeof CAMPO)[keyof typeof CAMPO]

/** Nomes aceitos (exatos, via normalizador) por campo — ordem: específico → geral. */
const NOMES_CAMPO: Record<CampoColuna, string[]> = {
  nome: ['nome', 'nome completo', 'profissional'],
  email: ['e-mail', 'email', 'e-mail institucional'],
  unidade: ['unidade', 'unidade escolar', 'lotação', 'lotacao', 'escola'],
  cpf: ['cpf'],
  cargos: ['cargo', 'cargos'],
  codigoSama: ['código sama', 'codigo sama', 'sama'],
  especialidade: ['especialidade 1', 'especialidade1', 'pós 1', 'pos 1'],
  status: ['status', 'status profissional', 'situação', 'situacao'],
  periodo: [
    'período de fixação',
    'periodo de fixacao',
    'período fixação',
    'periodo fixacao',
    'período',
    'periodo',
  ],
  matricula: ['matrícula', 'matricula'],
  // 'adm' cobre DT_ADM/ADM (colunas curtas reais). 'dt' fica FORA — curto demais.
  dataAdmissao: [
    'data de ingresso',
    'data de admissão',
    'data de admissao',
    'ingresso',
    'admissão',
    'admissao',
    'dt adm',
    'adm',
  ],
  nascimento: [
    'data de nascimento',
    'data nascimento',
    'dt nascimento',
    'nascimento',
    'dt nasc',
    'nasc',
  ],
  // Informações complementares: a planilha traz o NOME do valor do catálogo
  // ("Masculino", "Parda", "Solteiro(a)") e os telefones em texto livre.
  // FONE_RECADO é o singular do cabeçalho real; "fone recados" (plural) também casa.
  genero: ['genero', 'gênero'],
  etnia: ['etnia'],
  estadoCivil: ['estado civil', 'est civil', 'estado civil profissional'],
  foneResidencial: ['fone residencial', 'telefone residencial', 'fone resid'],
  foneCelular: ['fone celular', 'telefone celular', 'celular'],
  foneRecado: ['fone recado', 'fone recados', 'telefone recado', 'telefone recados', 'recado'],
}

/**
 * Palavra-chave "contém" por campo (2º caminho de casamento), para cabeçalhos
 * reais fora da lista (COD_SAMA, DT_NASC, PERIODO_FIXACAO...). Ordem de checagem
 * no resolverColunas: específicos primeiro (NASCIMENTO antes de DATA_ADMISSAO,
 * que compartilha o 'adm' curto; DATA_ADMISSAO antes de MATRICULA, que não
 * colide, mas fica documentado). Usada também no aviso de não reconhecida.
 */
const CONTAINS_CAMPO: Array<{ campo: CampoColuna; termo: string }> = [
  { campo: CAMPO.NASCIMENTO, termo: 'nasc' },
  { campo: CAMPO.DATA_ADMISSAO, termo: 'admissao' },
  { campo: CAMPO.DATA_ADMISSAO, termo: 'ingresso' },
  { campo: CAMPO.DATA_ADMISSAO, termo: 'adm' },
  { campo: CAMPO.CODIGO_SAMA, termo: 'sama' },
  { campo: CAMPO.PERIODO_FIXACAO, termo: 'periodo' },
  { campo: CAMPO.PERIODO_FIXACAO, termo: 'fixacao' },
  { campo: CAMPO.STATUS, termo: 'status' },
  { campo: CAMPO.MATRICULA, termo: 'matricula' },
  { campo: CAMPO.CPF, termo: 'cpf' },
  { campo: CAMPO.EMAIL, termo: 'email' },
  { campo: CAMPO.CARGOS, termo: 'cargo' },
  { campo: CAMPO.FONE_RECADO, termo: 'recado' },
  { campo: CAMPO.FONE_CELULAR, termo: 'celular' },
  { campo: CAMPO.FONE_RESIDENCIAL, termo: 'residencial' },
  { campo: CAMPO.ESTADO_CIVIL, termo: 'civil' },
  { campo: CAMPO.ETNIA, termo: 'etnia' },
  { campo: CAMPO.GENERO, termo: 'genero' },
  { campo: CAMPO.UNIDADE, termo: 'unidade' },
]

/** Mensagem por campo (aviso da prévia quando a coluna não é reconhecida). */
export const MENSAGENS_CAMPO_VIA_CONTAINS: Record<CampoColuna, string> = {
  nome: 'Coluna de nome não reconhecida',
  email: 'Coluna de e-mail não reconhecida',
  unidade: 'Coluna de unidade não reconhecida',
  cpf: 'Coluna de CPF não reconhecida',
  cargos: 'Coluna de cargo não reconhecida',
  codigoSama: 'Coluna de código SAMA não reconhecida',
  especialidade: 'Coluna de especialidade não reconhecida',
  status: 'Coluna de status não reconhecida',
  periodo: 'Coluna de período de fixação não reconhecida',
  matricula: 'Coluna de matrícula não reconhecida',
  dataAdmissao: 'Coluna de admissão/ingresso não reconhecida',
  nascimento: 'Coluna de nascimento não reconhecida',
  genero: 'Coluna de gênero não reconhecida',
  etnia: 'Coluna de etnia não reconhecida',
  estadoCivil: 'Coluna de estado civil não reconhecida',
  foneResidencial: 'Coluna de telefone residencial não reconhecida',
  foneCelular: 'Coluna de telefone celular não reconhecida',
  foneRecado: 'Coluna de telefone de recado(s) não reconhecida',
}

/** Localiza pelo nome da coluna, tolerando acento, caixa, "_", "-", "." e espaço. */
function montarMapaColunas(row: Record<string, unknown>): Record<string, string> {
  const mapa: Record<string, string> = {}
  for (const key of Object.keys(row)) {
    const limpa = normalizarChaveColuna(key)
    if (limpa && mapa[limpa] === undefined) mapa[limpa] = key
  }
  return mapa
}

/**
 * Resolve a coluna real (chave original no row) de um campo:
 * 1. casamento EXATO entre normalizações (lista NOMES_CAMPO);
 * 2. "contém" a palavra-chave do campo (CONTAINS_CAMPO, ordem específico → geral),
 *    sem reusar coluna já resolvida.
 * Retorna undefined quando nada casa.
 */
export function resolverColuna(
  mapa: Record<string, string>,
  campo: CampoColuna,
  jaUsadas: ReadonlySet<string> = new Set<string>(),
): string | undefined {
  for (const nome of NOMES_CAMPO[campo]) {
    const chave = mapa[normalizarChaveColuna(nome)]
    if (chave !== undefined && !jaUsadas.has(chave)) return chave
  }
  for (const { campo: c, termo } of CONTAINS_CAMPO) {
    if (c !== campo) continue
    for (const key of Object.keys(mapa)) {
      if (key.includes(termo) && !jaUsadas.has(mapa[key])) return mapa[key]
    }
  }
  return undefined
}

export interface ColunasResolvidas {
  nome?: string
  email?: string
  unidade?: string
  cpf?: string
  cargos: string[]
  codigosSama: string[]
  especialidades: string[]
  status?: string
  periodo?: string
  matriculas: string[]
  datasMatriculas: string[]
  nascimento?: string
  genero?: string
  etnia?: string
  estadoCivil?: string
  foneResidencial?: string
  foneCelular?: string
  foneRecado?: string
}

/**
 * Resolve as colunas de TODOS os campos de uma vez (o mesmo normalizador para
 * todos). Colunas de data casadas com DATA_ADMISSAO não são reusadas para
 * NASCIMENTO (e vice-versa) — cada coluna vira um campo só.
 */
export function resolverColunas(row: Record<string, unknown>): ColunasResolvidas {
  const mapa = montarMapaColunas(row)
  const usadas = new Set<string>()
  const pegar = (campo: CampoColuna): string | undefined => {
    const col = resolverColuna(mapa, campo, usadas)
    if (col === undefined) return undefined
    usadas.add(col)
    return col
  }
  // Ordem de resolução: os mais específicos primeiro (nascimento e admissão
  // antes de matrícula, para uma coluna de data não ser comida pela de matrícula).
  return {
    nascimento: pegar(CAMPO.NASCIMENTO),
    // Informações complementares: recados ANTES de residencial/celular ("Fone
    // de Recados" não pode ser comida pelo termo genérico de telefone); estado
    // civil antes dos telefones. Nenhum colide com as colunas existentes.
    foneRecado: pegar(CAMPO.FONE_RECADO),
    foneResidencial: pegar(CAMPO.FONE_RESIDENCIAL),
    foneCelular: pegar(CAMPO.FONE_CELULAR),
    estadoCivil: pegar(CAMPO.ESTADO_CIVIL),
    etnia: pegar(CAMPO.ETNIA),
    genero: pegar(CAMPO.GENERO),
    datasMatriculas: Object.keys(mapa).length ? coletarDatasAdmissao(mapa, usadas) : [],
    nome: pegar(CAMPO.NOME),
    email: pegar(CAMPO.EMAIL),
    unidade: pegar(CAMPO.UNIDADE),
    cpf: pegar(CAMPO.CPF),
    status: pegar(CAMPO.STATUS),
    periodo: pegar(CAMPO.PERIODO_FIXACAO),
    codigosSama: coletarPorCampo(mapa, CAMPO.CODIGO_SAMA, usadas),
    cargos: coletarPorCampo(mapa, CAMPO.CARGOS, usadas),
    especialidades: coletarEspecialidades(mapa, usadas),
    matriculas: coletarMatriculas(mapa, usadas),
  }
}

/** Todas as colunas (não usadas) que casam com o campo, na ordem real da planilha. */
function coletarPorCampo(
  mapa: Record<string, string>,
  campo: CampoColuna,
  usadas: Set<string>,
): string[] {
  const achadas: string[] = []
  for (const { campo: c, termo } of CONTAINS_CAMPO) {
    if (c !== campo) continue
    for (const key of Object.keys(mapa)) {
      const col = mapa[key]
      if ((key.includes(termo) || casarExato(key, campo)) && !usadas.has(col)) {
        usadas.add(col)
        achadas.push(col)
      }
    }
  }
  return achadas
}

/** Exato também conta no coletor (ex.: coluna "Cargo" não tem termo contido especial). */
function casarExato(chaveNormalizada: string, campo: CampoColuna): boolean {
  return NOMES_CAMPO[campo].some((n) => normalizarChaveColuna(n) === chaveNormalizada)
}

/** Colunas de especialidade (as 3 posições), na ordem 1/2/3 do cabeçalho. */
function coletarEspecialidades(mapa: Record<string, string>, usadas: Set<string>): string[] {
  const achadas: string[] = []
  const nomesEsp = [
    ...NOMES_CAMPO[CAMPO.ESPECIALIDADE].map((n) => normalizarChaveColuna(n)),
    'especialidade 2',
    'especialidade2',
    'pós 2',
    'pos 2',
    'especialidade 3',
    'especialidade3',
    'pós 3',
    'pos 3',
  ]
  for (const key of Object.keys(mapa)) {
    if (usadas.has(mapa[key])) continue
    const n = normalizarChaveColuna(key)
    if (nomesEsp.includes(n) || (/^especialidade\s*\d$/.test(n) && !usadas.has(mapa[key]))) {
      usadas.add(mapa[key])
      achadas.push(mapa[key])
    }
  }
  return achadas
}

/** Colunas de matrícula (excluindo as de data já resolvidas). */
function coletarMatriculas(mapa: Record<string, string>, usadas: Set<string>): string[] {
  const achadas: string[] = []
  for (const key of Object.keys(mapa)) {
    const col = mapa[key]
    if (usadas.has(col)) continue
    // Exato primeiro
    if (NOMES_CAMPO[CAMPO.MATRICULA].some((n) => normalizarChaveColuna(n) === key)) {
      usadas.add(col)
      achadas.push(col)
      continue
    }
    if (key.includes('matricula')) {
      usadas.add(col)
      achadas.push(col)
    }
  }
  return achadas
}

/** Colunas de data de admissão/ingresso (não usadas por nascimento). */
function coletarDatasAdmissao(mapa: Record<string, string>, usadas: Set<string>): string[] {
  const achadas: string[] = []
  for (const { campo: c, termo } of CONTAINS_CAMPO) {
    if (c !== CAMPO.DATA_ADMISSAO) continue
    for (const key of Object.keys(mapa)) {
      const col = mapa[key]
      if (usadas.has(col)) continue
      // "Matrícula e Ingresso" é coluna ÚNICA de matrícula — fica para
      // coletarMatriculas, não entra como coluna de data.
      if (key.includes('matricula')) continue
      if (key.includes(termo) || casarExato(key, CAMPO.DATA_ADMISSAO)) {
        usadas.add(col)
        achadas.push(col)
      }
    }
  }
  return achadas
}

function pegarValor(
  row: Record<string, unknown>,
  mapa: Record<string, string>,
  nomesPossiveis: string[],
): string {
  for (const nome of nomesPossiveis) {
    const chave = mapa[normalizarChaveColuna(nome)]
    if (chave !== undefined) {
      const v = celulaTexto(row[chave])
      if (v) return v
    }
  }
  return ''
}

/**
 * Faz o PARSE completo do arquivo (somente leitura, nada é gravado):
 * - aba "Profissionais 2"
 * - agrupa as 1.453 linhas por e-mail (o mesmo profissional pode repetir
 *   por ter mais de uma matrícula/cargo — formações são acumuladas)
 */
export function normalizarNomeCatalogo(valor: string): string {
  return normalizarChaveColuna(valor)
}

export interface CatalogosImportacao {
  generos: Genero[]
  etnias: Etnia[]
  estadosCivis: EstadoCivil[]
}

export async function carregarCatalogosImportacao(): Promise<CatalogosImportacao> {
  const [generos, etnias, estadosCivis] = await Promise.all([
    supabase.from('generos').select('id, nome').order('nome'),
    supabase.from('etnias').select('id, nome').order('nome'),
    supabase.from('estados_civis').select('id, nome').order('nome'),
  ])
  const erro = [generos.error, etnias.error, estadosCivis.error].find(Boolean)
  if (erro) throw erro
  return {
    generos: (generos.data ?? []) as Genero[],
    etnias: (etnias.data ?? []) as Etnia[],
    estadosCivis: (estadosCivis.data ?? []) as EstadoCivil[],
  }
}

export async function previaImportacaoProfissionais(
  arquivo: File,
  catalogos?: CatalogosImportacao,
): Promise<PreviaImportacao> {
  const XLSX = await carregarSheetJS()
  const buffer = await arquivo.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array' })
  const nomeAba =
    wb.SheetNames.find((n: string) => n.toLowerCase().includes('profissionais')) ?? wb.SheetNames[0]
  if (!nomeAba) throw new Error('O arquivo não possui aba de profissionais.')
  const sheet = wb.Sheets[nomeAba]
  const json: Array<Record<string, unknown>> = XLSX.utils.sheet_to_json(sheet, { defval: null })
  const cat = catalogos ?? (await carregarCatalogosImportacao())

  const linhasAgrupadas = new Map<string, LinhaProfissionalXlsx & { _chave: string }>()

  for (let i = 0; i < json.length; i++) {
    const row = json[i]
    const colunas = resolverColunas(row)
    const valor = (col: string | undefined): string => (col ? celulaTexto(row[col]) : '')
    const nome = valor(colunas.nome)
    const email = valor(colunas.email).toLowerCase()
    const unidade = valor(colunas.unidade)
    const cpf = valor(colunas.cpf)
    const cargos: string[] = []
    for (const c of colunas.cargos) {
      const v = valor(c)
      if (v)
        cargos.push(
          ...v
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean),
        )
    }
    const codigosSama: string[] = []
    for (const c of colunas.codigosSama) {
      const v = valor(c)
      if (v)
        codigosSama.push(
          ...v
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean),
        )
    }
    const celulas = colunas.especialidades.map((c) => valor(c)).slice(0, 3)
    while (celulas.length < 3) celulas.push('')
    const statusLido = normalizarStatusPlanilha(valor(colunas.status))
    const periodoLido = normalizarPeriodoFixacao(valor(colunas.periodo))
    // Informações complementares: nomes de catálogo e telefones (texto livre).
    const generoBruto = valor(colunas.genero)
    const etniaBruta = valor(colunas.etnia)
    const estadoCivilBruto = valor(colunas.estadoCivil)
    const colunasInfoComplementar = {
      genero: colunas.genero !== undefined,
      etnia: colunas.etnia !== undefined,
      estadoCivil: colunas.estadoCivil !== undefined,
      foneResidencial: colunas.foneResidencial !== undefined,
      foneCelular: colunas.foneCelular !== undefined,
      foneRecado: colunas.foneRecado !== undefined,
    }
    // normalizarTelefone é a MESMA função de salvarProfissional (cadastro manual);
    // vazio/ausente volta como '' e grava NULL (a RPC trata '').
    const foneResidencial = normalizarTelefone(valor(colunas.foneResidencial)) ?? ''
    const foneCelular = normalizarTelefone(valor(colunas.foneCelular)) ?? ''
    const foneRecado = normalizarTelefone(valor(colunas.foneRecado)) ?? ''
    // Data de Nascimento: lida da planilha e convertida para AAAA-MM-DD com o
    // mesmo converterDataPlanilha das demais datas (dd/mm/aaaa, ISO e serial).
    const nascimentoBruto = valor(colunas.nascimento)
    const nascimentoConvertido = converterDataPlanilha(nascimentoBruto)
    const nascimentoIlegivelLinha = !nascimentoConvertido && !!nascimentoBruto.trim()
    // Matrícula(s) + Data de ingresso/admissão: coluna única "matrícula e
    // ingresso" ou pares "matrícula" + "data de admissão/ingresso".
    const matriculasLinha: Array<{ matricula: string; data: string | null }> = []
    let temMatriculaSemData = false
    const empurrarMatricula = (matricula: string, dataBruta: string) => {
      const mat = matricula.trim()
      if (!mat) return
      const jaTem = matriculasLinha.some((m) => m.matricula === mat)
      const data = converterDataPlanilha(dataBruta)
      if (!jaTem) matriculasLinha.push({ matricula: mat, data })
      else if (data && !matriculasLinha.find((m) => m.matricula === mat)!.data)
        matriculasLinha.find((m) => m.matricula === mat)!.data = data
      if (!data && dataBruta.trim()) temMatriculaSemData = true
    }
    // Coluna única "matrícula e ingresso" OU pares "matrícula" + data de
    // admissão/ingresso — tudo resolvido pelo mesmo normalizador de cabeçalhos
    // (DT_ADM, DATA_ADMISSAO e afins casam aqui também).
    const colunasUnicas = colunas.matriculas.filter((c) =>
      /ingresso|adm/i.test(normalizarChaveColuna(c)),
    )
    const colunasMatricula = colunas.matriculas.filter((c) => !colunasUnicas.includes(c))
    if (colunasUnicas.length > 0) {
      // Ex.: "Matrícula e Ingresso": "12345 01/03/2020" ou "12345 - 01/03/2020"
      for (const col of colunasUnicas) {
        const v = valor(col)
        if (!v) continue
        const partes = v.split(/(?=\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/)
        let mat = ''
        for (const parte of partes) {
          const t = parte.trim()
          if (!t) continue
          const data = converterDataPlanilha(t)
          if (data) {
            empurrarMatricula(mat, t)
            mat = ''
          } else if (/^\d+$/.test(t.replace(/\s/g, ''))) {
            mat = t.replace(/\s/g, '')
          } else {
            mat = mat ? mat : t
          }
        }
        if (mat) empurrarMatricula(mat, '')
      }
    } else {
      const datas = colunas.datasMatriculas.map((c) => valor(c))
      colunasMatricula.forEach((col, idx) => {
        empurrarMatricula(valor(col), datas[idx] ?? datas[0] ?? '')
      })
    }

    const chave = email || `sem-email::${nome.toLowerCase()}`
    const existente = linhasAgrupadas.get(chave)
    if (existente) {
      // Acumula cargos/SAMA/células/matrículas adicionais do mesmo profissional
      for (const c of cargos) if (!existente.cargos.includes(c)) existente.cargos.push(c)
      for (const s of codigosSama)
        if (!existente.codigos_sama.includes(s)) existente.codigos_sama.push(s)
      if (generoBruto && !existente.genero_nome) existente.genero_nome = generoBruto
      if (etniaBruta && !existente.etnia_nome) existente.etnia_nome = etniaBruta
      if (estadoCivilBruto && !existente.estado_civil_nome)
        existente.estado_civil_nome = estadoCivilBruto
      if (foneResidencial && !existente.fone_residencial)
        existente.fone_residencial = foneResidencial
      if (foneCelular && !existente.fone_celular) existente.fone_celular = foneCelular
      if (foneRecado && !existente.fone_recado) existente.fone_recado = foneRecado
      // Coluna presente em qualquer linha repetida do mesmo profissional:
      // a chave vai no payload (a RPC sobrescreve/limpa nesse caso).
      if (colunas.genero !== undefined) existente.tem_coluna_genero = true
      if (colunas.etnia !== undefined) existente.tem_coluna_etnia = true
      if (colunas.estadoCivil !== undefined) existente.tem_coluna_estado_civil = true
      if (colunas.foneResidencial !== undefined) existente.tem_coluna_fone_residencial = true
      if (colunas.foneCelular !== undefined) existente.tem_coluna_fone_celular = true
      if (colunas.foneRecado !== undefined) existente.tem_coluna_fone_recado = true
      if (unidade && !existente.unidade_nome) existente.unidade_nome = unidade
      if (cpf && !existente.cpf) existente.cpf = cpf
      for (let k = 0; k < 3; k++) {
        if (celulas[k] && !existente.celulasBrutas[k]) existente.celulasBrutas[k] = celulas[k]
      }
      for (const m of matriculasLinha) {
        const alvo = existente.matriculas.find((x) => x.matricula === m.matricula)
        if (alvo) {
          if (m.data && !alvo.data) alvo.data = m.data
        } else {
          existente.matriculas.push(m)
        }
      }
      if (statusLido.status && !existente.status) {
        existente.status = statusLido.status
        existente.status_original = statusLido.original
      }
      if (periodoLido.periodo && !existente.periodo_fixacao) {
        existente.periodo_fixacao = periodoLido.periodo
        existente.periodo_fixacao_original = periodoLido.original
      }
      if (!existente.data_nascimento && nascimentoConvertido) {
        existente.data_nascimento = nascimentoConvertido
        existente.nascimentoIlegivel = false
      }
      if (nascimentoIlegivelLinha) existente.nascimentoIlegivel = true
      if (temMatriculaSemData) existente.matriculaSemData = true
    } else {
      linhasAgrupadas.set(chave, {
        _chave: chave,
        linha: i + 2, // +2: cabeçalho + 1-based
        nome,
        email,
        unidade_nome: unidade,
        cpf,
        cargos,
        codigos_sama: codigosSama,
        celulasBrutas: celulas,
        status: statusLido.status,
        status_original: statusLido.original,
        periodo_fixacao: periodoLido.periodo,
        periodo_fixacao_original: periodoLido.original,
        matriculas: matriculasLinha,
        matriculaSemData: temMatriculaSemData,
        data_nascimento: nascimentoConvertido,
        nascimentoIlegivel: nascimentoIlegivelLinha,
        genero_nome: generoBruto,
        etnia_nome: etniaBruta,
        estado_civil_nome: estadoCivilBruto,
        fone_residencial: foneResidencial,
        fone_celular: foneCelular,
        fone_recado: foneRecado,
        generoNaoEncontrado: false,
        etniaNaoEncontrada: false,
        estadoCivilNaoEncontrado: false,
        tem_coluna_genero: colunasInfoComplementar.genero,
        tem_coluna_etnia: colunasInfoComplementar.etnia,
        tem_coluna_estado_civil: colunasInfoComplementar.estadoCivil,
        tem_coluna_fone_residencial: colunasInfoComplementar.foneResidencial,
        tem_coluna_fone_celular: colunasInfoComplementar.foneCelular,
        tem_coluna_fone_recado: colunasInfoComplementar.foneRecado,
      })
    }
  }

  const linhas: LinhaPreviaImportacao[] = []
  const titulosNormalizados: PreviaImportacao['titulosNormalizados'] = []
  let comEspecialidadeAtribuida = 0
  let foraDaEducacao = 0
  let emExcecao = 0
  let importados = 0
  let atualizados = 0
  let ignorados = 0
  let semCpf = 0
  let cpfInvalido = 0
  let statusIlegivel = 0
  let periodoForaCatalogo = 0
  let matriculasSemData = 0
  let nascimentoIlegivel = 0
  let generoNaoEncontradoCount = 0
  let etniaNaoEncontradaCount = 0
  let estadoCivilNaoEncontradoCount = 0
  const generosNaoEncontrados = new Set<string>()
  const etniasNaoEncontradas = new Set<string>()
  const estadosCivisNaoEncontrados = new Set<string>()
  const especializacoesNovas = new Set<string>()

  for (const grp of linhasAgrupadas.values()) {
    const formacoes: FormacaoPrevia[] = []
    let temEspecialidade = false
    let temExcecao = false
    for (let k = 0; k < grp.celulasBrutas.length; k++) {
      const bruta = grp.celulasBrutas[k]
      if (!bruta) continue
      const processada = processarCelulaTitulo(bruta)
      const normalizado: TituloNormalizado = processada.normalizado
      if (processada.classificacao === 'INVALIDO_EXCECAO') {
        temExcecao = true
        emExcecao++
      } else {
        if (processada.classificacao === 'FORA_DA_EDUCACAO') foraDaEducacao++
        if (processada.especialidadeAtribuida) temEspecialidade = true
        formacoes.push({
          titulo: normalizado.titulo,
          horas: normalizado.horas,
          observacao: normalizado.observacao,
          original: normalizado.original,
          ordem: (k + 1) as 1 | 2 | 3,
          classificacao: processada.classificacao,
          especialidade: processada.especialidadeAtribuida,
          motivoExcecao: processada.motivoExcecao,
        })
        titulosNormalizados.push({
          original: normalizado.original,
          titulo: normalizado.titulo,
          horas: normalizado.horas,
          observacao: normalizado.observacao,
        })
      }
    }
    const temFormacao = formacoes.length > 0
    let acao: 'CRIAR' | 'ATUALIZAR' | 'IGNORAR' = 'IGNORAR'
    if (temFormacao || temEspecialidade) {
      acao = 'ATUALIZAR' // prévia: decidido em runtime pela RPC (existência por e-mail)
      atualizados++
      importados++
    } else {
      ignorados++
    }
    // Informações complementares: resolve o NOME do catálogo para a entidade
    // (casamento normalizado igual ao da tela de Profissionais), marca o que
    // não casou para o usuário decidir (criar o valor ou corrigir a planilha).
    // Nada aqui bloqueia o lote — campo vazio segue como ''/NULL.
    const genero = cat.generos.find(
      (g) => normalizarNomeCatalogo(g.nome) === normalizarNomeCatalogo(grp.genero_nome),
    )
    const etnia = cat.etnias.find(
      (e) => normalizarNomeCatalogo(e.nome) === normalizarNomeCatalogo(grp.etnia_nome),
    )
    const estadoCivil = cat.estadosCivis.find(
      (ec) => normalizarNomeCatalogo(ec.nome) === normalizarNomeCatalogo(grp.estado_civil_nome),
    )
    const generoNaoEncontrado = !genero && !!grp.genero_nome.trim()
    const etniaNaoEncontrada = !etnia && !!grp.etnia_nome.trim()
    const estadoCivilNaoEncontrado = !estadoCivil && !!grp.estado_civil_nome.trim()
    if (generoNaoEncontrado) generosNaoEncontrados.add(grp.genero_nome.trim())
    if (etniaNaoEncontrada) etniasNaoEncontradas.add(grp.etnia_nome.trim())
    if (estadoCivilNaoEncontrado) estadosCivisNaoEncontrados.add(grp.estado_civil_nome.trim())
    linhas.push({
      ...grp,
      acao,
      formacoes,
      temEspecialidadeAtribuida: temEspecialidade,
      temExcecao,
      situacaoCpf: situacaoCpfDaLinha(grp.cpf),
      tem_coluna_genero: grp.tem_coluna_genero,
      tem_coluna_etnia: grp.tem_coluna_etnia,
      tem_coluna_estado_civil: grp.tem_coluna_estado_civil,
      tem_coluna_fone_residencial: grp.tem_coluna_fone_residencial,
      tem_coluna_fone_celular: grp.tem_coluna_fone_celular,
      tem_coluna_fone_recado: grp.tem_coluna_fone_recado,
      genero_resolvido_id: genero?.id ?? null,
      etnia_resolvida_id: etnia?.id ?? null,
      estado_civil_resolvido_id: estadoCivil?.id ?? null,
      generoNaoEncontrado,
      etniaNaoEncontrada,
      estadoCivilNaoEncontrado,
    })
    if (generoNaoEncontrado) generoNaoEncontradoCount++
    if (etniaNaoEncontrada) etniaNaoEncontradaCount++
    if (estadoCivilNaoEncontrado) estadoCivilNaoEncontradoCount++
    if (temEspecialidade) comEspecialidadeAtribuida++
    if (linhas[linhas.length - 1].situacaoCpf === 'VAZIO') semCpf++
    else if (linhas[linhas.length - 1].situacaoCpf === 'INVALIDO') cpfInvalido++
    if (!grp.status) statusIlegivel++
    if (grp.periodo_fixacao_original && !grp.periodo_fixacao) periodoForaCatalogo++
    if (grp.matriculaSemData) matriculasSemData++
    if (grp.nascimentoIlegivel) nascimentoIlegivel++
    // Título educacional (não exceção, não fora da educação) sem casamento
    // claro com o catálogo → a RPC criará especialização nova com esse título.
    for (const f of formacoes) {
      if (f.classificacao === 'EDUCACAO_SEM_ESPECIALIDADE') {
        especializacoesNovas.add(f.titulo)
      }
    }
  }

  return {
    totalLinhas: json.length,
    importados,
    atualizados,
    ignorados,
    comEspecialidadeAtribuida,
    foraDaEducacao,
    emExcecao,
    semCpf,
    cpfInvalido,
    statusIlegivel,
    periodoForaCatalogo,
    matriculasSemData,
    nascimentoIlegivel,
    generoNaoEncontrado: generoNaoEncontradoCount,
    etniaNaoEncontrada: etniaNaoEncontradaCount,
    estadoCivilNaoEncontrado: estadoCivilNaoEncontradoCount,
    generosNaoEncontrados: [...generosNaoEncontrados].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    etniasNaoEncontradas: [...etniasNaoEncontradas].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    estadosCivisNaoEncontrados: [...estadosCivisNaoEncontrados].sort((a, b) =>
      a.localeCompare(b, 'pt-BR'),
    ),
    especializacoesNovas: [...especializacoesNovas].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    titulosNormalizados: titulosNormalizados.slice(0, 30),
    linhas,
  }
}

/**
 * Traduz erros crus do banco (PostgREST/Postgres) para uma mensagem amigável
 * em português. A RPC já lança mensagens amigáveis (CPF duplicado, etc.) e
 * essas passam direto; qualquer outro erro vira texto genérico — nunca o
 * "duplicate key value violates unique constraint ..." cru.
 */
export function traduzirErroGravacao(mensagemErro: string | undefined): string {
  const msg = (mensagemErro ?? '').trim()
  if (!msg) return 'Falha ao gravar a importação de profissionais. Tente novamente.'
  // Mensagens amigáveis lançadas pela RPC passam direto.
  if (
    msg.startsWith('Não foi possível gravar:') ||
    msg.startsWith('Corpo de importação inválido')
  ) {
    return msg
  }
  if (/duplicate key|unique constraint|profissionais_cpf_unico/i.test(msg)) {
    return (
      'Não foi possível gravar: a planilha traz um CPF que já está cadastrado para outro ' +
      'profissional. Gere a pré-visualização novamente — as linhas com CPF duplicado ficam ' +
      'sinalizadas em vermelho com o nome de quem já tem o CPF. Corrija a planilha e importe novamente.'
    )
  }
  if (/permission denied|row-level security/i.test(msg)) {
    return 'Você não tem permissão para gravar esta importação. Fale com um administrador.'
  }
  if (/violates foreign key/i.test(msg)) {
    return (
      'Não foi possível gravar: há um vínculo inválido na planilha (unidade, cargo ou ' +
      'especialidade inexistente no cadastro). Corrija a planilha e importe novamente.'
    )
  }
  // Qualquer outro erro cru do banco vira mensagem genérica com o resumo.
  return `Falha ao gravar a importação de profissionais. Tente novamente. (${resumirErro(msg)})`
}

/** Resumo curto de um erro técnico, sem o texto completo do Postgres. */
function resumirErro(msg: string): string {
  const semPrefixo = msg.replace(/^[\s\S]*?(?:error:|Error:)\s*/i, '').trim()
  const primeiraLinha = semPrefixo.split('\n')[0] ?? msg
  return primeiraLinha.length > 160 ? `${primeiraLinha.slice(0, 160)}…` : primeiraLinha
}

/** Chama a RPC SECURITY DEFINER (gravação server-side, lote reversível). */
export async function gravarImportacaoProfissionais(
  linhas: LinhaPreviaImportacao[],
  arquivoNome: string,
  criarCatalogo = false,
): Promise<ResultadoImportacao> {
  // Rede de segurança no cliente (a recusa real é a RPC): CPF preenchido com
  // dígito verificador inválido NÃO vai para o servidor — o usuário vê a
  // mensagem amigável na hora, sem esperar o round-trip. Linha sem CPF segue.
  const invalidas = linhas.filter((l) => l.situacaoCpf === 'INVALIDO')
  if (invalidas.length > 0) {
    const nomeadas = invalidas
      .slice(0, 5)
      .map(
        (l) => `CPF ${formatarCpf(l.cpf)} (linha ${l.linha}, candidato ${l.nome || '(sem nome)'})`,
      )
      .join('; ')
    const resto = invalidas.length > 5 ? ` e mais ${invalidas.length - 5} linha(s)` : ''
    throw new Error(
      `Não foi possível gravar: ${invalidas.length} CPF(s) com dígito verificador inválido — ${nomeadas}${resto}. ` +
        'Corrija a planilha e importe novamente.',
    )
  }
  const payload = linhas.map((l) => {
    // Informações complementares: a RPC decide sobrescrever × preservar pela
    // PRESENÇA da chave no JSON (v_linha ? 'genero'). A chave só entra quando a
    // coluna existe na planilha — sem a coluna, o valor atual do profissional
    // é preservado; com a coluna, sobrescreve (vazio → NULL).
    const linhaPayload: Record<string, unknown> = {
      nome: l.nome,
      email: l.email,
      unidade_nome: l.unidade_nome,
      cpf: l.cpf,
      linha: String(l.linha),
      cargos: l.cargos,
      codigos_sama: l.codigos_sama,
      // Código SAMA escalar (primeiro da planilha) — é o campo que a RPC lê
      // (v_linha->>'codigo_sama'); sem ele gravaria o fallback SEM-SAMA-<hash>.
      codigo_sama: l.codigos_sama[0] ?? '',
      // Status da planilha normalizado (vazio/ilegível → a RPC assume 'PS').
      status: l.status ?? '',
      // Período de fixação (catálogo Manhã/Tarde/Integral/Noite) ou vazio.
      periodo_fixacao: l.periodo_fixacao,
      // Matrícula(s) + data de ingresso: [{matricula, data 'AAAA-MM-DD' | null}]
      matriculas: l.matriculas,
      // Data de nascimento ('AAAA-MM-DD' ou vazio) — a RPC grava no INSERT e,
      // no caminho de atualização, só preenche quando o campo está vazio.
      data_nascimento: l.data_nascimento ?? '',
      formacoes: l.formacoes
        .filter((f) => f.classificacao !== 'INVALIDO_EXCECAO')
        .map((f) => ({
          titulo: f.titulo,
          horas: f.horas,
          observacao: f.observacao,
          original: f.original,
          ordem: f.ordem,
          // Título educacional sem casamento claro cria especialização nova
          // no catálogo (flag lida pela RPC); casamento claro não cria.
          criar_especializacao_nova: f.classificacao === 'EDUCACAO_SEM_ESPECIALIDADE',
          especialidade_nome: f.especialidade,
        })),
      excecoes: l.formacoes
        .filter((f) => f.classificacao === 'INVALIDO_EXCECAO')
        .map((f) => ({ original: f.original, motivo: f.motivoExcecao ?? '' })),
    }
    // Ids resolvidos na prévia contra o catálogo carregado do banco (nunca um
    // id que não veio de lá) + nome cru da planilha (a RPC revalida o fold e,
    // com criar_catalogo, cria o valor faltante).
    if (l.tem_coluna_genero) {
      linhaPayload.genero = l.genero_nome
      linhaPayload.genero_id = l.genero_resolvido_id ?? ''
    }
    if (l.tem_coluna_etnia) {
      linhaPayload.etnia = l.etnia_nome
      linhaPayload.etnia_id = l.etnia_resolvida_id ?? ''
    }
    if (l.tem_coluna_estado_civil) {
      linhaPayload.estado_civil = l.estado_civil_nome
      linhaPayload.estado_civil_id = l.estado_civil_resolvido_id ?? ''
    }
    // FONE_RECADO (singular na planilha) grava em profissionais.fone_recados.
    if (l.tem_coluna_fone_residencial) linhaPayload.fone_residencial = l.fone_residencial
    if (l.tem_coluna_fone_celular) linhaPayload.fone_celular = l.fone_celular
    if (l.tem_coluna_fone_recado) linhaPayload.fone_recado = l.fone_recado
    // Checkbox global do usuário: a RPC cria no catálogo o valor de Gênero/
    // Etnia/Estado Civil que não casou (por linha, para simplicidade).
    if (criarCatalogo) linhaPayload.criar_catalogo = true
    return linhaPayload
  })

  const usuario = await getUsuarioAtualParaAuditoria()
  const { data, error } = await supabase.rpc('importar_profissionais_lote', {
    p_arquivo_nome: arquivoNome,
    p_linhas: payload as unknown as Json,
    p_usuario_nome: usuario.nome,
    p_usuario_email: usuario.email,
  })
  if (error) {
    throw new Error(traduzirErroGravacao(error.message))
  }
  return (data ?? {}) as unknown as ResultadoImportacao
}

/** Reverte um lote inteiro de importação (RPC SECURITY DEFINER). */
export async function reverterImportacaoProfissionais(loteId: string): Promise<{
  formacoes_removidas: number
  especialidades_removidas: number
  profissionais_removidos: number
}> {
  const usuario = await getUsuarioAtualParaAuditoria()
  const { data, error } = await supabase.rpc('reverter_importacao_profissionais', {
    p_lote_id: loteId,
    p_usuario_nome: usuario.nome,
    p_usuario_email: usuario.email,
  })
  if (error) {
    throw new Error(error.message || 'Falha ao reverter a importação.')
  }
  return (data ?? {
    formacoes_removidas: 0,
    especialidades_removidas: 0,
    profissionais_removidos: 0,
  }) as {
    formacoes_removidas: number
    especialidades_removidas: number
    profissionais_removidos: number
  }
}

export interface LoteImportacaoLista {
  id: string
  codigo: string | null
  arquivo_nome: string
  total_linhas: number
  profissionais_novos: number
  profissionais_atualizados: number
  formacoes_criadas: number
  formacoes_atualizadas: number
  especialidades_atribuidas: number
  excecoes: number
  status: string
  usuario_nome: string | null
  created_at: string
  /** false = lote do mecanismo antigo, sem rastreio em importacoes_profissionais_itens. */
  tem_rastreio: boolean
}

/** Lista os lotes de importação (para reverter/relançar), marcando quais têm rastreio detalhado. */
export async function carregarLotesImportacao(): Promise<Array<LoteImportacaoLista>> {
  const { data, error } = await supabase
    .from('importacoes_profissionais_lote')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  const lotes = (data ?? []) as unknown as Array<LoteImportacaoLista>
  if (lotes.length === 0) return []

  // Rastreio detalhado (tabela importacoes_profissionais_itens, criada em 06/12):
  // lotes sem itens nela são do mecanismo antigo — a reversão deles usa o
  // fallback do marcador IMP-/SEM-SAMA- no codigo_sama.
  const { data: itens, error: erroItens } = await (supabase as any)
    .from('importacoes_profissionais_itens')
    .select('importacao_lote_id')
    .in(
      'importacao_lote_id',
      lotes.map((l) => l.id),
    )
  if (erroItens) throw erroItens
  const comRastreio = new Set<string>(
    ((itens ?? []) as Array<{ importacao_lote_id: string }>).map((i) => i.importacao_lote_id),
  )
  return lotes.map((l) => ({ ...l, tem_rastreio: comRastreio.has(l.id) }))
}

/** Carrega as exceções da última importação (lista navegável/corrigível). */
export async function carregarExcecoesImportacao(): Promise<
  Array<{
    id: string
    nome_profissional: string
    email_profissional: string
    original: string
    motivo: string
    resolvido: boolean
    especialidade_nome_corrigida: string | null
  }>
> {
  const { data, error } = await (supabase as any)
    .from('importacoes_profissionais_excecoes')
    .select('*')
    .eq('resolvido', false)
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return data ?? []
}

export { ROTULOS_CLASSIFICACAO }
