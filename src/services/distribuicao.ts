import { supabase } from '@/lib/supabase/client'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from './auditoria'
import { getUnidadesPermitidasUsuarioLogado } from './usuario-unidade'

export interface Distribuicao {
  id: string
  identificador: string
  ano_letivo: number
  vaga_id: string
  profissional_id: string
  created_at: string
  updated_at: string
  vagas?: {
    codigo: string | null
    modalidade: string | null
    periodo: string | null
    unidade_escolar_id: string
    unidades_escolares?: { nome: string; codigo: string | null } | null
    turma?: { nome: string; codigo: string | null } | null
  } | null
  profissionais?: { nome: string; codigo: string | null } | null
}

export interface VagaOpcaoDistribuicao {
  id: string
  codigo: string | null
  ano_letivo: number
  modalidade: string
  periodo: string | null
  unidade_escolar_id: string
  unidade_nome: string | null
  turma_id: string | null
  turma_nome: string | null
  turma_codigo: string | null
}

/** Rótulo da vaga com Unidade Escolar e (quando preenchida) Turma — ex.: "VAG-0001 · EMEI Pequenos Passos · Turma 101-A". */
export function rotuloVagaComUnidadeTurma(v: {
  codigo: string | null
  unidade_nome?: string | null
  turma_nome?: string | null
}): string {
  let rotulo = v.codigo ?? 'Sem código'
  if (v.unidade_nome) rotulo += ` · ${v.unidade_nome}`
  if (v.turma_nome) rotulo += ` · Turma ${v.turma_nome}`
  return rotulo
}

export interface ProfissionalOpcaoDistribuicao {
  id: string
  codigo: string | null
  nome: string
  unidade_escolar_id: string | null
}

export interface SalvarDistribuicaoInput {
  id?: string
  ano_letivo: number | null
  vaga_id: string | null
  profissional_id: string | null
}

const ENTIDADE_AUDITORIA = 'Distribuição'

function detalheVaga(v: Distribuicao['vagas']): string | null {
  if (!v) return null
  const partes: string[] = []
  if (v.codigo) partes.push(v.codigo)
  if (v.unidades_escolares?.nome) partes.push(v.unidades_escolares.nome)
  if (v.turma?.nome) partes.push(`Turma ${v.turma.nome}`)
  return partes.length > 0 ? partes.join(' · ') : null
}

const SELECT_COM_RELACOES = `
  *,
  vagas:vaga(
    codigo, modalidade, periodo, unidade_escolar_id,
    unidades_escolares:unidades_escolares(nome, codigo),
    turma:turma_id(nome, codigo)
  ),
  profissionais(nome, codigo)
`

function validar(input: SalvarDistribuicaoInput): string | null {
  if (
    input.ano_letivo === null ||
    input.ano_letivo === undefined ||
    Number.isNaN(input.ano_letivo)
  ) {
    return 'Informe o Ano Letivo.'
  }
  if (!input.vaga_id) {
    return 'Informe a Vaga.'
  }
  if (!input.profissional_id) {
    return 'Informe o Profissional.'
  }
  return null
}

/**
 * Regra de negócio principal (dependência dinâmica entre cadastros):
 * - Vaga Itinerante: qualquer Profissional é aceito.
 * - Vaga Fixa: o Profissional precisa estar vinculado à Unidade Escolar da vaga
 *   considerando TODAS as unidades vinculadas a ele no módulo Profissionais:
 *   a unidade principal (profissionais.unidade_escolar_id) e as unidades das vagas
 *   a que ele está vinculado (profissional_vagas → vaga.unidade_escolar_id).
 *   A validação usa apenas dados do profissional e da vaga — NÃO aplica o filtro
 *   por vínculo do operador (esse filtro continua valendo somente na listagem
 *   e em validarUnidadePermitidaVaga, que bloqueia salvar fora das unidades do operador).
 *   Bloqueia apenas quando nenhuma unidade do profissional é a da vaga.
 */
export async function validarRegraModalidade(
  vagaId: string,
  profissionalId: string,
): Promise<string | null> {
  const { data: vaga, error: erroVaga } = await (supabase as any)
    .from('vaga')
    .select('id, modalidade, unidade_escolar_id, codigo')
    .eq('id', vagaId)
    .maybeSingle()
  if (erroVaga) throw erroVaga
  if (!vaga) {
    return 'A Vaga selecionada não foi encontrada. Verifique o Cadastro de Vagas.'
  }

  const modalidade = String(vaga.modalidade ?? 'FIXO').toUpperCase()
  if (modalidade === 'ITINERANTE') return null

  const { data: profissional, error: erroProf } = await (supabase as any)
    .from('profissionais')
    .select('id, nome, unidade_escolar_id')
    .eq('id', profissionalId)
    .maybeSingle()
  if (erroProf) throw erroProf
  if (!profissional) {
    return 'O Profissional selecionado não foi encontrado. Verifique o cadastro de Profissionais.'
  }

  // Todas as unidades vinculadas ao profissional: a principal + as unidades das
  // vagas vinculadas a ele (profissional_vagas), que podem ser de outras unidades.
  const unidadesDoProfissional = new Set<string>()
  if (profissional.unidade_escolar_id) {
    unidadesDoProfissional.add(profissional.unidade_escolar_id)
  }
  const { data: vinculos, error: erroVinculos } = await (supabase as any)
    .from('profissional_vagas')
    .select('vaga_id, vaga!profissional_vagas_vaga_id_fkey(unidade_escolar_id)')
    .eq('profissional_id', profissionalId)
  if (erroVinculos) throw erroVinculos
  for (const vinculo of (vinculos ?? []) as Array<{
    vaga?: { unidade_escolar_id?: string | null } | null
  }>) {
    if (vinculo?.vaga?.unidade_escolar_id) {
      unidadesDoProfissional.add(vinculo.vaga.unidade_escolar_id)
    }
  }

  if (!unidadesDoProfissional.has(vaga.unidade_escolar_id)) {
    const codigoVaga = vaga.codigo ? ` (${vaga.codigo})` : ''
    return `Vaga de modalidade Fixa: o Profissional selecionado não possui vínculo com a Unidade Escolar da vaga${codigoVaga}. A regra considera TODAS as unidades vinculadas a ele no cadastro de Profissionais (a unidade principal e as unidades das vagas a que ele está vinculado) e nenhuma delas corresponde à unidade desta vaga — para vagas Itinerantes qualquer profissional é aceito, mas nesta vaga Fixa apenas profissionais vinculados à unidade da vaga podem ser distribuídos.`
  }
  return null
}

/** Regra de vínculo usuário–unidade (padrão 0.0.138): null = sem restrição; lista vazia = nada permitido. */
async function unidadesPermitidas(): Promise<string[] | null> {
  const permitidas = await getUnidadesPermitidasUsuarioLogado()
  return permitidas.unidadesIds
}

export async function getDistribuicoes(): Promise<Distribuicao[]> {
  const unidadesIds = await unidadesPermitidas()
  if (unidadesIds !== null && unidadesIds.length === 0) return []

  let query = (supabase as any)
    .from('distribuicao')
    .select(SELECT_COM_RELACOES)
    .order('ano_letivo', { ascending: false })
    .order('created_at', { ascending: true })

  if (unidadesIds) {
    query = query.in('vaga.unidade_escolar_id', unidadesIds)
  }

  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as Distribuicao[]
}

export async function getVagasParaDistribuicao(): Promise<VagaOpcaoDistribuicao[]> {
  const unidadesIds = await unidadesPermitidas()
  if (unidadesIds !== null && unidadesIds.length === 0) return []

  let query = (supabase as any)
    .from('vaga')
    .select(
      'id, codigo, ano_letivo, modalidade, periodo, unidade_escolar_id, unidades_escolares(nome, codigo), turma:turma_id(id, nome, codigo)',
    )
    .order('ano_letivo', { ascending: false })
    .order('codigo', { ascending: true })

  if (unidadesIds) {
    query = query.in('unidade_escolar_id', unidadesIds)
  }

  const { data, error } = await query
  if (error) throw error
  return (data ?? []).map((v: any) => ({
    id: v.id,
    codigo: v.codigo ?? null,
    ano_letivo: v.ano_letivo,
    modalidade: String(v.modalidade ?? 'FIXO').toUpperCase(),
    periodo: v.periodo ?? null,
    unidade_escolar_id: v.unidade_escolar_id,
    unidade_nome: v.unidades_escolares?.nome ?? null,
    turma_id: v.turma?.id ?? null,
    turma_nome: v.turma?.nome ?? null,
    turma_codigo: v.turma?.codigo ?? null,
  })) as VagaOpcaoDistribuicao[]
}

export async function getProfissionaisParaDistribuicao(): Promise<ProfissionalOpcaoDistribuicao[]> {
  const unidadesIds = await unidadesPermitidas()
  if (unidadesIds !== null && unidadesIds.length === 0) return []

  let query = (supabase as any)
    .from('profissionais')
    .select('id, codigo, nome, unidade_escolar_id')
    .eq('ativo', true)
    .order('nome', { ascending: true })

  if (unidadesIds) {
    query = query.in('unidade_escolar_id', unidadesIds)
  }

  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as ProfissionalOpcaoDistribuicao[]
}

/** Mesma Vaga no mesmo Ano Letivo não pode se repetir (chave: Ano Letivo + Vaga). */
async function validarDuplicidade(
  anoLetivo: number,
  vagaId: string,
  idEdicao?: string,
): Promise<string | null> {
  let query = (supabase as any)
    .from('distribuicao')
    .select('id')
    .eq('ano_letivo', anoLetivo)
    .eq('vaga_id', vagaId)
  if (idEdicao) query = query.neq('id', idEdicao)
  const { data, error } = await query.limit(1)
  if (error) throw error
  if (data && data.length > 0) {
    return 'Esta Vaga já possui Distribuição cadastrada neste Ano Letivo. Escolha outra Vaga ou outro Ano Letivo.'
  }
  return null
}

/** Regra de vínculo usuário–unidade: operador com vínculos só salva para vagas das suas unidades. */
async function validarUnidadePermitidaVaga(vagaId: string): Promise<string | null> {
  const unidadesIds = await unidadesPermitidas()
  if (!unidadesIds) return null
  const { data: vaga, error } = await (supabase as any)
    .from('vaga')
    .select('unidade_escolar_id')
    .eq('id', vagaId)
    .maybeSingle()
  if (error) throw error
  if (!vaga || !unidadesIds.includes(vaga.unidade_escolar_id)) {
    return 'Você não tem vínculo com a Unidade Escolar desta Vaga. Somente vagas das suas unidades vinculadas podem ser distribuídas.'
  }
  return null
}

export async function salvarDistribuicao(input: SalvarDistribuicaoInput): Promise<Distribuicao> {
  const erro = validar(input)
  if (erro) throw new Error(erro)

  const anoLetivo = Number(input.ano_letivo)
  const vagaId = String(input.vaga_id)
  const profissionalId = String(input.profissional_id)

  const erroPermissao = await validarUnidadePermitidaVaga(vagaId)
  if (erroPermissao) throw new Error(erroPermissao)

  const erroDuplicidade = await validarDuplicidade(anoLetivo, vagaId, input.id)
  if (erroDuplicidade) throw new Error(erroDuplicidade)

  const erroModalidade = await validarRegraModalidade(vagaId, profissionalId)
  if (erroModalidade) throw new Error(erroModalidade)

  const usuario = await getUsuarioAtualParaAuditoria()

  if (input.id) {
    const { data: anterior, error: erroAnterior } = await (supabase as any)
      .from('distribuicao')
      .select(SELECT_COM_RELACOES)
      .eq('id', input.id)
      .single()
    if (erroAnterior) throw erroAnterior

    const { data, error } = await (supabase as any)
      .from('distribuicao')
      .update({
        ano_letivo: anoLetivo,
        vaga_id: vagaId,
        profissional_id: profissionalId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select(SELECT_COM_RELACOES)
      .single()
    if (error) throw error

    const registro = data as Distribuicao
    const antigo = anterior as Distribuicao
    await registrarAuditoria({
      registro_codigo: registro.identificador ?? null,
      entidade: ENTIDADE_AUDITORIA,
      acao: 'Edição',
      descricao: `Distribuição ${registro.identificador ?? ''} editada`,
      usuario_id: usuario.id,
      usuario_nome: usuario.nome,
      usuario_email: usuario.email,
      detalhes: {
        valoresAntigos: {
          ano_letivo: antigo?.ano_letivo ?? null,
          vaga: detalheVaga(antigo?.vagas),
          profissional: antigo?.profissionais?.nome ?? null,
        },
        valoresNovos: {
          ano_letivo: anoLetivo,
          vaga: detalheVaga(registro.vagas),
          profissional: registro.profissionais?.nome ?? null,
        },
      },
    })
    return registro
  }

  // Criação: o identificador (DIS-XXXX) é gerado por trigger no banco
  const { data, error } = await (supabase as any)
    .from('distribuicao')
    .insert({ ano_letivo: anoLetivo, vaga_id: vagaId, profissional_id: profissionalId })
    .select(SELECT_COM_RELACOES)
    .single()
  if (error) throw error

  const registro = data as Distribuicao
  await registrarAuditoria({
    registro_codigo: registro.identificador ?? null,
    entidade: ENTIDADE_AUDITORIA,
    acao: 'Criação',
    descricao: `Distribuição ${registro.identificador ?? ''} criada`,
    usuario_id: usuario.id,
    usuario_nome: usuario.nome,
    usuario_email: usuario.email,
    detalhes: {
      valoresAntigos: null,
      valoresNovos: {
        ano_letivo: anoLetivo,
        vaga: detalheVaga(registro.vagas),
        profissional: registro.profissionais?.nome ?? null,
      },
    },
  })
  return registro
}

export async function deleteDistribuicao(id: string): Promise<void> {
  const { data: anterior, error: erroAnterior } = await (supabase as any)
    .from('distribuicao')
    .select(SELECT_COM_RELACOES)
    .eq('id', id)
    .single()
  if (erroAnterior) throw erroAnterior

  const { error } = await (supabase as any).from('distribuicao').delete().eq('id', id)
  if (error) throw error

  const usuario = await getUsuarioAtualParaAuditoria()
  const registro = anterior as Distribuicao
  await registrarAuditoria({
    registro_codigo: registro?.identificador ?? null,
    entidade: ENTIDADE_AUDITORIA,
    acao: 'Exclusão',
    descricao: `Distribuição ${registro?.identificador ?? ''} excluída`,
    usuario_id: usuario.id,
    usuario_nome: usuario.nome,
    usuario_email: usuario.email,
    detalhes: {
      valoresAntigos: {
        ano_letivo: registro?.ano_letivo ?? null,
        vaga: detalheVaga(registro?.vagas),
        profissional: registro?.profissionais?.nome ?? null,
      },
      valoresNovos: null,
    },
  })
}
