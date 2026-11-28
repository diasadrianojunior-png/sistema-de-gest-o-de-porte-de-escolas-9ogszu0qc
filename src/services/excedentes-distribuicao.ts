import { supabase } from '@/lib/supabase/client'
import { getUsuarioAtualParaAuditoria, registrarAuditoria } from './auditoria'

export interface ExcedenteDistribuicao {
  id: string
  identificador: string
  ano_letivo: number
  profissional_id: string
  created_at: string
  updated_at: string
  profissionais?: { nome: string; codigo: string | null } | null
}

export interface ProfissionalOpcaoExcedente {
  id: string
  codigo: string | null
  nome: string
}

export interface SalvarExcedenteInput {
  id?: string
  ano_letivo: number | null
  profissional_id: string | null
}

const ENTIDADE_AUDITORIA = 'Excedentes da Distribuição'

function validar(input: SalvarExcedenteInput): string | null {
  if (
    input.ano_letivo === null ||
    input.ano_letivo === undefined ||
    Number.isNaN(input.ano_letivo)
  ) {
    return 'Informe o Ano Letivo.'
  }
  if (!input.profissional_id) {
    return 'Informe o Profissional.'
  }
  return null
}

export async function getExcedentesDistribuicao(): Promise<ExcedenteDistribuicao[]> {
  const { data, error } = await (supabase as any)
    .from('excedentes_distribuicao')
    .select('*, profissionais(nome, codigo)')
    .order('ano_letivo', { ascending: false })
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as ExcedenteDistribuicao[]
}

export async function getProfissionaisParaExcedentes(): Promise<ProfissionalOpcaoExcedente[]> {
  const { data, error } = await (supabase as any)
    .from('profissionais')
    .select('id, codigo, nome')
    .eq('ativo', true)
    .order('nome', { ascending: true })
  if (error) throw error
  return (data ?? []) as ProfissionalOpcaoExcedente[]
}

/** Mesmo Profissional no mesmo Ano Letivo não pode se repetir (chave: Ano Letivo + Profissional). */
async function validarDuplicidade(
  anoLetivo: number,
  profissionalId: string,
  idEdicao?: string,
): Promise<string | null> {
  let query = (supabase as any)
    .from('excedentes_distribuicao')
    .select('id')
    .eq('ano_letivo', anoLetivo)
    .eq('profissional_id', profissionalId)
  if (idEdicao) query = query.neq('id', idEdicao)
  const { data, error } = await query.limit(1)
  if (error) throw error
  if (data && data.length > 0) {
    return 'Este Profissional já possui Excedente da Distribuição cadastrado neste Ano Letivo. Escolha outro Profissional ou outro Ano Letivo.'
  }
  return null
}

export async function salvarExcedenteDistribuicao(
  input: SalvarExcedenteInput,
): Promise<ExcedenteDistribuicao> {
  const erro = validar(input)
  if (erro) throw new Error(erro)

  const anoLetivo = Number(input.ano_letivo)
  const profissionalId = String(input.profissional_id)

  const erroDuplicidade = await validarDuplicidade(anoLetivo, profissionalId, input.id)
  if (erroDuplicidade) throw new Error(erroDuplicidade)

  const usuario = await getUsuarioAtualParaAuditoria()

  if (input.id) {
    const { data: anterior, error: erroAnterior } = await (supabase as any)
      .from('excedentes_distribuicao')
      .select('*, profissionais(nome, codigo)')
      .eq('id', input.id)
      .single()
    if (erroAnterior) throw erroAnterior

    const { data, error } = await (supabase as any)
      .from('excedentes_distribuicao')
      .update({
        ano_letivo: anoLetivo,
        profissional_id: profissionalId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.id)
      .select('*, profissionais(nome, codigo)')
      .single()
    if (error) throw error

    const registro = data as ExcedenteDistribuicao
    const antigo = anterior as ExcedenteDistribuicao
    await registrarAuditoria({
      registro_codigo: registro.identificador ?? null,
      entidade: ENTIDADE_AUDITORIA,
      acao: 'Edição',
      descricao: `Excedente da Distribuição ${registro.identificador ?? ''} editado`,
      usuario_id: usuario.id,
      usuario_nome: usuario.nome,
      usuario_email: usuario.email,
      detalhes: {
        valoresAntigos: {
          ano_letivo: antigo?.ano_letivo ?? null,
          profissional: antigo?.profissionais?.nome ?? null,
        },
        valoresNovos: {
          ano_letivo: anoLetivo,
          profissional: registro.profissionais?.nome ?? null,
        },
      },
    })
    return registro
  }

  // Criação: o identificador (EXC-XXXX) é gerado por trigger no banco
  const { data, error } = await (supabase as any)
    .from('excedentes_distribuicao')
    .insert({ ano_letivo: anoLetivo, profissional_id: profissionalId })
    .select('*, profissionais(nome, codigo)')
    .single()
  if (error) throw error

  const registro = data as ExcedenteDistribuicao
  await registrarAuditoria({
    registro_codigo: registro.identificador ?? null,
    entidade: ENTIDADE_AUDITORIA,
    acao: 'Criação',
    descricao: `Excedente da Distribuição ${registro.identificador ?? ''} criado`,
    usuario_id: usuario.id,
    usuario_nome: usuario.nome,
    usuario_email: usuario.email,
    detalhes: {
      valoresAntigos: null,
      valoresNovos: {
        ano_letivo: anoLetivo,
        profissional: registro.profissionais?.nome ?? null,
      },
    },
  })
  return registro
}

export async function deleteExcedenteDistribuicao(id: string): Promise<void> {
  const { data: anterior, error: erroAnterior } = await (supabase as any)
    .from('excedentes_distribuicao')
    .select('*, profissionais(nome, codigo)')
    .eq('id', id)
    .single()
  if (erroAnterior) throw erroAnterior

  const { error } = await (supabase as any).from('excedentes_distribuicao').delete().eq('id', id)
  if (error) throw error

  const usuario = await getUsuarioAtualParaAuditoria()
  const registro = anterior as ExcedenteDistribuicao
  await registrarAuditoria({
    registro_codigo: registro?.identificador ?? null,
    entidade: ENTIDADE_AUDITORIA,
    acao: 'Exclusão',
    descricao: `Excedente da Distribuição ${registro?.identificador ?? ''} excluído`,
    usuario_id: usuario.id,
    usuario_nome: usuario.nome,
    usuario_email: usuario.email,
    detalhes: {
      valoresAntigos: {
        ano_letivo: registro?.ano_letivo ?? null,
        profissional: registro?.profissionais?.nome ?? null,
      },
      valoresNovos: null,
    },
  })
}
