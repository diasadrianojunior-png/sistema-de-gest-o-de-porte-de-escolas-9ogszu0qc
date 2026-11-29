import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria } from '@/services/auditoria'
import { ANOS_LETIVOS } from '@/pages/Etapas'
import { Cargo } from '@/types/gestao-escolar'

/**
 * CRUD do cadastro de Editais de Movimentação (Cadastros Mestres).
 *
 * Banco (migração 20261201100000): tabela `editais_movimentacao` (identificador
 * EDI-XXXX gerado por trigger; unique ano_letivo + numero_edital; validação de
 * datas no trigger trg_validate_edital_datas) e tabela de junção
 * `editais_movimentacao_cargos` (N:N com cargos). Arquivo do Edital Oficial
 * (PDF) sobe para o bucket "editais-movimentacao" e o texto extraído é indexado
 * em `editais_arquivos_indice` (migração 20261201110000) com a mesma infra do
 * Cadastro de Profissionais (pdf.js via CDN — ver profissionais-indice.ts).
 */

const db = supabase as any
const TABELA = 'editais_movimentacao'
const TABELA_CARGOS = 'editais_movimentacao_cargos'
const TABELA_INDICE = 'editais_arquivos_indice'
const NOME_BUCKET = 'editais-movimentacao'
const TAMANHO_MAXIMO_BYTES = 10 * 1024 * 1024 // 10 MB por arquivo
const LIMITE_CARACTERES_INDICE = 25_000_000

export interface EditalMovimentacao {
  id: string
  identificador: string
  ano_letivo: number
  numero_edital: string
  data_inicio_inscricao_educacao_especial: string
  data_termino_inscricao_educacao_especial: string
  data_inicio_inscricao_geral: string
  data_termino_inscricao_geral: string
  arquivo_nome?: string | null
  arquivo_path?: string | null
  arquivo_tamanho_bytes?: number | null
  created_at?: string
  updated_at?: string
  cargos?: CargoEditalOpcao[]
}

export interface CargoEditalOpcao {
  id: string
  nome: string
  codigo?: string | null
}

export interface SalvarEditalInput {
  id?: string
  ano_letivo: number
  numero_edital: string
  data_inicio_inscricao_educacao_especial: string
  data_termino_inscricao_educacao_especial: string
  data_inicio_inscricao_geral: string
  data_termino_inscricao_geral: string
  cargo_ids: string[]
  /** Arquivo novo (PDF) a subir — substitui o anterior quando há id. */
  arquivo?: File | null
}

export interface EditalCarregado extends EditalMovimentacao {
  cargo_ids: string[]
}

/** Carrega os cargos do módulo de Cargos (opcionalmente só os ativos). */
export async function getCargosParaEdital(): Promise<CargoEditalOpcao[]> {
  const { data, error } = await db
    .from('cargos')
    .select('id, nome, codigo, ativo')
    .order('nome', { ascending: true })

  if (error) {
    console.error('Erro ao carregar cargos para o edital:', error)
    throw error
  }
  return ((data as Array<CargoEditalOpcao & { ativo?: boolean | null }>) || [])
    .filter((c) => c.ativo !== false)
    .map((c) => ({ id: c.id, nome: c.nome, codigo: c.codigo ?? null }))
}

const isDataValida = (valor: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(new Date(`${valor}T00:00:00`).getTime())

/** Validação completa do formulário — devolve a mensagem de erro ou null. */
export function validarEdital(input: Partial<SalvarEditalInput>): string | null {
  if (!input.ano_letivo) return 'Informe o Ano Letivo.'
  if (!ANOS_LETIVOS.map(Number).includes(Number(input.ano_letivo))) {
    return 'Ano Letivo inválido. Selecione um dos anos disponíveis.'
  }
  if (!input.numero_edital || !input.numero_edital.trim()) {
    return 'Informe o Número do Edital.'
  }
  if (!isDataValida(input.data_inicio_inscricao_educacao_especial ?? '')) {
    return 'Informe a Data de Início da Inscrição para Educação Especial.'
  }
  if (!isDataValida(input.data_termino_inscricao_educacao_especial ?? '')) {
    return 'Informe a Data de Término da Inscrição para Educação Especial.'
  }
  if (
    (input.data_termino_inscricao_educacao_especial ?? '') <
    (input.data_inicio_inscricao_educacao_especial ?? '')
  ) {
    return 'Data de Término da Inscrição para Educação Especial não pode ser menor que a Data de Início.'
  }
  if (!isDataValida(input.data_inicio_inscricao_geral ?? '')) {
    return 'Informe a Data de Início da Inscrição Geral.'
  }
  if (!isDataValida(input.data_termino_inscricao_geral ?? '')) {
    return 'Informe a Data de Término da Inscrição Geral.'
  }
  if ((input.data_termino_inscricao_geral ?? '') < (input.data_inicio_inscricao_geral ?? '')) {
    return 'Data de Término da Inscrição Geral não pode ser menor que a Data de Início.'
  }
  // Regra estrita: o Início da Inscrição Geral deve ser SEMPRE posterior ao
  // Término da Inscrição para Educação Especial — nem o mesmo dia é permitido.
  if (
    (input.data_inicio_inscricao_geral ?? '') <=
    (input.data_termino_inscricao_educacao_especial ?? '')
  ) {
    return 'A Data de Início da Inscrição Geral deve ser posterior à Data de Término da Inscrição para Educação Especial — insira o dia seguinte ou uma data mais distante; o mesmo dia não é permitido.'
  }
  if (!input.cargo_ids || input.cargo_ids.length === 0) {
    return 'Selecione ao menos um Cargo do Edital.'
  }
  return null
}

export function validarArquivoEdital(file: File): string | null {
  if (file.type !== 'application/pdf') {
    return 'O Arquivo do Edital Oficial deve ser um PDF.'
  }
  if (file.size > TAMANHO_MAXIMO_BYTES) {
    return 'Arquivo maior que 10 MB. Reduza o tamanho antes de enviar.'
  }
  return null
}

/** Carrega a listagem com os cargos de cada edital (join N:N). */
export async function getEditaisMovimentacao(): Promise<EditalMovimentacao[]> {
  const { data, error } = await db
    .from(TABELA)
    .select(
      `id, identificador, ano_letivo, numero_edital,
       data_inicio_inscricao_educacao_especial, data_termino_inscricao_educacao_especial,
       data_inicio_inscricao_geral, data_termino_inscricao_geral,
       arquivo_nome, arquivo_path, arquivo_tamanho_bytes, created_at, updated_at,
       editais_movimentacao_cargos(cargo_id, cargos(id, nome, codigo))`,
    )
    .order('ano_letivo', { ascending: false })
    .order('identificador', { ascending: true })

  if (error) {
    console.error('Erro ao carregar editais de movimentação:', error)
    throw error
  }

  return ((data as any[]) || []).map((row) => ({
    id: row.id,
    identificador: row.identificador,
    ano_letivo: row.ano_letivo,
    numero_edital: row.numero_edital,
    data_inicio_inscricao_educacao_especial: row.data_inicio_inscricao_educacao_especial,
    data_termino_inscricao_educacao_especial: row.data_termino_inscricao_educacao_especial,
    data_inicio_inscricao_geral: row.data_inicio_inscricao_geral,
    data_termino_inscricao_geral: row.data_termino_inscricao_geral,
    arquivo_nome: row.arquivo_nome ?? null,
    arquivo_path: row.arquivo_path ?? null,
    arquivo_tamanho_bytes: row.arquivo_tamanho_bytes ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    cargos: (row.editais_movimentacao_cargos || [])
      .map((v: any) => v?.cargos)
      .filter(Boolean)
      .map((c: any) => ({ id: c.id, nome: c.nome, codigo: c.codigo ?? null })),
  }))
}

/** Carrega um edital com os ids de cargo (para abrir a edição). */
export async function getEditalPorId(id: string): Promise<EditalCarregado | null> {
  const { data, error } = await db
    .from(TABELA)
    .select(
      `id, identificador, ano_letivo, numero_edital,
       data_inicio_inscricao_educacao_especial, data_termino_inscricao_educacao_especial,
       data_inicio_inscricao_geral, data_termino_inscricao_geral,
       arquivo_nome, arquivo_path, arquivo_tamanho_bytes, created_at, updated_at,
       editais_movimentacao_cargos(cargo_id)`,
    )
    .eq('id', id)
    .maybeSingle()

  if (error) {
    console.error('Erro ao carregar edital:', error)
    throw error
  }
  if (!data) return null

  return {
    ...data,
    arquivo_nome: data.arquivo_nome ?? null,
    arquivo_path: data.arquivo_path ?? null,
    arquivo_tamanho_bytes: data.arquivo_tamanho_bytes ?? null,
    cargo_ids: ((data as any).editais_movimentacao_cargos || [])
      .map((v: any) => v?.cargo_id)
      .filter(Boolean),
  } as EditalCarregado
}

/**
 * Sobe o PDF do edital para o bucket privado. Falha no upload lança erro
 * amigável — o chamador NÃO grava o registro sem o arquivo (nada fica salvo
 * parcialmente sem o usuário saber).
 */
async function subirArquivoEdital(
  file: File,
  editalId: string,
): Promise<{
  nomeArquivo: string
  tamanhoBytes: number
  caminho: string
  texto: string
  leitorIndisponivel: boolean
}> {
  await garantirBucketEditais()

  const sanitizado = file.name.replace(/[^\w.\-() ]+/g, '_')
  const caminho = `edital-${editalId}/${Date.now()}_${sanitizado}`
  const { error: erroUpload } = await supabase.storage.from(NOME_BUCKET).upload(caminho, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  })
  if (erroUpload) {
    const motivo = erroUpload.message || 'falha desconhecida no armazenamento'
    throw new Error(
      `Não foi possível enviar o arquivo "${file.name}" para o armazenamento (${motivo}). ` +
        'O edital NÃO foi salvo — verifique o arquivo e tente novamente.',
    )
  }

  const texto = await extrairTextoEdital(file)
  const leitorIndisponivel = texto.length === 0 && (await leitorPdfIndisponivel())
  return { nomeArquivo: file.name, tamanhoBytes: file.size, caminho, texto, leitorIndisponivel }
}

/** Garante que o bucket privado de editais exista (idempotente). */
async function garantirBucketEditais(): Promise<void> {
  const { data: buckets, error: erroLista } = await supabase.storage.listBuckets()
  if (erroLista) return // sem permissão para listar: o erro real aparecerá no upload
  if (buckets?.some((b) => b.name === NOME_BUCKET)) return

  await supabase.storage.createBucket(NOME_BUCKET, {
    public: false,
    fileSizeLimit: TAMANHO_MAXIMO_BYTES,
  })
}

/** Extrai o texto do PDF com o mesmo leitor CDN do Cadastro de Profissionais. */
async function extrairTextoEdital(file: File): Promise<string> {
  if (file.type !== 'application/pdf') return ''
  try {
    const { extrairTextoArquivo } = await import('@/services/profissionais-indice')
    const texto = await extrairTextoArquivo(file)
    return texto.length > LIMITE_CARACTERES_INDICE
      ? texto.slice(0, LIMITE_CARACTERES_INDICE)
      : texto
  } catch (e) {
    console.error('Falha ao extrair texto do edital (arquivo segue sem indexação):', e)
    return ''
  }
}

/** Índice de conteúdo (texto extraído) do edital — upsert por caminho, com auditoria. */
async function indexarEdital(params: {
  editalId: string
  identificador: string
  nomeArquivo: string
  caminho: string
  texto: string
  leitorIndisponivel: boolean
}): Promise<void> {
  const caracteres = params.texto.length
  try {
    const { error } = await db.from(TABELA_INDICE).upsert(
      {
        edital_id: params.editalId,
        nome_arquivo: params.nomeArquivo,
        caminho: params.caminho,
        texto_indexado: params.texto,
        caracteres_indexados: caracteres,
        indexado_em: new Date().toISOString(),
      },
      { onConflict: 'caminho' },
    )
    if (error) throw error

    await registrarAuditoria({
      entidade: 'Editais de Movimentação',
      acao: 'Indexação de Arquivo',
      registro_codigo: params.identificador,
      descricao: params.leitorIndisponivel
        ? `Arquivo "${params.nomeArquivo}" do edital ${params.identificador} NÃO pôde ser indexado: leitor de PDF indisponível. O arquivo foi enviado normalmente e fica fora da busca por palavras.`
        : `Arquivo "${params.nomeArquivo}" do edital ${params.identificador} indexado — ${caracteres} caractere(s) extraído(s) (limite de 25 milhões por arquivo).`,
      detalhes: {
        tipo_evento: 'indexacao_edital',
        acao: params.leitorIndisponivel ? 'indexado_sem_leitor' : 'indexado',
        edital_id: params.editalId,
        identificador: params.identificador,
        nome_arquivo: params.nomeArquivo,
        caminho: params.caminho,
        caracteres_indexados: caracteres,
      },
    })
  } catch (e) {
    console.error('Erro ao indexar arquivo do edital:', e)
  }
}

/** Remove a entrada do índice (substituição/exclusão) com auditoria. */
async function desindexarEdital(
  caminho: string,
  contexto: { identificador: string; motivo: 'substituído' | 'removido' },
): Promise<void> {
  try {
    const { data, error } = await db
      .from(TABELA_INDICE)
      .delete()
      .eq('caminho', caminho)
      .select('nome_arquivo')

    if (error) throw error

    const nomeArquivo =
      (data as Array<{ nome_arquivo?: string }> | null)?.[0]?.nome_arquivo || caminho

    await registrarAuditoria({
      entidade: 'Editais de Movimentação',
      acao: 'Indexação de Arquivo',
      registro_codigo: contexto.identificador,
      descricao: `Índice de conteúdo do arquivo "${nomeArquivo}" ${contexto.motivo} do edital ${contexto.identificador}. O texto extraído saiu da busca por palavras.`,
      detalhes: {
        tipo_evento: 'indexacao_edital',
        acao: contexto.motivo,
        identificador: contexto.identificador,
        nome_arquivo: nomeArquivo,
        caminho,
      },
    })
  } catch (e) {
    console.error('Erro ao remover arquivo do edital do índice:', e)
  }
}

/** Descrição compacta do edital para os eventos de auditoria de CRUD. */
function resumoEdital(r: EditalMovimentacao): string {
  const cargos = (r.cargos || []).map((c) => c.nome).join(', ')
  return `${r.identificador} · Edital nº ${r.numero_edital} · Ano Letivo ${r.ano_letivo} · Cargos: ${cargos || '—'}`
}

async function carregarCargosPorId(ids: string[]): Promise<CargoEditalOpcao[]> {
  if (ids.length === 0) return []
  const { data, error } = await db.from('cargos').select('id, nome, codigo').in('id', ids)
  if (error) throw error
  return (data as CargoEditalOpcao[]) || []
}

/** Cria ou atualiza um edital, incluindo cargos (N:N) e o arquivo oficial. */
export async function salvarEditalMovimentacao(input: SalvarEditalInput): Promise<{
  id: string
  identificador: string
}> {
  const erro = validarEdital(input)
  if (erro) throw new Error(erro)

  // Cargos válidos (evita vínculo órfão se um cargo foi excluído no meio do caminho)
  const cargos = await carregarCargosPorId(input.cargo_ids)
  if (cargos.length === 0) {
    throw new Error('Selecione ao menos um Cargo do Edital válido.')
  }

  const payload = {
    ano_letivo: input.ano_letivo,
    numero_edital: input.numero_edital.trim(),
    data_inicio_inscricao_educacao_especial: input.data_inicio_inscricao_educacao_especial,
    data_termino_inscricao_educacao_especial: input.data_termino_inscricao_educacao_especial,
    data_inicio_inscricao_geral: input.data_inicio_inscricao_geral,
    data_termino_inscricao_geral: input.data_termino_inscricao_geral,
  }

  // Arquivo do Edital Oficial validado ANTES de qualquer gravação: nada é
  // salvo com arquivo inválido.
  if (input.arquivo) {
    const erroArquivo = validarArquivoEdital(input.arquivo)
    if (erroArquivo) throw new Error(erroArquivo)
  }

  let editalId = input.id
  let identificador = ''
  let anterior: EditalCarregado | null = null
  let upload: Awaited<ReturnType<typeof subirArquivoEdital>> | null = null

  if (editalId) {
    anterior = await getEditalPorId(editalId)
    if (!anterior) throw new Error('Edital não encontrado para edição.')

    // Edição: o upload acontece ANTES do update — se o upload falhar, o
    // registro existente permanece intacto (nada é salvo sem o arquivo).
    if (input.arquivo) {
      upload = await subirArquivoEdital(input.arquivo, editalId)
    }

    identificador = anterior.identificador
    const { error } = await db
      .from(TABELA)
      .update({
        ...payload,
        ...(upload
          ? {
              arquivo_nome: upload.nomeArquivo,
              arquivo_path: upload.caminho,
              arquivo_tamanho_bytes: upload.tamanhoBytes,
            }
          : {}),
      })
      .eq('id', editalId)
    if (error) {
      if (upload) {
        // Reverte o upload órfão (best-effort): o registro não recebeu o arquivo
        try {
          await supabase.storage.from(NOME_BUCKET).remove([upload.caminho])
        } catch {
          // best-effort
        }
      }
      throw new Error(error.message || 'Não foi possível atualizar o edital.')
    }
  } else {
    const { data, error } = await db.from(TABELA).insert(payload).select('*').single()
    if (error) throw new Error(error.message || 'Não foi possível criar o edital.')
    editalId = (data as any).id
    identificador = (data as any).identificador

    // Criação: o upload acontece DEPOIS do insert — se falhar, o edital recém-
    // criado é removido, para nunca ficar salvo sem o arquivo o usuário sabe.
    if (input.arquivo) {
      try {
        upload = await subirArquivoEdital(input.arquivo, editalId)
      } catch (e) {
        await db.from(TABELA).delete().eq('id', editalId)
        throw e
      }
      const { error: erroUpdateArquivo } = await db
        .from(TABELA)
        .update({
          arquivo_nome: upload.nomeArquivo,
          arquivo_path: upload.caminho,
          arquivo_tamanho_bytes: upload.tamanhoBytes,
        })
        .eq('id', editalId)
      if (erroUpdateArquivo) {
        await db.from(TABELA).delete().eq('id', editalId)
        try {
          await supabase.storage.from(NOME_BUCKET).remove([upload.caminho])
        } catch {
          // best-effort
        }
        throw new Error(
          erroUpdateArquivo.message ||
            'Não foi possível registrar o arquivo do edital. O edital não foi salvo.',
        )
      }
    }
  }

  // Cargos (N:N): reescreve o conjunto completo do edital
  const { error: erroCargos } = await db.from(TABELA_CARGOS).upsert(
    cargos.map((c) => ({ edital_id: editalId, cargo_id: c.id })),
    { onConflict: 'edital_id,cargo_id', ignoreDuplicates: false },
  )
  if (erroCargos) {
    if (!input.id) {
      // Reverte a criação (registro + arquivo + índice): nada fica pela metade
      if (upload) {
        await desindexarEdital(upload.caminho, { identificador, motivo: 'removido' })
        try {
          await supabase.storage.from(NOME_BUCKET).remove([upload.caminho])
        } catch {
          // best-effort
        }
      }
      await db.from(TABELA).delete().eq('id', editalId)
    }
    throw new Error(erroCargos.message || 'Não foi possível vincular os cargos do edital.')
  }

  // Cargos desmarcados saem do edital
  const idsMarcados = new Set(cargos.map((c) => c.id))
  const idsAnteriores = anterior?.cargo_ids ?? []
  const idsRemover = idsAnteriores.filter((idC) => !idsMarcados.has(idC))
  if (idsRemover.length > 0) {
    await db.from(TABELA_CARGOS).delete().eq('edital_id', editalId).in('cargo_id', idsRemover)
  }

  // Substituição de arquivo: o anterior sai do índice e do bucket somente
  // DEPOIS que o novo está gravado com sucesso.
  if (upload && anterior?.arquivo_path) {
    await desindexarEdital(anterior.arquivo_path, { identificador, motivo: 'substituído' })
    try {
      await supabase.storage.from(NOME_BUCKET).remove([anterior.arquivo_path])
    } catch {
      // best-effort
    }
  }

  // Indexação do texto do PDF (com auditoria do evento de indexação)
  if (upload) {
    await indexarEdital({
      editalId,
      identificador,
      nomeArquivo: upload.nomeArquivo,
      caminho: upload.caminho,
      texto: upload.texto,
      leitorIndisponivel: upload.leitorIndisponivel,
    })
  }

  // Auditoria do CRUD (criar/editar) com o EDI-XXXX
  const editalCompleto: EditalMovimentacao = {
    id: editalId,
    identificador,
    ano_letivo: payload.ano_letivo,
    numero_edital: payload.numero_edital,
    data_inicio_inscricao_educacao_especial: payload.data_inicio_inscricao_educacao_especial,
    data_termino_inscricao_educacao_especial: payload.data_termino_inscricao_educacao_especial,
    data_inicio_inscricao_geral: payload.data_inicio_inscricao_geral,
    data_termino_inscricao_geral: payload.data_termino_inscricao_geral,
    cargos,
  }
  await registrarAuditoria({
    entidade: 'Editais de Movimentação',
    acao: input.id ? 'Edição' : 'Criação',
    registro_codigo: identificador,
    descricao: input.id
      ? `Edital de Movimentação atualizado: ${resumoEdital(editalCompleto)}`
      : `Edital de Movimentação criado: ${resumoEdital(editalCompleto)}`,
    detalhes: {
      tipo_evento: input.id ? 'edicao_edital' : 'criacao_edital',
      edital_id: editalId,
      identificador,
      ano_letivo: payload.ano_letivo,
      numero_edital: payload.numero_edital,
      cargos: cargos.map((c) => ({ id: c.id, nome: c.nome })),
      arquivo: input.arquivo ? input.arquivo.name : (anterior?.arquivo_nome ?? null),
    },
  })

  return { id: editalId, identificador }
}

/**
 * Lê o flag "último carregamento do leitor de PDF falhou" do módulo de índice
 * (import dinâmico, mesmo CDN — sem dependência estática nova no bundle).
 */
async function leitorPdfIndisponivel(): Promise<boolean> {
  try {
    const mod = await import('@/services/profissionais-indice')
    return mod.carregamentoLeitorFalhou()
  } catch {
    return false
  }
}

/** Exclui um edital (arquivo + índice via cascade + auditoria). */
export async function deleteEditalMovimentacao(edital: EditalMovimentacao): Promise<void> {
  if (edital.arquivo_path) {
    await desindexarEdital(edital.arquivo_path, {
      identificador: edital.identificador,
      motivo: 'removido',
    })
    try {
      await supabase.storage.from(NOME_BUCKET).remove([edital.arquivo_path])
    } catch {
      // best-effort
    }
  }

  const { error } = await db.from(TABELA).delete().eq('id', edital.id)
  if (error) {
    throw new Error(error.message || 'Não foi possível excluir o edital.')
  }

  await registrarAuditoria({
    entidade: 'Editais de Movimentação',
    acao: 'Exclusão',
    registro_codigo: edital.identificador,
    descricao: `Edital de Movimentação excluído: ${resumoEdital(edital)}`,
    detalhes: {
      tipo_evento: 'exclusao_edital',
      edital_id: edital.id,
      identificador: edital.identificador,
      ano_letivo: edital.ano_letivo,
      numero_edital: edital.numero_edital,
      cargos: (edital.cargos || []).map((c) => ({ id: c.id, nome: c.nome })),
      arquivo: edital.arquivo_nome ?? null,
    },
  })
}

/** Download do Arquivo do Edital Oficial a partir do bucket privado. */
export async function baixarArquivoEdital(edital: EditalMovimentacao): Promise<void> {
  if (!edital.arquivo_path) return
  const { data, error } = await supabase.storage
    .from(NOME_BUCKET)
    .createSignedUrl(edital.arquivo_path, 60)
  if (error || !data?.signedUrl) {
    throw new Error('Não foi possível gerar o link de download do arquivo do edital.')
  }
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
}

export type { Cargo as CargoTipo }
