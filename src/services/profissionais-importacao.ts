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
import { getUsuarioAtualParaAuditoria } from '@/services/auditoria'
import {
  processarCelulaTitulo,
  ClassificacaoTitulo,
  TituloNormalizado,
  ROTULOS_CLASSIFICACAO,
} from './profissionais-importacao-parser'
// Validação do dígito verificador reutilizada do cadastro (mesma regra do
// cadastro manual — nunca uma segunda versão divergente).
import { formatarCpf, normalizarCpf, validarDigitosVerificadoresCpf } from './profissionais'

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

/** Localiza pelo nome da coluna, tolerando variações de caixa/espaço. */
function montarMapaColunas(row: Record<string, unknown>): Record<string, string> {
  const mapa: Record<string, string> = {}
  for (const key of Object.keys(row)) {
    const limpa = key.replace(/\s+/g, '').toLowerCase()
    mapa[limpa] = key
  }
  return mapa
}

function pegarValor(
  row: Record<string, unknown>,
  mapa: Record<string, string>,
  nomesPossiveis: string[],
): string {
  for (const nome of nomesPossiveis) {
    const chave = mapa[nome.replace(/\s+/g, '').toLowerCase()]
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
export async function previaImportacaoProfissionais(arquivo: File): Promise<PreviaImportacao> {
  const XLSX = await carregarSheetJS()
  const buffer = await arquivo.arrayBuffer()
  const wb = XLSX.read(buffer, { type: 'array' })
  const nomeAba =
    wb.SheetNames.find((n: string) => n.toLowerCase().includes('profissionais')) ?? wb.SheetNames[0]
  if (!nomeAba) throw new Error('O arquivo não possui aba de profissionais.')
  const sheet = wb.Sheets[nomeAba]
  const json: Array<Record<string, unknown>> = XLSX.utils.sheet_to_json(sheet, { defval: null })

  const linhasAgrupadas = new Map<string, LinhaProfissionalXlsx & { _chave: string }>()

  for (let i = 0; i < json.length; i++) {
    const row = json[i]
    const mapa = montarMapaColunas(row)
    const nome = pegarValor(row, mapa, ['nome', 'nome completo', 'profissional'])
    const email = pegarValor(row, mapa, ['e-mail', 'email', 'e-mail institucional']).toLowerCase()
    const unidade = pegarValor(row, mapa, [
      'unidade',
      'unidade escolar',
      'lotação',
      'lotacao',
      'escola',
    ])
    const cpf = pegarValor(row, mapa, ['cpf'])
    const cargos: string[] = []
    for (const c of ['cargo', 'cargos']) {
      const v = pegarValor(row, mapa, [c])
      if (v)
        cargos.push(
          ...v
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean),
        )
    }
    const codigosSama: string[] = []
    for (const c of ['código sama', 'codigo sama', 'sama']) {
      const v = pegarValor(row, mapa, [c])
      if (v)
        codigosSama.push(
          ...v
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean),
        )
    }
    const celulas = [
      pegarValor(row, mapa, ['especialidade_1', 'especialidade1', 'pós 1', 'pos 1']),
      pegarValor(row, mapa, ['especialidade_2', 'especialidade2', 'pós 2', 'pos 2']),
      pegarValor(row, mapa, ['especialidade_3', 'especialidade3', 'pós 3', 'pos 3']),
    ]

    const chave = email || `sem-email::${nome.toLowerCase()}`
    const existente = linhasAgrupadas.get(chave)
    if (existente) {
      // Acumula cargos/SAMA/células adicionais do mesmo profissional
      for (const c of cargos) if (!existente.cargos.includes(c)) existente.cargos.push(c)
      for (const s of codigosSama)
        if (!existente.codigos_sama.includes(s)) existente.codigos_sama.push(s)
      if (unidade && !existente.unidade_nome) existente.unidade_nome = unidade
      if (cpf && !existente.cpf) existente.cpf = cpf
      for (let k = 0; k < 3; k++) {
        if (celulas[k] && !existente.celulasBrutas[k]) existente.celulasBrutas[k] = celulas[k]
      }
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
    linhas.push({
      ...grp,
      acao,
      formacoes,
      temEspecialidadeAtribuida: temEspecialidade,
      temExcecao,
      situacaoCpf: situacaoCpfDaLinha(grp.cpf),
    })
    if (temEspecialidade) comEspecialidadeAtribuida++
    if (linhas[linhas.length - 1].situacaoCpf === 'VAZIO') semCpf++
    else if (linhas[linhas.length - 1].situacaoCpf === 'INVALIDO') cpfInvalido++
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
  const payload = linhas.map((l) => ({
    nome: l.nome,
    email: l.email,
    unidade_nome: l.unidade_nome,
    cpf: l.cpf,
    linha: String(l.linha),
    cargos: l.cargos,
    codigos_sama: l.codigos_sama,
    formacoes: l.formacoes
      .filter((f) => f.classificacao !== 'INVALIDO_EXCECAO')
      .map((f) => ({
        titulo: f.titulo,
        horas: f.horas,
        observacao: f.observacao,
        original: f.original,
        ordem: f.ordem,
        especialidade_nome: f.especialidade,
      })),
    excecoes: l.formacoes
      .filter((f) => f.classificacao === 'INVALIDO_EXCECAO')
      .map((f) => ({ original: f.original, motivo: f.motivoExcecao ?? '' })),
  }))

  const usuario = await getUsuarioAtualParaAuditoria()
  const { data, error } = await supabase.rpc('importar_profissionais_lote', {
    p_arquivo_nome: arquivoNome,
    p_linhas: payload,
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

/** Lista os lotes de importação (para reverter/relançar). */
export async function carregarLotesImportacao(): Promise<
  Array<{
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
  }>
> {
  const { data, error } = await supabase
    .from('importacoes_profissionais_lote')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []) as Array<{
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
  }>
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
