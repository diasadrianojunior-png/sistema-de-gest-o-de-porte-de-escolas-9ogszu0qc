import { supabase } from '@/lib/supabase/client'
import {
  AnoSerie,
  Cargo,
  Etapa,
  Funcao,
  MunicipioRede,
  ProcessoOcupacaoFuncao,
  TipoDocumento,
  TipoEscola,
} from '@/types/gestao-escolar'
import { registrarAuditoria } from './auditoria'

const db = supabase as any

// --- Municípios / Redes ---
export const getMunicipios = async (): Promise<MunicipioRede[]> => {
  const { data, error } = await db
    .from('municipios_rede')
    .select('*')
    .order('nome', { ascending: true })

  if (error) {
    console.error('Erro ao buscar municípios:', error)
    throw error
  }
  return (data as MunicipioRede[]) || []
}

export const createMunicipio = async (
  municipio: Omit<MunicipioRede, 'id' | 'created_at' | 'updated_at'>,
): Promise<MunicipioRede> => {
  const { data, error } = await db.from('municipios_rede').insert([municipio]).select().single()

  if (error) {
    console.error('Erro ao criar município:', error)
    throw error
  }

  const created = data as MunicipioRede

  await registrarAuditoria({
    entidade: 'Municípios/Redes',
    acao: 'Criação',
    registro_codigo: created.codigo || null,
    descricao: `Cadastro do município/rede "${created.nome}" (${created.uf}, esfera ${created.esfera}).`,
    detalhes: { municipio: created },
  })

  return created
}

export const updateMunicipio = async (
  id: string,
  municipio: Partial<Omit<MunicipioRede, 'id' | 'created_at' | 'updated_at'>>,
): Promise<MunicipioRede> => {
  const { data, error } = await db
    .from('municipios_rede')
    .update({ ...municipio, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Erro ao atualizar município:', error)
    throw error
  }

  const updated = data as MunicipioRede

  await registrarAuditoria({
    entidade: 'Municípios/Redes',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição do município/rede "${updated.nome}" (${updated.uf}, esfera ${updated.esfera}).`,
    detalhes: { id, alteracoes: municipio },
  })

  return updated
}

export const deleteMunicipio = async (id: string): Promise<void> => {
  const { data: anterior } = await db.from('municipios_rede').select('*').eq('id', id).maybeSingle()

  const { error } = await db.from('municipios_rede').delete().eq('id', id)

  if (error) {
    console.error('Erro ao excluir município:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'Municípios/Redes',
    acao: 'Exclusão',
    registro_codigo: anterior?.codigo || null,
    descricao: `Exclusão do município/rede "${anterior?.nome || id}".`,
    detalhes: { id, registro_anterior: anterior },
  })
}

// --- Tipos de Escola ---
export const getTiposEscola = async (): Promise<TipoEscola[]> => {
  const { data, error } = await db
    .from('tipos_escola')
    .select('*')
    .order('nome', { ascending: true })

  if (error) {
    console.error('Erro ao buscar tipos de escola:', error)
    throw error
  }
  return (data as TipoEscola[]) || []
}

export const createTipoEscola = async (
  tipo: Omit<TipoEscola, 'id' | 'created_at' | 'updated_at'>,
): Promise<TipoEscola> => {
  const { data, error } = await db.from('tipos_escola').insert([tipo]).select().single()

  if (error) {
    console.error('Erro ao criar tipo de escola:', error)
    throw error
  }

  const created = data as TipoEscola

  await registrarAuditoria({
    entidade: 'Tipos de escola',
    acao: 'Criação',
    registro_codigo: created.codigo || null,
    descricao: `Cadastro do tipo de escola "${created.nome}".`,
    detalhes: { tipo: created },
  })

  return created
}

export const updateTipoEscola = async (
  id: string,
  tipo: Partial<Omit<TipoEscola, 'id' | 'created_at' | 'updated_at'>>,
): Promise<TipoEscola> => {
  const { data, error } = await db
    .from('tipos_escola')
    .update({ ...tipo, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Erro ao atualizar tipo de escola:', error)
    throw error
  }

  const updated = data as TipoEscola

  await registrarAuditoria({
    entidade: 'Tipos de escola',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição do tipo de escola "${updated.nome}".`,
    detalhes: { id, alteracoes: tipo },
  })

  return updated
}

export const deleteTipoEscola = async (id: string): Promise<void> => {
  const { data: anterior } = await db.from('tipos_escola').select('*').eq('id', id).maybeSingle()

  const { error } = await db.from('tipos_escola').delete().eq('id', id)

  if (error) {
    console.error('Erro ao excluir tipo de escola:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'Tipos de escola',
    acao: 'Exclusão',
    registro_codigo: anterior?.codigo || null,
    descricao: `Exclusão do tipo de escola "${anterior?.nome || id}".`,
    detalhes: { id, registro_anterior: anterior },
  })
}

// --- Cargos ---
export const getCargos = async (): Promise<Cargo[]> => {
  const { data, error } = await db.from('cargos').select('*').order('codigo', { ascending: true })

  if (error) {
    console.error('Erro ao buscar cargos:', error)
    throw error
  }
  return (data as Cargo[]) || []
}

export const createCargo = async (
  cargo: Partial<Omit<Cargo, 'id' | 'codigo' | 'created_at' | 'updated_at'>>,
): Promise<Cargo> => {
  // Padrão do atributo "Permite Migração de Profissionais deste Cargo": 'Sim'
  const payload = {
    ...cargo,
    permite_migracao_profissionais: cargo.permite_migracao_profissionais !== false,
  }

  const { data, error } = await db.from('cargos').insert([payload]).select().single()

  if (error) {
    console.error('Erro ao criar cargo:', error)
    throw error
  }

  const created = data as Cargo

  await registrarAuditoria({
    entidade: 'Cargos',
    acao: 'Criação',
    registro_codigo: created.codigo || null,
    descricao: `Cadastro do cargo "${created.nome}" (Permite Migração de Profissionais deste Cargo: ${
      created.permite_migracao_profissionais === false ? 'Não' : 'Sim'
    }).`,
    detalhes: { cargo: created },
  })

  return created
}

export const updateCargo = async (
  id: string,
  cargo: Partial<Omit<Cargo, 'id' | 'codigo' | 'created_at' | 'updated_at'>>,
): Promise<Cargo> => {
  // Registro anterior para auditoria (valores antigos → novos)
  const { data: anteriorCargo } = await db.from('cargos').select('*').eq('id', id).maybeSingle()

  const { data, error } = await db
    .from('cargos')
    .update({ ...cargo, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Erro ao atualizar cargo:', error)
    throw error
  }

  const updated = data as Cargo

  await registrarAuditoria({
    entidade: 'Cargos',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição do cargo "${updated.nome}".`,
    detalhes: {
      id,
      alteracoes: cargo,
      valores_antigos: anteriorCargo,
      valores_novos: updated,
    },
  })

  return updated
}

export const deleteCargo = async (id: string): Promise<void> => {
  const { data: anterior } = await db.from('cargos').select('*').eq('id', id).maybeSingle()

  // Limpeza explícita dos vínculos em funcao_cargos para remover cargos órfãos
  await db.from('funcao_cargos').delete().eq('cargo_id', id)

  const { error } = await db.from('cargos').delete().eq('id', id)

  if (error) {
    console.error('Erro ao excluir cargo:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'Cargos',
    acao: 'Exclusão',
    registro_codigo: anterior?.codigo || null,
    descricao: `Exclusão do cargo "${anterior?.nome || id}".`,
    detalhes: { id, registro_anterior: anterior },
  })
}

// --- Funções e Vínculo com Cargos ---
export interface CreateFuncaoInput {
  nome: string
  cargo_ids: string[]
  processo_ocupacao?: ProcessoOcupacaoFuncao | null
  /** Tipos de documento necessários — gravados SOMENTE quando a função participa do Processo de Ocupação */
  tipo_documento_ids?: string[]
}

export interface UpdateFuncaoInput {
  nome: string
  cargo_ids: string[]
  processo_ocupacao?: ProcessoOcupacaoFuncao | null
  /** Tipos de documento necessários — gravados SOMENTE quando a função participa do Processo de Ocupação */
  tipo_documento_ids?: string[]
}

/**
 * Grava os vínculos de tipos de documento da função em funcoes_tipos_documento.
 * Regra de habilitação: só grava quando a função PARTICIPA do Processo de Ocupação
 * (processo_ocupacao preenchido); com processo nulo, grava lista vazia sempre.
 * Sanitização: apenas IDs que existem em tipos_documento (padrão dos cargos).
 */
const gravarVinculosTiposDocumento = async (
  funcaoId: string,
  processoOcupacao: ProcessoOcupacaoFuncao | null | undefined,
  tipoDocumentoIds: string[] | undefined,
): Promise<TipoDocumento[]> => {
  // Sem participação no processo → nenhum tipo é gravado (e vínculos pré-existentes somem)
  const listaDesejada =
    processoOcupacao && tipoDocumentoIds && tipoDocumentoIds.length > 0
      ? Array.from(new Set(tipoDocumentoIds))
      : []

  // Sanitizar: apenas tipos de documento que realmente existem
  let tiposValidos: TipoDocumento[] = []
  if (listaDesejada.length > 0) {
    const { data: tiposExistentes } = await db
      .from('tipos_documento')
      .select('id, codigo, nome')
      .in('id', listaDesejada)
    tiposValidos = (tiposExistentes as TipoDocumento[]) || []
  }

  // Reinserir: apagar vínculos anteriores e gravar os válidos
  const { error: delError } = await db
    .from('funcoes_tipos_documento')
    .delete()
    .eq('funcao_id', funcaoId)
  if (delError) {
    console.error('Erro ao limpar vínculos de tipos de documento da função:', delError)
    throw delError
  }

  if (tiposValidos.length > 0) {
    const vinculos = tiposValidos.map((t) => ({
      funcao_id: funcaoId,
      tipo_documento_id: t.id,
    }))
    const { error: vincError } = await db.from('funcoes_tipos_documento').insert(vinculos)
    if (vincError) {
      console.error('Erro ao vincular tipos de documento à função:', vincError)
      throw vincError
    }
  }

  return tiposValidos.sort((a, b) => (a.codigo || '').localeCompare(b.codigo || ''))
}

/** Trecho de auditoria com os tipos de documento vinculados (ex.: "TDO-0001: Atestado, TDO-0002: Declaração" ou "Nenhum"). */
export const descricaoTiposDocumentoAuditoria = (tipos: TipoDocumento[]): string => {
  if (!tipos || tipos.length === 0) return 'Nenhum'
  return tipos.map((t) => `${t.codigo || 'TDO-XXXX'}: ${t.nome}`).join(', ')
}

export const getFuncoes = async (): Promise<Funcao[]> => {
  // 1. Buscar todas as funções ordenadas por código sequencial
  const { data: funcoesData, error: funcoesError } = await db
    .from('funcoes')
    .select('*')
    .order('codigo', { ascending: true })

  if (funcoesError) {
    console.error('Erro ao buscar funções:', funcoesError)
    throw funcoesError
  }

  const funcoes = (funcoesData as Funcao[]) || []
  if (funcoes.length === 0) return []

  // 2. Buscar vínculos com cargos e com tipos de documento (tolerante a órfãos em ambos)
  const { data: vinculosData, error: vinculosError } = await db
    .from('funcao_cargos')
    .select('id, funcao_id, cargo_id, cargos(id, codigo, nome)')

  if (vinculosError) {
    console.error('Erro ao buscar vínculos funcao_cargos:', vinculosError)
    // Se der erro nos vínculos, retornar funções com array vazio
    return funcoes.map((f) => ({ ...f, cargos_vinculados: [] }))
  }

  // Sanitizar leitura: buscar os cargos existentes para filtrar vínculos órfãos/fantasmas
  const { data: cargosValidosData } = await db.from('cargos').select('id, codigo, nome')
  const mapaCargosValidos = new Map<string, Cargo>()
  for (const c of cargosValidosData || []) {
    if (c?.id && c?.nome) {
      mapaCargosValidos.set(c.id, c as Cargo)
    }
  }

  // Agrupar cargos válidos por funcao_id, ignorando qualquer vínculo que aponte para cargo inexistente/órfão
  const cargosPorFuncao = new Map<string, Cargo[]>()
  for (const v of vinculosData || []) {
    const cargoValido =
      mapaCargosValidos.get(v.cargo_id) ||
      (v.cargos && v.cargos.id && mapaCargosValidos.get(v.cargos.id))
    if (cargoValido) {
      const arr = cargosPorFuncao.get(v.funcao_id) || []
      // Evitar duplicidades no agrupamento
      if (!arr.some((item) => item.id === cargoValido.id)) {
        arr.push(cargoValido)
      }
      cargosPorFuncao.set(v.funcao_id, arr)
    }
  }

  // Vínculos com tipos de documento: join tolerante a órfãos (mesmo padrão dos cargos)
  let tiposPorFuncao = new Map<string, TipoDocumento[]>()
  const { data: vincTiposData, error: vincTiposError } = await db
    .from('funcoes_tipos_documento')
    .select('funcao_id, tipo_documento_id, tipos_documento(id, codigo, nome)')

  if (vincTiposError) {
    console.error('Erro ao buscar vínculos funcoes_tipos_documento:', vincTiposError)
  } else {
    const { data: tiposValidosData } = await db.from('tipos_documento').select('id, codigo, nome')
    const mapaTiposValidos = new Map<string, TipoDocumento>()
    for (const t of tiposValidosData || []) {
      if (t?.id && t?.nome) mapaTiposValidos.set(t.id, t as TipoDocumento)
    }
    tiposPorFuncao = new Map<string, TipoDocumento[]>()
    for (const v of vincTiposData || []) {
      const tipoValido =
        mapaTiposValidos.get(v.tipo_documento_id) ||
        (v.tipos_documento && v.tipos_documento.id && mapaTiposValidos.get(v.tipos_documento.id))
      if (tipoValido) {
        const arr = tiposPorFuncao.get(v.funcao_id) || []
        if (!arr.some((item) => item.id === tipoValido.id)) {
          arr.push(tipoValido)
        }
        tiposPorFuncao.set(v.funcao_id, arr)
      }
    }
  }

  return funcoes.map((f) => ({
    ...f,
    cargos_vinculados: (cargosPorFuncao.get(f.id) || []).sort((a, b) =>
      (a.codigo || '').localeCompare(b.codigo || ''),
    ),
    tipos_documento_vinculados: (tiposPorFuncao.get(f.id) || []).sort((a, b) =>
      (a.codigo || '').localeCompare(b.codigo || ''),
    ),
  }))
}

export const createFuncao = async (input: CreateFuncaoInput): Promise<Funcao> => {
  // 1. Inserir a função (processo_ocupacao: nulo quando não escolhido — atributo opcional)
  const { data, error } = await db
    .from('funcoes')
    .insert([{ nome: input.nome.trim(), processo_ocupacao: input.processo_ocupacao ?? null }])
    .select()
    .single()

  if (error) {
    console.error('Erro ao criar função:', error)
    throw error
  }

  const created = data as Funcao

  // 2. Sanitizar lista de cargo_ids: apenas cargos reais e existentes no banco
  let cargosValidosIds: string[] = []
  let cargosVinculadosObjetos: Cargo[] = []
  if (input.cargo_ids && input.cargo_ids.length > 0) {
    const { data: cargosExistentes } = await db
      .from('cargos')
      .select('id, codigo, nome')
      .in('id', Array.from(new Set(input.cargo_ids)))

    cargosVinculadosObjetos = (cargosExistentes as Cargo[]) || []
    cargosValidosIds = cargosVinculadosObjetos.map((c) => c.id)
  }

  // 3. Inserir os vínculos estritamente válidos
  if (cargosValidosIds.length > 0) {
    const vinculosParaInserir = cargosValidosIds.map((cargoId) => ({
      funcao_id: created.id,
      cargo_id: cargoId,
    }))

    const { error: vincError } = await db.from('funcao_cargos').insert(vinculosParaInserir)
    if (vincError) {
      console.error('Erro ao vincular cargos à função:', vincError)
      throw vincError
    }
  }

  created.cargos_vinculados = cargosVinculadosObjetos
  const nomesCargos = cargosVinculadosObjetos.map((c) => `${c.codigo}: ${c.nome}`)

  // 4. Vínculos de tipos de documento (só quando a função participa do Processo de Ocupação)
  const tiposVinculados = await gravarVinculosTiposDocumento(
    created.id,
    input.processo_ocupacao,
    input.tipo_documento_ids,
  )
  created.tipos_documento_vinculados = tiposVinculados

  // 5. Registrar Auditoria com código FUN-XXXX
  await registrarAuditoria({
    entidade: 'Funções',
    acao: 'Criação',
    registro_codigo: created.codigo || null,
    descricao: `Cadastro da função "${created.nome}" com ${cargosVinculadosObjetos.length} cargo(s) vinculado(s): ${nomesCargos.join(', ') || 'Nenhum'}; ${tiposVinculados.length} tipo(s) de documento: ${descricaoTiposDocumentoAuditoria(tiposVinculados)}.`,
    detalhes: {
      funcao: created,
      cargos_vinculados: created.cargos_vinculados,
      tipos_documento_vinculados: tiposVinculados,
    },
  })

  return created
}

export const updateFuncao = async (id: string, input: UpdateFuncaoInput): Promise<Funcao> => {
  // 1. Atualizar nome e processo de ocupação da função (nulo quando não escolhido)
  const { data, error } = await db
    .from('funcoes')
    .update({
      nome: input.nome.trim(),
      processo_ocupacao: input.processo_ocupacao ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Erro ao atualizar função:', error)
    throw error
  }

  const updated = data as Funcao

  // 2. Atualizar vínculos: remover existentes e inserir novos
  const { error: delError } = await db.from('funcao_cargos').delete().eq('funcao_id', id)
  if (delError) {
    console.error('Erro ao limpar vínculos anteriores da função:', delError)
    throw delError
  }

  // Sanitizar lista de cargo_ids para inserção: apenas cargos que realmente existem
  let cargosValidosIds: string[] = []
  let cargosVinculadosObjetos: Cargo[] = []
  if (input.cargo_ids && input.cargo_ids.length > 0) {
    const { data: cargosExistentes } = await db
      .from('cargos')
      .select('id, codigo, nome')
      .in('id', Array.from(new Set(input.cargo_ids)))

    cargosVinculadosObjetos = (cargosExistentes as Cargo[]) || []
    cargosValidosIds = cargosVinculadosObjetos.map((c) => c.id)
  }

  if (cargosValidosIds.length > 0) {
    const vinculosParaInserir = cargosValidosIds.map((cargoId) => ({
      funcao_id: id,
      cargo_id: cargoId,
    }))

    const { error: vincError } = await db.from('funcao_cargos').insert(vinculosParaInserir)
    if (vincError) {
      console.error('Erro ao reinserir vínculos da função:', vincError)
      throw vincError
    }
  }

  // 3. Vínculos de tipos de documento (só quando a função participa do Processo de Ocupação; nulo → lista vazia)
  const tiposVinculados = await gravarVinculosTiposDocumento(
    id,
    input.processo_ocupacao,
    input.tipo_documento_ids,
  )
  updated.tipos_documento_vinculados = tiposVinculados

  // 4. Definir os cargos vinculados atualizados e nomes para auditoria
  updated.cargos_vinculados = cargosVinculadosObjetos
  const nomesCargos = cargosVinculadosObjetos.map((c) => `${c.codigo}: ${c.nome}`)

  // 5. Registrar Auditoria com código FUN-XXXX
  await registrarAuditoria({
    entidade: 'Funções',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição da função "${updated.nome}" com ${cargosVinculadosObjetos.length} cargo(s) vinculado(s): ${nomesCargos.join(', ') || 'Nenhum'}; ${tiposVinculados.length} tipo(s) de documento: ${descricaoTiposDocumentoAuditoria(tiposVinculados)}.`,
    detalhes: {
      id,
      funcao: updated,
      cargos_vinculados: updated.cargos_vinculados,
      tipos_documento_vinculados: tiposVinculados,
    },
  })

  return updated
}

export interface VerificacaoUsoFuncaoResultado {
  emUso: boolean
  motivo?: string
  configuracoesVinculadas?: Array<{
    id: string
    codigo: string | null
    tipo_atendimento: string | null
    ano_letivo: number | null
  }>
}

/**
 * Verifica previamente se a função está em uso na Configuração de Vagas por Nível
 * ou em outros registros do sistema antes de permitir a exclusão.
 */
export const verificarUsoFuncao = async (
  funcaoId: string,
): Promise<VerificacaoUsoFuncaoResultado> => {
  // 1. Verificar em configuracao_rh_linha (linhas da grade de RH)
  const { data: linhas, error: linhasError } = await db
    .from('configuracao_rh_linha')
    .select(
      'id, configuracao_rh_id, configuracao_rh:configuracao_rh(id, codigo, tipo_atendimento, ano_letivo)',
    )
    .eq('funcao_id', funcaoId)

  if (linhasError) {
    console.warn('Erro ao verificar vínculos em configuracao_rh_linha:', linhasError)
  }

  if (linhas && linhas.length > 0) {
    const cfgs = linhas.map((l: any) => l.configuracao_rh).filter(Boolean) as Array<{
      id: string
      codigo: string | null
      tipo_atendimento: string | null
      ano_letivo: number | null
    }>

    // Remove duplicidades
    const cfgsUnicas = Array.from(new Map(cfgs.map((c) => [c.id, c])).values())
    const identificadores = cfgsUnicas
      .map(
        (c) =>
          `${c.codigo || 'CRH'} (${c.tipo_atendimento || 'Padrão'} - ${c.ano_letivo || 'Geral'})`,
      )
      .slice(0, 3)
      .join(', ')

    const complemento =
      cfgsUnicas.length > 3 ? ` e mais ${cfgsUnicas.length - 3} configuração(ões)` : ''

    const motivo = `A função não pode ser excluída porque está vinculada à Configuração de Vagas por Nível em: ${identificadores}${complemento}. Remova ou substitua a função nessas configurações antes de excluir.`

    return {
      emUso: true,
      motivo,
      configuracoesVinculadas: cfgsUnicas,
    }
  }

  return { emUso: false }
}

export const deleteFuncao = async (id: string): Promise<void> => {
  // 1. Buscar registro anterior para auditoria e conferência
  const { data: anterior } = await db.from('funcoes').select('*').eq('id', id).maybeSingle()
  const nomeFuncao = anterior?.nome || id
  const codigoFuncao = anterior?.codigo || null

  // 2. Verificação prévia de uso (evita erro bruto do banco)
  const checagem = await verificarUsoFuncao(id)
  if (checagem.emUso) {
    // Registrar tentativa de exclusão bloqueada na auditoria
    await registrarAuditoria({
      entidade: 'Funções',
      acao: 'Tentativa de Exclusão Bloqueada',
      registro_codigo: codigoFuncao,
      descricao: `Tentativa de exclusão bloqueada: a função "${nomeFuncao}" está em uso na Configuração de Vagas por Nível.`,
      detalhes: {
        id,
        funcao: anterior,
        motivo: checagem.motivo,
        configuracoes_vinculadas: checagem.configuracoesVinculadas,
      },
    })

    throw new Error(
      checagem.motivo ||
        'Esta função não pode ser excluída porque está vinculada à Configuração de Vagas por Nível. Remova ou substitua a função nas configurações antes de excluir.',
    )
  }

  try {
    // 3. Limpeza explícita de vínculos com cargos em funcao_cargos
    await db.from('funcao_cargos').delete().eq('funcao_id', id)

    // 4. Executar exclusão na tabela funcoes
    const { error } = await db.from('funcoes').delete().eq('id', id)

    if (error) {
      console.error('Erro ao excluir função:', error)
      throw error
    }

    // 5. Registrar auditoria de exclusão bem-sucedida
    await registrarAuditoria({
      entidade: 'Funções',
      acao: 'Exclusão',
      registro_codigo: codigoFuncao,
      descricao: `Exclusão da função "${nomeFuncao}".`,
      detalhes: { id, registro_anterior: anterior },
    })
  } catch (err: any) {
    // Defesa em profundidade: interceptar qualquer erro de foreign key do Postgres
    const msg = String(err?.message || err || '')
    const isForeignKeyViolation =
      err?.code === '23503' ||
      msg.includes('violates foreign key constraint') ||
      msg.includes('foreign key constraint') ||
      msg.includes('configuracao_rh_linha_funcao_id_fkey')

    if (isForeignKeyViolation) {
      const mensagemAmigavel =
        'Esta função não pode ser excluída porque está vinculada à Configuração de Vagas por Nível (e/ou outros cadastros do sistema). Remova ou substitua a função nas configurações antes de excluir.'

      // Registrar bloqueio na auditoria
      try {
        await registrarAuditoria({
          entidade: 'Funções',
          acao: 'Tentativa de Exclusão Bloqueada',
          registro_codigo: codigoFuncao,
          descricao: `Tentativa de exclusão bloqueada pelo banco de dados: a função "${nomeFuncao}" está vinculada a configurações ativas.`,
          detalhes: {
            id,
            funcao: anterior,
            motivo: mensagemAmigavel,
            erro_original: msg,
          },
        })
      } catch (auditoriaErr) {
        console.warn('Falha ao registrar auditoria de bloqueio:', auditoriaErr)
      }

      throw new Error(mensagemAmigavel)
    }

    throw err
  }
}

// --- Etapas ---
export interface CreateEtapaInput {
  nome: string
  ano_letivo: number
}

export interface UpdateEtapaInput {
  nome: string
  ano_letivo: number
}

export const getEtapas = async (): Promise<Etapa[]> => {
  const { data, error } = await db
    .from('etapas')
    .select('*')
    .order('ano_letivo', { ascending: false })
    .order('codigo', { ascending: true })

  if (error) {
    console.error('Erro ao buscar etapas:', error)
    throw error
  }
  return (data as Etapa[]) || []
}

export const createEtapa = async (input: CreateEtapaInput): Promise<Etapa> => {
  // Validação dinâmica do ano letivo
  if (input.ano_letivo < 2020 || input.ano_letivo > 2040) {
    throw new Error('Ano letivo inválido. O ano deve estar entre 2020 e 2040.')
  }

  const { data, error } = await db
    .from('etapas')
    .insert([
      {
        nome: input.nome.trim(),
        ano_letivo: input.ano_letivo,
      },
    ])
    .select()
    .single()
  if (error) {
    console.error('Erro ao criar etapa:', error)
    throw error
  }

  const created = data as Etapa

  await registrarAuditoria({
    entidade: 'Etapas',
    acao: 'Criação',
    registro_codigo: created.codigo || null,
    descricao: `Cadastro da etapa "${created.nome}" (Ano Letivo: ${created.ano_letivo}).`,
    detalhes: { etapa: created },
  })

  return created
}

export const updateEtapa = async (id: string, input: UpdateEtapaInput): Promise<Etapa> => {
  const ano = Number(input.ano_letivo)
  if (ano < 2020 || ano > 2040) {
    throw new Error('Ano letivo inválido. O ano deve estar entre 2020 e 2040.')
  }

  const { data: anterior } = await db.from('etapas').select('*').eq('id', id).maybeSingle()

  const { data, error } = await db
    .from('etapas')
    .update({
      nome: input.nome.trim(),
      ano_letivo: ano,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Erro ao atualizar etapa:', error)
    throw error
  }

  const updated = data as Etapa

  await registrarAuditoria({
    entidade: 'Etapas',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição da etapa "${updated.nome}" (Ano Letivo: ${updated.ano_letivo}).`,
    detalhes: {
      id,
      alteracoes: input,
      valores_antigos: anterior,
      valores_novos: updated,
      registro_anterior: anterior,
    },
  })

  return updated
}

export const deleteEtapa = async (id: string): Promise<void> => {
  const { data: anterior } = await db.from('etapas').select('*').eq('id', id).maybeSingle()

  const { error } = await db.from('etapas').delete().eq('id', id)

  if (error) {
    console.error('Erro ao excluir etapa:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'Etapas',
    acao: 'Exclusão',
    registro_codigo: anterior?.codigo || null,
    descricao: `Exclusão da etapa "${anterior?.nome || id}" (Ano Letivo: ${anterior?.ano_letivo || '-'}).`,
    detalhes: { id, registro_anterior: anterior },
  })
}

// --- Anos / Séries ---
export interface CreateAnoSerieInput {
  nome: string
  ano_letivo: number
  etapa_id?: string | null
}

export interface UpdateAnoSerieInput {
  nome: string
  ano_letivo: number
  etapa_id?: string | null
}

export const getAnosSeries = async (): Promise<AnoSerie[]> => {
  const { data, error } = await db
    .from('anos_series')
    .select(`
      *,
      etapa:etapas(id, codigo, nome, ano_letivo)
    `)
    .order('ano_letivo', { ascending: false })
    .order('codigo', { ascending: true })

  if (error) {
    console.error('Erro ao buscar anos/séries:', error)
    throw error
  }
  return (data as AnoSerie[]) || []
}

export const createAnoSerie = async (input: CreateAnoSerieInput): Promise<AnoSerie> => {
  if (input.ano_letivo < 2020 || input.ano_letivo > 2040) {
    throw new Error('Ano letivo inválido. O ano deve estar entre 2020 e 2040.')
  }

  const { data, error } = await db
    .from('anos_series')
    .insert([
      {
        nome: input.nome.trim(),
        ano_letivo: input.ano_letivo,
        etapa_id: input.etapa_id || null,
      },
    ])
    .select(`
      *,
      etapa:etapas(id, codigo, nome, ano_letivo)
    `)
    .single()

  if (error) {
    console.error('Erro ao criar ano/série:', error)
    throw error
  }

  const created = data as AnoSerie

  await registrarAuditoria({
    entidade: 'Ano/Série',
    acao: 'Criação',
    registro_codigo: created.codigo || null,
    descricao: `Cadastro de Ano/Série "${created.nome}" (Ano Letivo: ${created.ano_letivo}${
      created.etapa?.nome ? `, Etapa: ${created.etapa.nome}` : ''
    }).`,
    detalhes: { ano_serie: created },
  })

  return created
}

export const updateAnoSerie = async (id: string, input: UpdateAnoSerieInput): Promise<AnoSerie> => {
  const ano = Number(input.ano_letivo)
  if (ano < 2020 || ano > 2040) {
    throw new Error('Ano letivo inválido. O ano deve estar entre 2020 e 2040.')
  }

  const updatePayload: Record<string, any> = {
    nome: input.nome.trim(),
    ano_letivo: ano,
    updated_at: new Date().toISOString(),
  }

  if (input.etapa_id !== undefined) {
    updatePayload.etapa_id = input.etapa_id || null
  }

  const { data, error } = await db
    .from('anos_series')
    .update(updatePayload)
    .eq('id', id)
    .select(`
      *,
      etapa:etapas(id, codigo, nome, ano_letivo)
    `)
    .single()

  if (error) {
    console.error('Erro ao atualizar ano/série:', error)
    throw error
  }

  const updated = data as AnoSerie

  await registrarAuditoria({
    entidade: 'Ano/Série',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição de Ano/Série "${updated.nome}" (Ano Letivo: ${updated.ano_letivo}${
      updated.etapa?.nome ? `, Etapa: ${updated.etapa.nome}` : ''
    }).`,
    detalhes: { id, alteracoes: input, ano_serie: updated },
  })

  return updated
}

export const deleteAnoSerie = async (id: string): Promise<void> => {
  const { data: anterior } = await db
    .from('anos_series')
    .select(`
      *,
      etapa:etapas(id, codigo, nome, ano_letivo)
    `)
    .eq('id', id)
    .maybeSingle()

  const { error } = await db.from('anos_series').delete().eq('id', id)

  if (error) {
    console.error('Erro ao excluir ano/série:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'Ano/Série',
    acao: 'Exclusão',
    registro_codigo: anterior?.codigo || null,
    descricao: `Exclusão de Ano/Série "${anterior?.nome || id}" (Ano Letivo: ${anterior?.ano_letivo || '-'}).`,
    detalhes: { id, registro_anterior: anterior },
  })
}
