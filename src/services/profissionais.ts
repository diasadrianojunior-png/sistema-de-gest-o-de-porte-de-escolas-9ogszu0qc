import { supabase } from '@/lib/supabase/client'
import {
  Profissional,
  ProfissionalVaga,
  VagaReal,
  ClasseProfissional,
  TipoVinculoVaga,
  Especializacao,
  PeriodoFixacao,
  PERIODOS_FIXACAO,
  ProfissionalMatriculaAdmissao,
} from '@/types/gestao-escolar'
import { registrarAuditoria } from './auditoria'
import { getUnidadesPermitidasUsuarioLogado } from './usuario-unidade'
import {
  removerArquivoComprobatorio,
  excluirArquivosDoProfissional,
} from './profissionais-arquivos'

/** Opções exatas do "Status do Profissional" (decisão do usuário) */
export const STATUS_PROFISSIONAL = ['Fixado', 'PS', 'PSS'] as const
export type StatusProfissional = (typeof STATUS_PROFISSIONAL)[number]

export function rotuloStatusProfissional(status?: string | null): string {
  switch (status) {
    case 'Fixado':
      return 'Fixado'
    case 'PS':
      return 'PS'
    case 'PSS':
      return 'PSS'
    default:
      return '—'
  }
}

export interface ArquivoComprobatorio {
  nome: string
  caminho: string
  tamanho: number
}

/**
 * Normaliza o Código do Profissional no SAMA (remove espaços das bordas).
 */
export function normalizarCodigoSama(valor?: string | null): string {
  return (valor || '').trim().replace(/\s+/g, ' ')
}

/**
 * Valida o Código do Profissional no SAMA: campo OBRIGATÓRIO.
 * Retorna a mensagem amigável ou null quando válido.
 */
export function validarCodigoSama(valor?: string | null): string | null {
  const v = (valor || '').trim()
  if (!v) {
    return 'Código do Profissional no SAMA é obrigatório.'
  }
  if (v.length > 120) {
    return 'Código do Profissional no SAMA muito longo (máximo de 120 caracteres).'
  }
  return null
}

/**
 * Normaliza o CPF: remove tudo que não é dígito (pontos, hífen e espaços).
 */
export function normalizarCpf(valor?: string | null): string {
  return (valor || '').replace(/\D+/g, '')
}

/**
 * Formata o CPF para exibição no padrão 000.000.000-00.
 * Retorna o valor original (ou "—") quando não tem 11 dígitos.
 */
export function formatarCpf(valor?: string | null): string {
  const digitos = normalizarCpf(valor)
  if (digitos.length !== 11) {
    return valor && valor.trim() ? valor.trim() : '—'
  }
  return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
}

/**
 * Valida o DÍGITO VERIFICADOR do CPF pelo algoritmo oficial (módulo 11):
 * os 9 primeiros dígitos geram o 10º dígito, e os 10 primeiros geram o 11º.
 * Também rejeita as sequências com todos os dígitos iguais
 * (000.000.000-00, 111.111.111-11, …), que passariam pelo algoritmo.
 * Retorna true quando os dígitos verificadores conferem.
 */
export function validarDigitosVerificadoresCpf(digitos: string): boolean {
  if (!/^\d{11}$/.test(digitos)) return false

  // Sequência inválida conhecida: todos os 11 dígitos iguais
  if (/^(\d)\1{10}$/.test(digitos)) return false

  const calcularDigito = (trecho: string): number => {
    let soma = 0
    for (let i = 0; i < trecho.length; i++) {
      soma += Number(trecho[i]) * (trecho.length + 1 - i)
    }
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }

  const dv1 = calcularDigito(digitos.slice(0, 9))
  if (Number(digitos[9]) !== dv1) return false

  const dv2 = calcularDigito(digitos.slice(0, 10))
  return Number(digitos[10]) === dv2
}

/**
 * Valida o CPF: campo OBRIGATÓRIO com 11 dígitos numéricos, sequências com
 * todos os dígitos iguais rejeitadas e DÍGITO VERIFICADOR conferido pelo
 * algoritmo oficial (módulo 11).
 * Retorna a mensagem amigável ou null quando válido.
 */
export function validarCpf(valor?: string | null): string | null {
  const digitos = normalizarCpf(valor)
  if (!digitos) {
    return 'CPF é obrigatório.'
  }
  if (digitos.length !== 11) {
    return 'CPF inválido: informe os 11 dígitos do CPF (somente números; pontos e hífen são aceitos).'
  }
  if (/^(\d)\1{10}$/.test(digitos)) {
    return 'CPF inválido: sequências com todos os dígitos iguais (ex.: 000.000.000-00, 111.111.111-11) não são CPFs válidos. Verifique o número informado.'
  }
  if (!validarDigitosVerificadoresCpf(digitos)) {
    return 'CPF inválido: o dígito verificador não confere com os 9 primeiros dígitos. Revise o número do CPF digitado (ex.: 000.000.000-00).'
  }
  return null
}

/**
 * Verifica se o CPF já está cadastrado em outro profissional.
 * Usado para bloquear duplicidade com mensagem amigável ANTES de atingir
 * o índice UNIQUE do banco (o banco é a rede de segurança).
 */
export async function existeCpf(
  cpf: string,
  profissionalIdAtual?: string | null,
): Promise<boolean> {
  const digitos = normalizarCpf(cpf)
  if (!digitos) return false

  let query = db.from('profissionais').select('id').eq('cpf', digitos)
  if (profissionalIdAtual) {
    query = query.neq('id', profissionalIdAtual)
  }

  const { data, error } = await query
  if (error) {
    console.error('Erro ao verificar duplicidade de CPF:', error)
    // Em caso de erro na verificação, deixa seguir: o índice UNIQUE do banco é a barreira final
    return false
  }

  return (data || []).length > 0
}

/**
 * Verifica se o Código do Profissional no SAMA já existe em outro profissional
 * (case-insensitive, ignora espaços das bordas). Usado para bloquear duplicidade
 * com mensagem amigável ANTES de atingir a constraint UNIQUE do banco.
 */
export async function existeCodigoSama(
  codigoSama: string,
  profissionalIdAtual?: string | null,
): Promise<boolean> {
  const v = (codigoSama || '').trim()
  if (!v) return false

  let query = db.from('profissionais').select('id').ilike('codigo_sama', v)

  if (profissionalIdAtual) {
    query = query.neq('id', profissionalIdAtual)
  }

  const { data, error } = await query
  if (error) {
    console.error('Erro ao verificar duplicidade do Código do Profissional no SAMA:', error)
    // Em caso de erro na verificação, deixa seguir: a constraint UNIQUE do banco é a barreira final
    return false
  }

  return (data || []).length > 0
}

/**
 * Normaliza a lista de Matrículas: trim, remove vazios e duplicadas.
 */
export function normalizarMatriculas(valor?: string[] | null): string[] {
  const lista = valor || []
  const vistas = new Set<string>()
  const resultado: string[] = []
  for (const item of lista) {
    const v = (item || '').trim()
    if (!v) continue
    const chave = v.toLowerCase()
    if (vistas.has(chave)) continue
    vistas.add(chave)
    resultado.push(v)
  }
  return resultado
}

/**
 * Normaliza a lista de pares Matrícula + Data de Admissão: trim da matrícula,
 * remove linhas sem matrícula e mantém apenas a primeira ocorrência de cada
 * matrícula (repetidas são descartadas).
 */
export function normalizarMatriculasAdmissoes(
  valor?: ProfissionalMatriculaAdmissao[] | null,
): ProfissionalMatriculaAdmissao[] {
  const lista = valor || []
  const vistas = new Set<string>()
  const resultado: ProfissionalMatriculaAdmissao[] = []
  for (const item of lista) {
    const matricula = (item?.matricula || '').trim()
    if (!matricula) continue
    const chave = matricula.toLowerCase()
    if (vistas.has(chave)) continue
    vistas.add(chave)
    resultado.push({
      matricula,
      data_admissao: (item?.data_admissao || '').trim() || null,
    })
  }
  return resultado
}

/**
 * Valida os pares Matrícula + Data de Admissão:
 * - ao menos um par (matrícula obrigatória);
 * - sem matrícula repetida;
 * - toda matrícula informada precisa ter a sua Data de Admissão.
 * Retorna a mensagem amigável ou null quando válido.
 */
export function validarMatriculasAdmissoes(
  valor?: ProfissionalMatriculaAdmissao[] | null,
): string | null {
  const lista = normalizarMatriculasAdmissoes(valor)
  if (lista.length === 0) {
    return 'Informe ao menos uma Matrícula para o profissional.'
  }
  const informadas = (valor || []).filter((p) => (p?.matricula || '').trim())
  const datasFaltando = informadas.filter((p) => !(p?.data_admissao || '').trim()).length
  if (datasFaltando > 0) {
    return datasFaltando === 1
      ? 'Data de Admissão obrigatória: cada matrícula informada precisa ter a sua própria Data de Admissão.'
      : `Data de Admissão obrigatória: ${datasFaltando} matrículas estão sem a sua Data de Admissão.`
  }
  return null
}

/**
 * Valida as Matrículas: campo OBRIGATÓRIO (ao menos uma), sem repetição.
 * Retorna a mensagem amigável ou null quando válido.
 */
export function validarMatriculas(valor?: string[] | null): string | null {
  const lista = normalizarMatriculas(valor)
  if (lista.length === 0) {
    return 'Informe ao menos uma Matrícula para o profissional.'
  }
  return null
}

/**
 * Verifica se alguma das matrículas já está vinculada a outro profissional.
 * Retorna a matrícula em conflito ou null quando não há conflito.
 */
export async function existeMatriculaProfissional(
  matriculas: string[],
  profissionalIdAtual?: string | null,
): Promise<string | null> {
  const lista = normalizarMatriculas(matriculas)
  if (lista.length === 0) return null

  let query = db.from('profissionais').select('id, matriculas')
  if (profissionalIdAtual) {
    query = query.neq('id', profissionalIdAtual)
  }

  const { data, error } = await query
  if (error) {
    console.error('Erro ao verificar duplicidade de Matrículas:', error)
    return null
  }

  const alvo = new Set(lista.map((m) => m.toLowerCase()))
  for (const row of (data || []) as { matriculas?: string[] | null }[]) {
    for (const m of row.matriculas || []) {
      if (alvo.has((m || '').trim().toLowerCase())) {
        return m
      }
    }
  }
  return null
}

/**
 * Valida o Status do Profissional: OBRIGATÓRIO, uma das opções Fixado | PS | PSS.
 */
export function validarStatusProfissional(valor?: string | null): string | null {
  const v = (valor || '').trim()
  if (!v) {
    return 'Status do Profissional é obrigatório.'
  }
  if (!STATUS_PROFISSIONAL.includes(v as StatusProfissional)) {
    return `Status do Profissional inválido: use apenas Fixado, PS ou PSS (recebido "${v}").`
  }
  return null
}

/**
 * Valida os Arquivos Comprobatórios de Especialidade(s):
 * obrigatórios SOMENTE quando o profissional tem ao menos uma especialidade.
 * Retorna a mensagem amigável ou null quando válido.
 */
export function validarArquivosComprobatorios(
  temEspecialidade: boolean,
  arquivos?: ArquivoComprobatorio[] | null,
): string | null {
  if (temEspecialidade && (!arquivos || arquivos.length === 0)) {
    return 'Arquivo(s) Comprobatório(s) de Especialidade(s) obrigatório(s): anexe ao menos um documento (ex.: Histórico Escolar, Certificado de Conclusão de Curso) porque há especialidade selecionada.'
  }
  return null
}

const db = supabase as any

export interface VinculoVagaInput {
  vaga_id: string
  titular: boolean
  cargo_id?: string | null
  tipo_vinculo?: TipoVinculoVaga // 'CARGO' | 'FUNCAO'
}

export interface SalvarProfissionalInput {
  id?: string
  nome: string
  unidade_escolar_id: string
  ativo?: boolean
  data_admissao?: string | null
  data_nascimento?: string | null
  classe?: ClasseProfissional | string | null
  classificacao_concurso?: string | null
  /** CPF do Profissional: OBRIGATÓRIO (11 dígitos), ÚNICO entre os profissionais e validado quanto ao DÍGITO VERIFICADOR (algoritmo oficial) */
  cpf?: string | null
  /** E-mail do Profissional: campo obrigatório; validado no formato e no domínio institucional */
  email_profissional?: string | null
  /** Período de Fixação: OBRIGATÓRIO — Manhã | Tarde | Integral | Noite */
  periodo_fixacao?: string | null
  /** Número de dias afastado sem remuneração: OPCIONAL, número INTEIRO não negativo (nulo = sem valor) */
  dias_afastado_sem_remuneracao?: number | null
  /** Informações Complementares (todos OPCIONAIS): id do catálogo de Gênero (conferido no banco) */
  genero_id?: string | null
  /** Informações Complementares (OPCIONAL): id do catálogo de Etnia */
  etnia_id?: string | null
  /** Informações Complementares (OPCIONAL): id do catálogo de Estado Civil */
  estado_civil_id?: string | null
  /** Informações Complementares (OPCIONAL): texto livre, gravado como digitado ou NULL se vazio */
  fone_residencial?: string | null
  /** Informações Complementares (OPCIONAL): texto livre, gravado como digitado ou NULL se vazio */
  fone_celular?: string | null
  /** Informações Complementares (OPCIONAL): texto livre, gravado como digitado ou NULL se vazio */
  fone_recados?: string | null
  /** Código do Profissional no SAMA: OBRIGATÓRIO e ÚNICO entre os profissionais */
  codigo_sama?: string
  /** Matrícula(s): OBRIGATÓRIO (ao menos uma), múltiplo, sem repetição */
  matriculas?: string[]
  /** Pares Matrícula + Data de Admissão: cada matrícula com a sua própria data (opcional no input; sincronizada com matriculas) */
  matriculas_admissoes?: ProfissionalMatriculaAdmissao[]
  /** Status do Profissional: OBRIGATÓRIO — Fixado | PS | PSS */
  status_profissional?: string
  /** Arquivo(s) Comprobatório(s) de Especialidade(s): metadados dos anexos no Storage */
  arquivos_comprobatorios?: ArquivoComprobatorio[]
  vagas?: VinculoVagaInput[]
  /** Especialidade(s) do Profissional: ids das Especializações (opcional, multi-seleção) */
  especialidades?: string[]
  /** Inscrições no Processo Seletivo por Ano Letivo (opcional, lista repetível; um registro por ano) */
  inscricoes_ano?: InscricaoAnoInput[]
}

export interface InscricaoAnoInput {
  ano_letivo: number
  inscrito: boolean
}

/**
 * Calcula a Classe do Profissional com base no ano da Data de Admissão comparado ao ano vigente:
 * - Ano de admissão < ano vigente => "Antigos na Rede"
 * - Ano de admissão = ano vigente => "Novos na Rede"
 * - Sem data de admissão (legado/fallback) => "Antigos na Rede"
 */
export function calcularClasseProfissional(
  dataAdmissao?: string | null,
  anoVigente: number = new Date().getFullYear(),
): ClasseProfissional {
  if (!dataAdmissao || !dataAdmissao.trim()) {
    return 'Antigos na Rede'
  }

  // dataAdmissao geralmente está no formato YYYY-MM-DD
  const partes = dataAdmissao.trim().split('-')
  const ano = parseInt(partes[0], 10)

  if (isNaN(ano)) {
    return 'Antigos na Rede'
  }

  if (ano < anoVigente) {
    return 'Antigos na Rede'
  }

  return 'Novos na Rede'
}

/**
 * Valida o CPF: obrigatório e com 11 dígitos; bloqueia duplicidade com mensagem
 * amigável antes de atingir o índice UNIQUE do banco (rede de segurança).
 * Em edição, o próprio registro não conflita consigo mesmo.
 */
export type ResultadoValidacaoCpf = {
  erro: string | null
  duplicado: boolean
  /** true quando o problema é o dígito verificador ou sequência inválida de CPF */
  dvInvalido: boolean
}

/**
 * Validação completa do CPF para a TELA: obrigatoriedade + formato + duplicidade
 * (bloqueia antes de atingir o índice UNIQUE do banco). Em edição, o próprio
 * registro não conflita consigo mesmo.
 */
export async function validarCpfCompleto(
  valor?: string | null,
  profissionalIdAtual?: string | null,
): Promise<ResultadoValidacaoCpf> {
  const erro = validarCpf(valor)
  if (erro) {
    const digitos = normalizarCpf(valor)
    const dvInvalido =
      digitos.length === 11 &&
      !/^(\d)\1{10}$/.test(digitos) &&
      !validarDigitosVerificadoresCpf(digitos)
    return { erro, duplicado: false, dvInvalido }
  }

  const existe = await existeCpf(valor || '', profissionalIdAtual)
  return existe
    ? {
        erro: 'CPF já cadastrado: já existe outro profissional com este CPF. Cada CPF só pode pertencer a um profissional.',
        duplicado: true,
        dvInvalido: false,
      }
    : { erro: null, duplicado: false, dvInvalido: false }
}

/**
 * Valida o formato e o domínio do E-mail do Profissional quando informado.
 * Campo obrigatório: precisa ter formato "algo@dominio.tld" E ser institucional
 * (@educa.cambe.pr.gov.br). Profissionais legados com outro domínio podem preservar
 * o valor anterior (validação de preservação feita na tela), mas qualquer alteração
 * exige o domínio institucional.
 * Retorna a mensagem de erro amigável ou null quando válido.
 */
export const DOMINIO_EMAIL_INSTITUCIONAL = '@educa.cambe.pr.gov.br'

export function validarEmailProfissional(email?: string | null): string | null {
  const valor = (email || '').trim()
  if (!valor) return null

  // Regex simples e objetiva: parte local + @ + domínio com pelo menos um ponto
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(valor)) {
    return 'E-mail inválido: informe um endereço no formato nome@dominio (ex.: professor@educa.cambe.pr.gov.br).'
  }

  if (!valor.toLowerCase().endsWith(DOMINIO_EMAIL_INSTITUCIONAL)) {
    return `O e-mail deve ser institucional (${DOMINIO_EMAIL_INSTITUCIONAL}).`
  }

  return null
}

/**
 * Valida o "Período de Fixação": campo OBRIGATÓRIO, uma das opções
 * exatas Manhã | Tarde | Integral | Noite.
 * Retorna a mensagem amigável ou null quando válido.
 */
export function validarPeriodoFixacao(valor?: string | null): string | null {
  const v = (valor || '').trim()
  if (!v) {
    return 'Período de Fixação é obrigatório: selecione entre Manhã, Tarde, Integral ou Noite.'
  }
  if (!PERIODOS_FIXACAO.includes(v as PeriodoFixacao)) {
    return `Período de Fixação inválido: use apenas Manhã, Tarde, Integral ou Noite (recebido "${v}").`
  }
  return null
}

/**
 * Normaliza o "Número de dias afastado sem remuneração": campo OPCIONAL, número
 * INTEIRO não negativo. Vazio/nulo => null (sem valor). Decimais (2.5, "2,5") são
 * REJEITADOS com mensagem amigável.
 * Retorna { valor, erro }.
 */
export function validarDiasAfastadoSemRemuneracao(valor?: string | number | null): {
  valor: number | null
  erro: string | null
} {
  if (valor === null || valor === undefined || (typeof valor === 'string' && !valor.trim())) {
    return { valor: null, erro: null }
  }
  // Bloqueia decimais escritos com ponto ou vírgula (ex.: "2.5", "2,5")
  if (typeof valor === 'string' && /[.,]/.test(valor.trim())) {
    return {
      valor: null,
      erro: 'Número de dias afastado sem remuneração deve ser um número inteiro: não use ponto ou vírgula (ex.: 3, e não 2,5).',
    }
  }
  const num = typeof valor === 'number' ? valor : Number(String(valor).trim())
  if (!Number.isFinite(num)) {
    return {
      valor: null,
      erro: 'Número de dias afastado sem remuneração inválido: informe um número inteiro (ex.: 10).',
    }
  }
  if (!Number.isInteger(num)) {
    return {
      valor: null,
      erro: 'Número de dias afastado sem remuneração deve ser um número inteiro: não use casas decimais (ex.: 3, e não 2,5).',
    }
  }
  if (num < 0) {
    return {
      valor: null,
      erro: 'Número de dias afastado sem remuneração não pode ser negativo.',
    }
  }
  return { valor: num, erro: null }
}

/**
 * Busca listagem completa de profissionais com suas unidades e vagas vinculadas
 */
export async function getProfissionais(): Promise<Profissional[]> {
  // Regra de vínculo usuário–unidade: Operador com vínculos vê apenas os
  // profissionais das suas unidades; admin e operador sem vínculo veem todos.
  const permitidas = await getUnidadesPermitidasUsuarioLogado()
  const unidadesIds = permitidas.unidadesIds

  let query = db.from('profissionais').select(
    `
      *,
      unidade_escolar:unidades_escolares(*),
      vagas_vinculadas:profissional_vagas(
        *,
        cargo:cargos(*),
        vaga:vaga(
          *,
          unidade_escolar:unidades_escolares(*),
          cargo:cargos(*),
          turma:turmas(*),
          configuracao_rh_linha:configuracao_rh_linha(
            *,
            cargos:configuracao_rh_linha_cargo(*, cargo:cargos(*)),
            funcao:funcoes(*),
            cargo:cargos(*)
          )
        )
      ),
      especialidades:profissional_especializacoes(
        *,
        especializacao:especializacoes(*)
      ),
      inscricoes_ano:profissional_ano_inscricoes(*)
    `,
    { count: 'exact' },
  )

  if (unidadesIds) {
    query = query.in('unidade_escolar_id', unidadesIds)
  }

  // Busca completa em blocos de 1000: o PostgREST corta em 1000 linhas por
  // requisição (o banco já passou disso). Loop com .range() até esgotar,
  // contando com count:'exact' na primeira página para saber quando parar.
  const TAM_BLOCO = 1000
  query = query.order('created_at', { ascending: false })

  const todos: Profissional[] = []
  let total = Number.POSITIVE_INFINITY
  for (let from = 0; from < total; from += TAM_BLOCO) {
    const to = from + TAM_BLOCO - 1
    const { data, error, count } = await query.range(from, to)
    if (error) {
      console.error('Erro ao buscar profissionais:', error)
      throw error
    }
    const pagina = (data ?? []) as Profissional[]
    todos.push(...pagina)
    if (count != null) {
      total = count
      if (count === 0) break
    }
    // Página menor que o bloco: esgotou.
    if (pagina.length < TAM_BLOCO) break
  }

  return todos
}

/**
 * Busca um profissional por ID
 */
export async function getProfissionalPorId(id: string): Promise<Profissional | null> {
  // Regra de vínculo usuário–unidade: Operador com vínculos só acessa os
  // profissionais das suas unidades; admin e operador sem vínculo acessam todos.
  const permitidas = await getUnidadesPermitidasUsuarioLogado()
  const unidadesIds = permitidas.unidadesIds

  let query = db
    .from('profissionais')
    .select(
      `
      *,
      unidade_escolar:unidades_escolares(*),
      vagas_vinculadas:profissional_vagas(
        *,
        cargo:cargos(*),
        vaga:vaga(
          *,
          unidade_escolar:unidades_escolares(*),
          cargo:cargos(*),
          turma:turmas(*),
          configuracao_rh_linha:configuracao_rh_linha(
            *,
            cargos:configuracao_rh_linha_cargo(*, cargo:cargos(*)),
            funcao:funcoes(*),
            cargo:cargos(*)
          )
        )
      ),
      especialidades:profissional_especializacoes(
        *,
        especializacao:especializacoes(*)
      ),
      inscricoes_ano:profissional_ano_inscricoes(*)
    `,
    )
    .eq('id', id)

  if (unidadesIds) {
    query = query.in('unidade_escolar_id', unidadesIds)
  }

  const { data, error } = await query.maybeSingle()

  if (error) {
    console.error(`Erro ao buscar profissional ${id}:`, error)
    throw error
  }

  return (data as Profissional) || null
}

/**
 * Salva (cria ou atualiza) um profissional e seus vínculos com vagas.
 * Atualiza de forma consistente as vagas correspondentes:
 * - Vagas atribuídas com ocupante -> status OCUPADA, servidor_id, nome_ocupante, cargo_id
 * - Vagas removidas/desvinculadas deste profissional -> status ABERTA, limpando ocupante e cargo
 */
/** Telefone opcional: texto gravado como digitado; vazio vira NULL. */
export function normalizarTelefone(valor?: string | null): string | null {
  const v = (valor || '').trim()
  return v ? v : null
}

/**
 * Confere se o id existe no catálogo (Gênero, Etnia, Estado Civil) e devolve o nome.
 * Id vazio = campo opcional (devolve null). Id que não existe = recusa.
 */
async function resolverNomeCatalogo(
  tabela: 'generos' | 'etnias' | 'estados_civis',
  id: string | null,
  rotulo: string,
): Promise<string | null> {
  if (!id) return null
  const { data, error } = await (db as any).from(tabela).select('nome').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) {
    throw new Error(`${rotulo} informado não existe no cadastro. Selecione uma opção válida.`)
  }
  return (data as { nome: string }).nome
}

export async function salvarProfissional(input: SalvarProfissionalInput): Promise<Profissional> {
  const isEdicao = Boolean(input.id)

  let profissionalAnterior: Profissional | null = null
  if (isEdicao && input.id) {
    profissionalAnterior = await getProfissionalPorId(input.id)
  }

  const dataNascimentoNormalizada = input.data_nascimento ? input.data_nascimento.trim() : null
  // Regra automática de classificação da rede e data de admissão efetiva são derivadas
  // dos pares Matrícula + Data de Admissão (declarados mais abaixo, após a validação)
  let classeCalculada: ClasseProfissional = 'Antigos na Rede'
  let dataAdmissaoNormalizada: string | null = null

  // Validação de negócio: Classificação no Concurso é obrigatória quando a classe for "Novos na Rede"
  // e opcional quando for "Antigos na Rede".
  const classificacaoConcursoNormalizada = input.classificacao_concurso
    ? input.classificacao_concurso.trim()
    : null
  const classeEfetiva = (input.classe || classeCalculada) as ClasseProfissional | string
  if (classeEfetiva === 'Novos na Rede' && !classificacaoConcursoNormalizada) {
    throw new Error(
      'Classificação no Concurso obrigatória: profissionais classificados como "Novos na Rede" devem ter a Classificação no Concurso informada.',
    )
  }

  // CPF do Profissional: OBRIGATÓRIO (11 dígitos) e ÚNICO entre os profissionais
  const erroCpf = validarCpf(input.cpf)
  if (erroCpf) throw new Error(erroCpf)
  const cpfNormalizado = normalizarCpf(input.cpf)
  const conflitoCpf = await existeCpf(cpfNormalizado, input.id || null)
  if (conflitoCpf) {
    throw new Error(
      'CPF já cadastrado: já existe outro profissional com este CPF. Cada CPF só pode pertencer a um profissional.',
    )
  }

  // E-mail do Profissional: campo OPCIONAL. Quando preenchido, valida o formato.
  const erroEmail = validarEmailProfissional(input.email_profissional)
  if (erroEmail) {
    throw new Error(erroEmail)
  }
  const emailProfissionalNormalizado = input.email_profissional
    ? input.email_profissional.trim()
    : null

  // Período de Fixação: OBRIGATÓRIO (Manhã | Tarde | Integral | Noite)
  const erroPeriodoFixacao = validarPeriodoFixacao(input.periodo_fixacao)
  if (erroPeriodoFixacao) throw new Error(erroPeriodoFixacao)
  const periodoFixacaoNormalizado = (input.periodo_fixacao || '').trim()

  // Número de dias afastado sem remuneração: OPCIONAL, número INTEIRO não negativo
  const resultadoDiasAfastado = validarDiasAfastadoSemRemuneracao(
    input.dias_afastado_sem_remuneracao,
  )
  if (resultadoDiasAfastado.erro) throw new Error(resultadoDiasAfastado.erro)

  // ===== NOVOS ATRIBUTOS =====

  // Código do Profissional no SAMA: OBRIGATÓRIO e ÚNICO
  const erroSama = validarCodigoSama(input.codigo_sama)
  if (erroSama) throw new Error(erroSama)
  const codigoSamaNormalizado = normalizarCodigoSama(input.codigo_sama)
  const conflitoSama = await existeCodigoSama(codigoSamaNormalizado, input.id || null)
  if (conflitoSama) {
    throw new Error(
      `Código do Profissional no SAMA já cadastrado: o código "${codigoSamaNormalizado}" pertence a outro profissional. Informe um código diferente.`,
    )
  }

  // Pares Matrícula + Data de Admissão: ao menos uma matrícula, sem repetição e
  // toda matrícula informada precisa da sua Data de Admissão
  const erroMatriculasAdmissoes = validarMatriculasAdmissoes(input.matriculas_admissoes)
  if (erroMatriculasAdmissoes) throw new Error(erroMatriculasAdmissoes)
  const matriculasAdmissoesNormalizadas = normalizarMatriculasAdmissoes(input.matriculas_admissoes)
  const matriculasNormalizadas = matriculasAdmissoesNormalizadas.map((p) => p.matricula)
  const conflitoMatricula = await existeMatriculaProfissional(
    matriculasNormalizadas,
    input.id || null,
  )
  if (conflitoMatricula) {
    throw new Error(
      `Matrícula já vinculada: a matrícula "${conflitoMatricula}" pertence a outro profissional. Cada matrícula só pode ser usada por um profissional.`,
    )
  }
  // Regra automática de classificação da rede pela data de admissão da PRIMEIRA matrícula
  const dataAdmissaoPrincipal = matriculasAdmissoesNormalizadas[0]?.data_admissao || null
  classeCalculada = calcularClasseProfissional(dataAdmissaoPrincipal)
  dataAdmissaoNormalizada = dataAdmissaoPrincipal

  // Status do Profissional: OBRIGATÓRIO (Fixado | PS | PSS)
  const erroStatus = validarStatusProfissional(input.status_profissional)
  if (erroStatus) throw new Error(erroStatus)

  // Validação: não pode haver dois registros para o mesmo Ano Letivo no mesmo profissional
  const anosInscricaoInformados = (input.inscricoes_ano || []).map((i) => i.ano_letivo)
  if (new Set(anosInscricaoInformados).size !== anosInscricaoInformados.length) {
    throw new Error(
      'Ano Letivo duplicado: cada profissional pode ter apenas uma inscrição por ano letivo.',
    )
  }

  // Informações Complementares: todos OPCIONAIS; ids de catálogo conferidos antes de gravar
  const generoId = input.genero_id || null
  const etniaId = input.etnia_id || null
  const estadoCivilId = input.estado_civil_id || null
  const nomeGenero = await resolverNomeCatalogo('generos', generoId, 'Gênero')
  const nomeEtnia = await resolverNomeCatalogo('etnias', etniaId, 'Etnia')
  const nomeEstadoCivil = await resolverNomeCatalogo('estados_civis', estadoCivilId, 'Estado civil')
  const foneResidencial = normalizarTelefone(input.fone_residencial)
  const foneCelular = normalizarTelefone(input.fone_celular)
  const foneRecados = normalizarTelefone(input.fone_recados)

  // 1. Inserir ou atualizar na tabela 'profissionais'
  let profissionalSalvo: Profissional

  if (isEdicao && input.id) {
    const { data, error } = await db
      .from('profissionais')
      .update({
        nome: input.nome.trim(),
        unidade_escolar_id: input.unidade_escolar_id,
        cpf: cpfNormalizado,
        ativo: input.ativo !== undefined ? input.ativo : true,
        data_admissao: dataAdmissaoNormalizada,
        data_nascimento: dataNascimentoNormalizada,
        classe: classeCalculada,
        classificacao_concurso: classificacaoConcursoNormalizada,
        email_profissional: emailProfissionalNormalizado,
        periodo_fixacao: periodoFixacaoNormalizado,
        dias_afastado_sem_remuneracao: resultadoDiasAfastado.valor,
        codigo_sama: codigoSamaNormalizado,
        matriculas: matriculasNormalizadas,
        matriculas_admissoes: matriculasAdmissoesNormalizadas,
        status_profissional: input.status_profissional,
        genero_id: generoId,
        etnia_id: etniaId,
        estado_civil_id: estadoCivilId,
        fone_residencial: foneResidencial,
        fone_celular: foneCelular,
        fone_recados: foneRecados,
        arquivos_comprobatorios: input.arquivos_comprobatorios || [],
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*, unidade_escolar:unidades_escolares(*)')
      .single()

    if (error) {
      console.error('Erro ao atualizar profissional:', error)
      throw error
    }
    profissionalSalvo = data as Profissional
  } else {
    const { data, error } = await db
      .from('profissionais')
      .insert({
        nome: input.nome.trim(),
        unidade_escolar_id: input.unidade_escolar_id,
        cpf: cpfNormalizado,
        ativo: input.ativo !== undefined ? input.ativo : true,
        data_admissao: dataAdmissaoNormalizada,
        data_nascimento: dataNascimentoNormalizada,
        classe: classeCalculada,
        classificacao_concurso: classificacaoConcursoNormalizada,
        email_profissional: emailProfissionalNormalizado,
        periodo_fixacao: periodoFixacaoNormalizado,
        dias_afastado_sem_remuneracao: resultadoDiasAfastado.valor,
        codigo_sama: codigoSamaNormalizado,
        matriculas: matriculasNormalizadas,
        matriculas_admissoes: matriculasAdmissoesNormalizadas,
        status_profissional: input.status_profissional,
        genero_id: generoId,
        etnia_id: etniaId,
        estado_civil_id: estadoCivilId,
        fone_residencial: foneResidencial,
        fone_celular: foneCelular,
        fone_recados: foneRecados,
        arquivos_comprobatorios: input.arquivos_comprobatorios || [],
      })
      .select('*, unidade_escolar:unidades_escolares(*)')
      .single()

    if (error) {
      console.error('Erro ao criar profissional:', error)
      throw error
    }
    profissionalSalvo = data as Profissional
  }

  const profissionalId = profissionalSalvo.id
  const nomeProfissional = nomeProfissionalLabel(profissionalSalvo)

  // 2. Especialidade(s) do Profissional (opcional, N:N com especializacoes)
  //    Substituição completa: limpa os vínculos anteriores e grava a seleção atual.
  const idsEspecialidadesNormalizados = Array.from(
    new Set((input.especialidades || []).map((eId) => (eId || '').trim()).filter(Boolean)),
  )

  if (isEdicao) {
    const { error: errDelEsp } = await db
      .from('profissional_especializacoes')
      .delete()
      .eq('profissional_id', profissionalId)

    if (errDelEsp) {
      console.error('Erro ao limpar vínculos antigos de especialidades:', errDelEsp)
      throw errDelEsp
    }
  }

  let nomesEspecialidadesSalvas: string[] = []
  if (idsEspecialidadesNormalizados.length > 0) {
    const { error: errInsEsp } = await db.from('profissional_especializacoes').insert(
      idsEspecialidadesNormalizados.map((espId) => ({
        profissional_id: profissionalId,
        especializacao_id: espId,
      })),
    )

    if (errInsEsp) {
      console.error('Erro ao inserir especialidades do profissional:', errInsEsp)
      throw errInsEsp
    }

    // Resolver os nomes das especialidades escolhidas para a auditoria
    const { data: espRows, error: errEsp } = await db
      .from('especializacoes')
      .select('id, nome')
      .in('id', idsEspecialidadesNormalizados)

    if (errEsp) {
      console.error('Erro ao buscar nomes das especialidades:', errEsp)
    }
    nomesEspecialidadesSalvas = ((espRows || []) as Pick<Especializacao, 'id' | 'nome'>[])
      .filter((e) => idsEspecialidadesNormalizados.includes(e.id))
      .map((e) => e.nome)
  }

  // 2.0 Inscrições no Processo Seletivo por Ano Letivo (opcional): substituição completa
  const inscricoesNormalizadas: InscricaoAnoInput[] = (input.inscricoes_ano || [])
    .filter((i) => Number.isInteger(i.ano_letivo))
    .map((i) => ({ ano_letivo: i.ano_letivo, inscrito: Boolean(i.inscrito) }))

  if (isEdicao) {
    const { error: errDelIns } = await db
      .from('profissional_ano_inscricoes')
      .delete()
      .eq('profissional_id', profissionalId)

    if (errDelIns) {
      console.error('Erro ao limpar inscrições por ano letivo anteriores:', errDelIns)
      throw errDelIns
    }
  }

  if (inscricoesNormalizadas.length > 0) {
    const { error: errInsIns } = await db.from('profissional_ano_inscricoes').insert(
      inscricoesNormalizadas.map((i) => ({
        profissional_id: profissionalId,
        ano_letivo: i.ano_letivo,
        inscrito: i.inscrito,
      })),
    )

    if (errInsIns) {
      console.error('Erro ao inserir inscrições por ano letivo:', errInsIns)
      throw errInsIns
    }
  }

  // 2.1 Tratar vínculos de vagas
  // IDs de vagas anteriormente vinculadas
  const vagasAnterioresIds = new Set(
    (profissionalAnterior?.vagas_vinculadas || []).map((v) => v.vaga_id),
  )

  const novosVinculos = input.vagas || []
  const novasVagasIds = new Set(novosVinculos.map((v) => v.vaga_id))

  // Vagas que deixaram de ser vinculadas ao profissional -> devem ser liberadas
  const vagasParaLiberar: string[] = []
  for (const vId of vagasAnterioresIds) {
    if (!novasVagasIds.has(vId)) {
      vagasParaLiberar.push(vId)
    }
  }

  // Limpar vínculos antigos da tabela profissional_vagas para esse profissional
  if (isEdicao) {
    const { error: errDel } = await db
      .from('profissional_vagas')
      .delete()
      .eq('profissional_id', profissionalId)

    if (errDel) {
      console.error('Erro ao limpar vínculos antigos de vagas:', errDel)
      throw errDel
    }
  }

  // Inserir os novos vínculos em profissional_vagas
  if (novosVinculos.length > 0) {
    const rows = novosVinculos.map((nv) => ({
      profissional_id: profissionalId,
      vaga_id: nv.vaga_id,
      // Regra de negócio: vínculo de FUNÇÃO nunca é titular (função só tem ocupante, sem titular)
      titular: nv.tipo_vinculo === 'FUNCAO' ? false : Boolean(nv.titular),
      cargo_id: nv.cargo_id || null,
      updated_at: new Date().toISOString(),
    }))

    const { error: errIns } = await db.from('profissional_vagas').insert(rows)

    if (errIns) {
      console.error('Erro ao inserir vínculos de vagas do profissional:', errIns)
      throw errIns
    }
  }

  // Detectar se alguma das novas vagas estava ocupada por outro profissional e limpar vínculos anteriores
  const substituicoesOcupantes: Array<{
    vaga_id: string
    vaga_codigo?: string | null
    vaga_funcao?: string | null
    ocupante_anterior_id: string
    ocupante_anterior_nome: string
  }> = []

  for (const nv of novosVinculos) {
    // Buscar dados atuais da vaga
    const { data: vagaAtual } = await db
      .from('vaga')
      .select(
        'id, codigo, funcao, status, servidor_id, nome_ocupante, configuracao_rh_linha(tipo_linha)',
      )
      .eq('id', nv.vaga_id)
      .maybeSingle()

    if (vagaAtual && vagaAtual.servidor_id && vagaAtual.servidor_id !== profissionalId) {
      const ocupanteAnteriorId = vagaAtual.servidor_id
      const ocupanteAnteriorNome = vagaAtual.nome_ocupante || 'Ocupante anterior'

      substituicoesOcupantes.push({
        vaga_id: nv.vaga_id,
        vaga_codigo: vagaAtual.codigo,
        vaga_funcao: vagaAtual.funcao,
        ocupante_anterior_id: ocupanteAnteriorId,
        ocupante_anterior_nome: ocupanteAnteriorNome,
      })

      // Remover o vínculo do profissional anterior com esta vaga na tabela profissional_vagas
      // para não deixar vínculo órfão
      const { error: errDelAnterior } = await db
        .from('profissional_vagas')
        .delete()
        .eq('profissional_id', ocupanteAnteriorId)
        .eq('vaga_id', nv.vaga_id)

      if (errDelAnterior) {
        console.error(
          `Erro ao remover vínculo da vaga ${nv.vaga_id} do profissional anterior ${ocupanteAnteriorId}:`,
          errDelAnterior,
        )
      }

      // Buscar dados do profissional anterior para auditoria
      const { data: profAnteriorData } = await db
        .from('profissionais')
        .select('codigo, nome')
        .eq('id', ocupanteAnteriorId)
        .maybeSingle()

      // Registrar auditoria específica da remoção do vínculo do profissional anterior
      await registrarAuditoria({
        entidade: 'Profissionais',
        acao: 'Substituição de Vínculo',
        registro_codigo: profAnteriorData?.codigo || null,
        descricao: `Vínculo com a vaga "${vagaAtual.codigo || vagaAtual.funcao || nv.vaga_id}" removido do profissional "${profAnteriorData?.nome || ocupanteAnteriorNome}". A vaga foi transferida para "${nomeProfissional}" (${profissionalSalvo.codigo || 'sem código'}).`,
        detalhes: {
          tipo_evento: 'substituicao_ocupante_vaga',
          vaga_id: nv.vaga_id,
          vaga_codigo: vagaAtual.codigo,
          vaga_funcao: vagaAtual.funcao,
          vaga_tipo:
            (vagaAtual as any).configuracao_rh_linha?.tipo_linha === 'CARGO' ? 'Cargo' : 'Função',
          tipo_vinculo: nv.tipo_vinculo || null,
          profissional_anterior_id: ocupanteAnteriorId,
          profissional_anterior_nome: profAnteriorData?.nome || ocupanteAnteriorNome,
          profissional_anterior_codigo: profAnteriorData?.codigo || null,
          novo_profissional_id: profissionalId,
          novo_profissional_nome: nomeProfissional,
          novo_profissional_codigo: profissionalSalvo.codigo || null,
        },
      })
    }

    // Atualizar a vaga para o novo profissional -> status OCUPADA
    const { error: errVaga } = await db
      .from('vaga')
      .update({
        servidor_id: profissionalId,
        profissional_ocupante_id: profissionalId,
        nome_ocupante: nomeProfissional,
        cargo_id: nv.cargo_id || null,
        status: 'OCUPADA',
        updated_at: new Date().toISOString(),
      })
      .eq('id', nv.vaga_id)

    if (errVaga) {
      console.error(`Erro ao atualizar status da vaga ${nv.vaga_id} para OCUPADA:`, errVaga)
    }
  }

  // Liberar vagas que foram desvinculadas -> status ABERTA
  for (const vId of vagasParaLiberar) {
    const { error: errLib } = await db
      .from('vaga')
      .update({
        servidor_id: null,
        profissional_ocupante_id: null,
        nome_ocupante: null,
        cargo_id: null,
        status: 'ABERTA',
        updated_at: new Date().toISOString(),
      })
      .eq('id', vId)

    if (errLib) {
      console.error(`Erro ao liberar vaga ${vId} desvinculada:`, errLib)
    }
  }

  // 3. Registrar auditoria com rastreabilidade completa de valores antigos e novos
  const formatarParMatriculaData = (p: ProfissionalMatriculaAdmissao) =>
    `${p.matricula} (admissão: ${p.data_admissao ? p.data_admissao.split('-').reverse().join('/') : 'sem data'})`

  const matriculasAdmissoesAnteriores = normalizarMatriculasAdmissoes(
    profissionalAnterior?.matriculas_admissoes ||
      (profissionalAnterior?.matriculas || []).map((m) => ({ matricula: m })),
  )
  const matriculasAdmissoesNovas = matriculasAdmissoesNormalizadas
  const paresAntigosTexto = matriculasAdmissoesAnteriores.map(formatarParMatriculaData).join('; ')
  const paresNovosTexto = matriculasAdmissoesNovas.map(formatarParMatriculaData).join('; ')

  const valoresAntigos = profissionalAnterior
    ? {
        id: profissionalAnterior.id,
        codigo: profissionalAnterior.codigo,
        nome: profissionalAnterior.nome,
        unidade_escolar_id: profissionalAnterior.unidade_escolar_id,
        cpf: profissionalAnterior.cpf || null,
        ativo: profissionalAnterior.ativo,
        data_admissao: profissionalAnterior.data_admissao || null,
        data_nascimento: profissionalAnterior.data_nascimento || null,
        classe: profissionalAnterior.classe || null,
        classificacao_concurso: profissionalAnterior.classificacao_concurso || null,
        email_profissional: profissionalAnterior.email_profissional || null,
        periodo_fixacao: profissionalAnterior.periodo_fixacao || null,
        dias_afastado_sem_remuneracao: profissionalAnterior.dias_afastado_sem_remuneracao ?? null,
        codigo_sama: profissionalAnterior.codigo_sama || null,
        matriculas: profissionalAnterior.matriculas || [],
        matriculas_admissoes: matriculasAdmissoesAnteriores,
        status_profissional: profissionalAnterior.status_profissional || null,
        genero_id: profissionalAnterior.genero_id || null,
        etnia_id: profissionalAnterior.etnia_id || null,
        estado_civil_id: profissionalAnterior.estado_civil_id || null,
        fone_residencial: profissionalAnterior.fone_residencial || null,
        fone_celular: profissionalAnterior.fone_celular || null,
        fone_recados: profissionalAnterior.fone_recados || null,
        arquivos_comprobatorios: profissionalAnterior.arquivos_comprobatorios || [],
        vagas_vinculadas: (profissionalAnterior.vagas_vinculadas || []).map((v) => ({
          vaga_id: v.vaga_id,
          titular: v.titular,
          cargo_id: v.cargo_id,
          // Tipo da vaga (Cargo/Função) para rastreabilidade completa na auditoria
          tipo_vinculo:
            (v as any).vaga?.configuracao_rh_linha?.tipo_linha ||
            (v as any).vaga?.tipo_vinculo ||
            null,
        })),
        especialidades: (profissionalAnterior.especialidades || []).map(
          (e) => e.especializacao?.nome || e.especializacao_id,
        ),
        inscricoes_ano: resumoInscricoes(profissionalAnterior),
      }
    : null

  const valoresNovos = {
    id: profissionalSalvo.id,
    codigo: profissionalSalvo.codigo,
    nome: profissionalSalvo.nome,
    unidade_escolar_id: profissionalSalvo.unidade_escolar_id,
    cpf: profissionalSalvo.cpf || null,
    ativo: profissionalSalvo.ativo,
    data_admissao: profissionalSalvo.data_admissao || null,
    data_nascimento: profissionalSalvo.data_nascimento || null,
    classe: profissionalSalvo.classe || null,
    classificacao_concurso: profissionalSalvo.classificacao_concurso || null,
    email_profissional: profissionalSalvo.email_profissional || null,
    periodo_fixacao: profissionalSalvo.periodo_fixacao || null,
    dias_afastado_sem_remuneracao: profissionalSalvo.dias_afastado_sem_remuneracao ?? null,
    codigo_sama: profissionalSalvo.codigo_sama || null,
    matriculas: profissionalSalvo.matriculas || [],
    matriculas_admissoes: matriculasAdmissoesNovas,
    status_profissional: profissionalSalvo.status_profissional || null,
    genero_id: profissionalSalvo.genero_id || null,
    etnia_id: profissionalSalvo.etnia_id || null,
    estado_civil_id: profissionalSalvo.estado_civil_id || null,
    fone_residencial: profissionalSalvo.fone_residencial || null,
    fone_celular: profissionalSalvo.fone_celular || null,
    fone_recados: profissionalSalvo.fone_recados || null,
    arquivos_comprobatorios: profissionalSalvo.arquivos_comprobatorios || [],
    vagas_vinculadas: novosVinculos,
    especialidades: nomesEspecialidadesSalvas,
    inscricoes_ano: inscricoesNormalizadas,
  }

  const resumoComplementares = `Informações Complementares: Gênero: "${nomeGenero || '-'}". Etnia: "${nomeEtnia || '-'}". Estado Civil: "${nomeEstadoCivil || '-'}". Fone Residencial: "${foneResidencial || '-'}". Fone Celular: "${foneCelular || '-'}". Fone de Recados: "${foneRecados || '-'}".`

  await registrarAuditoria({
    entidade: 'Profissionais',
    acao: isEdicao ? 'Edição' : 'Criação',
    registro_codigo: profissionalSalvo.codigo || null,
    descricao: isEdicao
      ? `Profissional "${profissionalSalvo.nome}" (${profissionalSalvo.codigo}) atualizado. CPF: "${formatarCpf(profissionalSalvo.cpf)}". Classe: "${profissionalSalvo.classe}". Classificação no Concurso: "${profissionalSalvo.classificacao_concurso || '-'}". E-mail: "${profissionalSalvo.email_profissional || '-'}". Período de Fixação: "${profissionalSalvo.periodo_fixacao || '-'}". Dias afastado sem remuneração: ${profissionalSalvo.dias_afastado_sem_remuneracao ?? 'sem valor'}. Código SAMA: "${profissionalSalvo.codigo_sama || '-'}". Matrícula(s) e Data(s) de Admissão: ${paresNovosTexto || 'nenhuma'}. Status: "${profissionalSalvo.status_profissional || '-'}". Arquivos comprobatórios: ${profissionalSalvo.arquivos_comprobatorios?.length || 0}. Vagas vinculadas: ${novosVinculos.length}. Especialidades: ${nomesEspecialidadesSalvas.length > 0 ? nomesEspecialidadesSalvas.join(', ') : 'nenhuma'}. ${resumoComplementares}${isEdicao && paresAntigosTexto !== paresNovosTexto ? ` Pares anteriores: ${paresAntigosTexto || 'nenhuma'}.` : ''}`
      : `Profissional "${profissionalSalvo.nome}" (${profissionalSalvo.codigo}) cadastrado com sucesso. CPF: "${formatarCpf(profissionalSalvo.cpf)}". Classe: "${profissionalSalvo.classe}". Classificação no Concurso: "${profissionalSalvo.classificacao_concurso || '-'}". E-mail: "${profissionalSalvo.email_profissional || '-'}". Período de Fixação: "${profissionalSalvo.periodo_fixacao || '-'}". Dias afastado sem remuneração: ${profissionalSalvo.dias_afastado_sem_remuneracao ?? 'sem valor'}. Código SAMA: "${profissionalSalvo.codigo_sama || '-'}". Matrícula(s) e Data(s) de Admissão: ${paresNovosTexto || 'nenhuma'}. Status: "${profissionalSalvo.status_profissional || '-'}". Arquivos comprobatórios: ${profissionalSalvo.arquivos_comprobatorios?.length || 0}. Vagas vinculadas: ${novosVinculos.length}. Especialidades: ${nomesEspecialidadesSalvas.length > 0 ? nomesEspecialidadesSalvas.join(', ') : 'nenhuma'}. ${resumoComplementares}`,
    detalhes: {
      profissional_id: profissionalId,
      nome: profissionalSalvo.nome,
      codigo: profissionalSalvo.codigo,
      unidade_escolar_id: profissionalSalvo.unidade_escolar_id,
      data_admissao: profissionalSalvo.data_admissao,
      data_nascimento: profissionalSalvo.data_nascimento,
      classe: profissionalSalvo.classe,
      classificacao_concurso: profissionalSalvo.classificacao_concurso,
      cpf: profissionalSalvo.cpf || null,
      email_profissional: profissionalSalvo.email_profissional || null,
      periodo_fixacao: profissionalSalvo.periodo_fixacao || null,
      dias_afastado_sem_remuneracao: profissionalSalvo.dias_afastado_sem_remuneracao ?? null,
      codigo_sama: profissionalSalvo.codigo_sama || null,
      matriculas: profissionalSalvo.matriculas || [],
      matriculas_admissoes: matriculasAdmissoesNovas,
      matriculas_admissoes_anteriores: matriculasAdmissoesAnteriores,
      status_profissional: profissionalSalvo.status_profissional || null,
      arquivos_comprobatorios: profissionalSalvo.arquivos_comprobatorios || [],
      valores_antigos: valoresAntigos,
      valores_novos: valoresNovos,
      especialidades: nomesEspecialidadesSalvas,
      inscricoes_ano_anteriores: resumoInscricoes(profissionalAnterior),
      inscricoes_ano_novas: inscricoesNormalizadas,
      especialidades_anteriores: (profissionalAnterior?.especialidades || []).map(
        (e) => e.especializacao?.nome || e.especializacao_id,
      ),
      vagas_vinculadas: novosVinculos,
      vagas_liberadas: vagasParaLiberar,
      substituicoes_ocupantes: substituicoesOcupantes,
    },
  })

  // Remover arquivos comprobatórios que foram descartados na edição (best-effort)
  for (const antigo of profissionalAnterior?.arquivos_comprobatorios || []) {
    if (
      antigo?.caminho &&
      !(profissionalSalvo.arquivos_comprobatorios || []).some((a) => a.caminho === antigo.caminho)
    ) {
      await removerArquivoComprobatorio(antigo.caminho, {
        profissionalNome: profissionalSalvo.nome,
        profissionalCodigo: profissionalSalvo.codigo,
        motivo: 'substituído',
      })
    }
  }

  // Retornar profissional completo atualizado
  const completo = await getProfissionalPorId(profissionalId)
  return completo || profissionalSalvo
}

export interface VinculoVagaProfissional {
  vaga_id: string
  vaga_codigo: string | null
  vaga_funcao: string | null
  papel: 'TITULAR' | 'OCUPANTE' | 'TITULAR_E_OCUPANTE'
  status_anterior: string | null
  nome_ocupante_anterior: string | null
}

/**
 * Detecta, ANTES da exclusão, em quais vagas o profissional é titular e/ou ocupante
 * (colunas profissional_titular_id / profissional_ocupante_id da tabela vaga).
 */
export async function detectarVinculosVagaProfissional(
  id: string,
): Promise<VinculoVagaProfissional[]> {
  const { data, error } = await db
    .from('vaga')
    .select('id, codigo, funcao, status, nome_ocupante')
    .or(`profissional_titular_id.eq.${id},profissional_ocupante_id.eq.${id}`)

  if (error) {
    console.error('Erro ao detectar vínculos do profissional com vagas:', error)
    throw error
  }

  const { data: titularRows, error: errTit } = await db
    .from('vaga')
    .select('id')
    .eq('profissional_titular_id', id)

  const idsSomenteTitular = new Set(((titularRows || []) as { id: string }[]).map((r) => r.id))

  return (
    (data || []) as {
      id: string
      codigo: string | null
      funcao: string | null
      status: string | null
      nome_ocupante: string | null
    }[]
  ).map((v) => {
    const ehTitular = idsSomenteTitular.has(v.id)
    // Em `data` (OR), cada linha tem pelo menos um dos papéis; diferenciamos titular de ocupante
    // consultando qual coluna casou: titular exclusivo => TITULAR; caso contrário, ocupante.
    const ehOcupante = !ehTitular || Boolean(v.nome_ocupante)
    const papel: VinculoVagaProfissional['papel'] = ehTitular
      ? ehOcupante
        ? 'TITULAR_E_OCUPANTE'
        : 'TITULAR'
      : 'OCUPANTE'
    return {
      vaga_id: v.id,
      vaga_codigo: v.codigo,
      vaga_funcao: v.funcao,
      papel,
      status_anterior: v.status,
      nome_ocupante_anterior: v.nome_ocupante,
    }
  })
}

/**
 * Libera os vínculos do profissional nas vagas detectadas:
 * - zera profissional_titular_id e/ou profissional_ocupante_id (e servidor_id, espelho legado)
 * - limpa nome_ocupante quando o papel liberado for o de ocupante
 * - recalcula o status pela regra de consistência ocupante/status (vaga sem ocupante => ABERTA)
 * Registra na Auditoria a liberação de cada vínculo (vaga, papel, valores antigos → novos).
 */
async function liberarVinculosVaga(
  profissional: Profissional,
  vinculos: VinculoVagaProfissional[],
): Promise<void> {
  for (const v of vinculos) {
    // Estado atual da vaga (pode ter mudado desde a detecção)
    const { data: vagaAtual } = await db
      .from('vaga')
      .select(
        'id, codigo, funcao, status, servidor_id, nome_ocupante, profissional_titular_id, profissional_ocupante_id',
      )
      .eq('id', v.vaga_id)
      .maybeSingle()

    if (!vagaAtual) continue

    const aindaTitular = vagaAtual.profissional_titular_id === profissional.id
    const aindaOcupante =
      vagaAtual.profissional_ocupante_id === profissional.id ||
      vagaAtual.servidor_id === profissional.id

    if (!aindaTitular && !aindaOcupante) continue

    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (aindaTitular) {
      payload.profissional_titular_id = null
    }
    if (aindaOcupante) {
      payload.profissional_ocupante_id = null
      payload.servidor_id = null
      payload.nome_ocupante = null
      payload.cargo_id = null
    }
    // Regra de consistência: vaga sem ocupante volta a ABERTA
    payload.status = 'ABERTA'

    const { error: errLib } = await db
      .from('vaga')
      .update(payload as any)
      .eq('id', v.vaga_id)

    if (errLib) {
      console.error(`Erro ao liberar vínculos da vaga ${v.vaga_id}:`, errLib)
      throw new Error(
        `Falha ao liberar a vaga "${vagaAtual.codigo || vagaAtual.funcao || v.vaga_id}" antes de excluir o profissional.`,
      )
    }

    await registrarAuditoria({
      entidade: 'Vaga',
      acao: 'Liberação de Vínculo (Exclusão de Profissional)',
      registro_codigo: vagaAtual.codigo || null,
      descricao: `Vínculo liberado por exclusão do profissional "${profissional.nome}" (${profissional.codigo}). Vaga "${vagaAtual.codigo || vagaAtual.funcao || v.vaga_id}" — papel: ${aindaTitular && aindaOcupante ? 'Titular e Ocupante' : aindaTitular ? 'Titular' : 'Ocupante'}. Status: ${vagaAtual.status || '—'} → ABERTA. Titular: ${vagaAtual.profissional_titular_id || '—'} → (vazio). Ocupante: ${vagaAtual.profissional_ocupante_id || '—'} → (vazio). Nome do Ocupante: "${vagaAtual.nome_ocupante || '—'}" → (vazio).`,
      detalhes: {
        tipo_evento: 'liberacao_vinculo_exclusao_profissional',
        profissional_id: profissional.id,
        profissional_nome: profissional.nome,
        profissional_codigo: profissional.codigo || null,
        vaga_id: v.vaga_id,
        vaga_codigo: vagaAtual.codigo || null,
        vaga_funcao: vagaAtual.funcao || null,
        papeis_liberados: {
          titular: aindaTitular,
          ocupante: aindaOcupante,
        },
        valores_antigos: {
          status: vagaAtual.status || null,
          profissional_titular_id: vagaAtual.profissional_titular_id || null,
          profissional_ocupante_id: vagaAtual.profissional_ocupante_id || null,
          servidor_id: vagaAtual.servidor_id || null,
          nome_ocupante: vagaAtual.nome_ocupante || null,
        },
        valores_novos: {
          status: 'ABERTA',
          profissional_titular_id: null,
          profissional_ocupante_id: null,
          servidor_id: null,
          nome_ocupante: null,
        },
      },
    })
  }
}

/**
 * Exclui um profissional.
 * Antes de excluir, libera os vínculos detectados nas vagas (titular/ocupante),
 * recalculando o status pela regra de consistência e registrando tudo na Auditoria.
 */
export async function deleteProfissional(id: string): Promise<void> {
  const prof = await getProfissionalPorId(id)
  if (!prof) {
    throw new Error('Profissional não encontrado.')
  }

  // 1. Detectar vínculos diretos na tabela vaga (titular e/ou ocupante) e liberá-los
  const vinculosVaga = await detectarVinculosVagaProfissional(id)
  await liberarVinculosVaga(prof, vinculosVaga)

  // 1.1 Remover os Arquivos Comprobatórios de Especialidade(s) do Storage (best-effort),
  // desindexando o conteúdo com auditoria contextualizada ao profissional
  await excluirArquivosDoProfissional(prof.arquivos_comprobatorios, {
    profissionalNome: prof.nome,
    profissionalCodigo: prof.codigo,
  })

  // 2. Excluir o registro do profissional (profissional_vagas é deletada por CASCADE)
  const { error } = await db.from('profissionais').delete().eq('id', id)

  if (error) {
    console.error('Erro ao excluir profissional:', error)
    throw error
  }

  // 3. Registrar auditoria
  await registrarAuditoria({
    entidade: 'Profissionais',
    acao: 'Exclusão',
    registro_codigo: prof.codigo || null,
    descricao: `Profissional "${prof.nome}" (${prof.codigo}) excluído do sistema. CPF: "${formatarCpf(prof.cpf)}". ${vinculosVaga.length} vaga(s) tiveram vínculos liberados (titular/ocupante) e retornaram ao status ABERTA.`,
    detalhes: {
      profissional_id: id,
      nome: prof.nome,
      codigo: prof.codigo,
      cpf: prof.cpf || null,
      vagas_liberadas: vinculosVaga.map((v) => ({
        vaga_id: v.vaga_id,
        vaga_codigo: v.vaga_codigo,
        papel: v.papel,
        status_anterior: v.status_anterior,
      })),
    },
  })
}

/**
 * Nome de exibição do profissional (fallback seguro quando o nome vem vazio)
 */
function nomeProfissionalLabel(prof: Profissional): string {
  return prof.nome || 'Profissional'
}

/**
 * Lista as inscrições por Ano Letivo já gravadas no profissional (ordenadas por ano)
 */
function resumoInscricoes(prof: Profissional | null): InscricaoAnoInput[] {
  const rows =
    (prof as unknown as { inscricoes_ano?: InscricaoAnoInput[] | null } | null)?.inscricoes_ano ||
    []
  return rows
    .map((r) => ({ ano_letivo: r.ano_letivo, inscrito: Boolean(r.inscrito) }))
    .sort((a, b) => a.ano_letivo - b.ano_letivo)
}

/**
 * Busca vagas de uma unidade escolar específica com detalhes de configuração RH e cargos permitidos
 */
export async function getVagasPorUnidade(
  unidadeId: string,
  anoLetivo?: number,
): Promise<VagaReal[]> {
  if (!unidadeId) return []

  const ano = anoLetivo || new Date().getFullYear()

  const { data, error } = await db
    .from('vaga')
    .select(
      `
      *,
      unidade_escolar:unidades_escolares(*),
      cargo:cargos(*),
      turma:turmas(*),
      configuracao_rh_linha:configuracao_rh_linha(
        *,
        cargos:configuracao_rh_linha_cargo(*, cargo:cargos(*)),
        funcao:funcoes(*),
        cargo:cargos(*)
      )
    `,
    )
    .eq('unidade_escolar_id', unidadeId)
    .eq('ano_letivo', ano)
    .order('created_at', { ascending: true })

  if (error) {
    console.error(`Erro ao buscar vagas da unidade ${unidadeId}:`, error)
    throw error
  }

  return (data as VagaReal[]) || []
}

/**
 * Determina o tipo de vínculo da vaga com base na linha da Configuração de RH:
 * linhas do tipo CARGO geram vagas de cargo; linhas do tipo FUNCAO geram vagas de função.
 * Fallback: quando o tipo da linha não está disponível, usa a presença de cargo_id
 * predefinido na linha como indicador.
 */
export function determinarTipoVinculoVaga(vaga: VagaReal | null | undefined): TipoVinculoVaga {
  const linha = vaga?.configuracao_rh_linha
  if (linha?.tipo_linha === 'CARGO') return 'CARGO'
  if (linha?.tipo_linha === 'FUNCAO') return 'FUNCAO'
  if (linha) {
    return !linha.funcao_id && !!linha.cargo_id ? 'CARGO' : 'FUNCAO'
  }
  return 'FUNCAO'
}
