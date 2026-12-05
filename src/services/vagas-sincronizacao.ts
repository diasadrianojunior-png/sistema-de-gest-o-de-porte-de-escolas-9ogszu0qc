/**
 * Sincronização vaga → profissional (sentido vaga → profissional_vagas).
 *
 * Espelha a lógica já existente em salvarProfissional (src/services/profissionais.ts),
 * que, ao salvar o profissional, grava/atualiza o vínculo em `profissional_vagas` e
 * atualiza a vaga (status OCUPADA, ocupante, cargo, auditoria "Substituição de Vínculo").
 *
 * REGRA DE NEGÓCIO DEFINIDA PELO USUÁRIO: só o OCUPANTE da vaga gera vínculo em
 * `profissional_vagas`; o titular (profissional_titular_id / servidor_id) é apenas
 * referência e NÃO gera vínculo.
 *
 * Importante: NÃO chama salvarProfissional (evita loop de atualização entre os dois
 * caminhos) — grava diretamente em `profissional_vagas` e atualiza a vaga.
 */
import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria } from '@/services/auditoria'
import { isUuidValido } from '@/services/vagas'

const db = supabase as any

export interface OcupanteVagaInfo {
  id: string
  nome: string
  codigo: string | null
  ativo: boolean
}

/**
 * Valida o profissional ocupante informado para a vaga:
 * - precisa existir em `profissionais` (recusa com mensagem amigável caso contrário);
 * - precisa estar ativo (recusa ocupante inativo — nunca grava vínculo pendente).
 * Retorna os dados do ocupante ou lança erro de validação.
 */
export async function validarOcupanteVaga(
  profissionalOcupanteId: string | null | undefined,
): Promise<OcupanteVagaInfo | null> {
  if (!profissionalOcupanteId) return null
  if (!isUuidValido(profissionalOcupanteId)) {
    throw new Error('Profissional Ocupante inválido: o identificador informado não é válido.')
  }
  const { data, error } = await db
    .from('profissionais')
    .select('id, nome, codigo, ativo')
    .eq('id', profissionalOcupanteId)
    .maybeSingle()
  if (error) {
    console.error('Erro ao validar Profissional Ocupante:', error)
    throw new Error('Não foi possível confirmar o Profissional Ocupante informado.')
  }
  if (!data) {
    throw new Error(
      'Profissional Ocupante não encontrado: o profissional informado não existe no cadastro. Verifique a seleção e tente novamente — a vaga não foi gravada.',
    )
  }
  if (data.ativo === false) {
    throw new Error(
      `Profissional Ocupante inativo: o profissional "${data.nome}" está inativo no cadastro. A vaga não pode ser gravada com um ocupante inativo.`,
    )
  }
  return data as OcupanteVagaInfo
}

export interface SincronizarVinculoOcupanteParams {
  /** ID da vaga gravada */
  vagaId: string
  /** Ocupante validado (dados de validarOcupanteVaga) — null quando a vaga ficou sem ocupante */
  ocupante: OcupanteVagaInfo | null
  /** Ocupante anterior da vaga (antes da gravação), quando trocado */
  ocupanteAnteriorId?: string | null
  /** Nome/código do ocupante anterior, para auditoria */
  ocupanteAnteriorNome?: string | null
  ocupanteAnteriorCodigo?: string | null
  /** Cargo da vaga (cargo_id da tabela vaga) gravado no vínculo */
  cargoId?: string | null
  /** Ocupante também é titular da vaga? (profissional_titular_id/servidor_id definem o titular) */
  titular: boolean
  /** Código/função da vaga para textos de auditoria */
  vagaCodigo?: string | null
  vagaFuncao?: string | null
  /** Tipo da vaga (Cargo/Função) para auditoria */
  vagaTipoVinculo?: string | null
}

/**
 * Grava/atualiza o vínculo em `profissional_vagas` para o ocupante da vaga
 * (respeitando o UNIQUE uq_profissional_vaga — atualiza em vez de duplicar),
 * removendo o vínculo do ocupante anterior quando a vaga troca de ocupante.
 * Registra auditoria "Substituição de Vínculo" no padrão de salvarProfissional
 * (registro_codigo, nunca entidade_id) para ambos os profissionais.
 */
export async function sincronizarVinculoOcupanteVaga(
  params: SincronizarVinculoOcupanteParams,
): Promise<void> {
  const {
    vagaId,
    ocupante,
    ocupanteAnteriorId,
    ocupanteAnteriorNome,
    ocupanteAnteriorCodigo,
    cargoId,
    titular,
    vagaCodigo,
    vagaFuncao,
    vagaTipoVinculo,
  } = params

  const rotuloVaga = vagaCodigo || vagaFuncao || vagaId
  const agora = new Date().toISOString()

  // 1. Ocupante trocado: remover o vínculo do anterior em profissional_vagas
  if (ocupanteAnteriorId && ocupanteAnteriorId !== ocupante?.id) {
    const { error: errDel } = await db
      .from('profissional_vagas')
      .delete()
      .eq('profissional_id', ocupanteAnteriorId)
      .eq('vaga_id', vagaId)
    if (errDel) {
      console.error(
        `Erro ao remover vínculo anterior da vaga ${vagaId} do profissional ${ocupanteAnteriorId}:`,
        errDel,
      )
      throw new Error(
        `Falha ao remover o vínculo anterior do profissional "${ocupanteAnteriorNome || 'Ocupante anterior'}" com a vaga "${rotuloVaga}".`,
      )
    }
    // Auditoria "Substituição de Vínculo" para o profissional que PERDEU o vínculo
    await registrarAuditoria({
      entidade: 'Profissionais',
      acao: 'Substituição de Vínculo',
      registro_codigo: ocupanteAnteriorCodigo || null,
      descricao: `Vínculo com a vaga "${rotuloVaga}" removido do profissional "${ocupanteAnteriorNome || 'Ocupante anterior'}" (${ocupanteAnteriorCodigo || 'sem código'}), que era o ocupante. A vaga foi transferida para "${ocupante?.nome || '—'}" (${ocupante?.codigo || 'sem código'}).`,
      detalhes: {
        tipo_evento: 'substituicao_ocupante_vaga',
        origem: 'edicao_vaga',
        vaga_id: vagaId,
        vaga_codigo: vagaCodigo || null,
        vaga_funcao: vagaFuncao || null,
        vaga_tipo: vagaTipoVinculo === 'CARGO' ? 'Cargo' : 'Função',
        profissional_anterior_id: ocupanteAnteriorId,
        profissional_anterior_nome: ocupanteAnteriorNome || null,
        profissional_anterior_codigo: ocupanteAnteriorCodigo || null,
        novo_profissional_id: ocupante?.id || null,
        novo_profissional_nome: ocupante?.nome || null,
        novo_profissional_codigo: ocupante?.codigo || null,
      },
    })
  }

  // 2. Ocupante definido: criar/atualizar o vínculo em profissional_vagas
  //    (UNIQUE uq_profissional_vaga -> atualiza em vez de duplicar)
  if (ocupante) {
    const { data: vinculoExistente } = await db
      .from('profissional_vagas')
      .select('id, titular, cargo_id')
      .eq('profissional_id', ocupante.id)
      .eq('vaga_id', vagaId)
      .maybeSingle()

    if (vinculoExistente?.id) {
      const { error: errUpd } = await db
        .from('profissional_vagas')
        .update({
          cargo_id: cargoId || null,
          titular,
          updated_at: agora,
        })
        .eq('id', vinculoExistente.id)
      if (errUpd) {
        console.error(
          `Erro ao atualizar vínculo da vaga ${vagaId} do profissional ${ocupante.id}:`,
          errUpd,
        )
        throw new Error(
          `Falha ao atualizar o vínculo do profissional "${ocupante.nome}" com a vaga "${rotuloVaga}".`,
        )
      }
    } else {
      const { error: errIns } = await db.from('profissional_vagas').insert({
        profissional_id: ocupante.id,
        vaga_id: vagaId,
        cargo_id: cargoId || null,
        titular,
      })
      if (errIns) {
        console.error(
          `Erro ao inserir vínculo da vaga ${vagaId} do profissional ${ocupante.id}:`,
          errIns,
        )
        throw new Error(
          `Falha ao gravar o vínculo do profissional "${ocupante.nome}" com a vaga "${rotuloVaga}".`,
        )
      }
    }

    // Auditoria da criação/renovação do vínculo do NOVO ocupante
    await registrarAuditoria({
      entidade: 'Profissionais',
      acao: 'Substituição de Vínculo',
      registro_codigo: ocupante.codigo || null,
      descricao: `Vínculo com a vaga "${rotuloVaga}" ${ocupanteAnteriorId && ocupanteAnteriorId !== ocupante.id ? 'transferido para' : 'criado para'} o profissional "${ocupante.nome}" (${ocupante.codigo || 'sem código'}), agora ocupante da vaga.`,
      detalhes: {
        tipo_evento: 'substituicao_ocupante_vaga',
        origem: 'edicao_vaga',
        vaga_id: vagaId,
        vaga_codigo: vagaCodigo || null,
        vaga_funcao: vagaFuncao || null,
        vaga_tipo: vagaTipoVinculo === 'CARGO' ? 'Cargo' : 'Função',
        titular,
        cargo_id: cargoId || null,
        profissional_anterior_id: ocupanteAnteriorId || null,
        profissional_anterior_nome: ocupanteAnteriorNome || null,
        profissional_anterior_codigo: ocupanteAnteriorCodigo || null,
        novo_profissional_id: ocupante.id,
        novo_profissional_nome: ocupante.nome,
        novo_profissional_codigo: ocupante.codigo || null,
      },
    })
  }
}

/**
 * Remove o vínculo do ocupante com a vaga em `profissional_vagas`
 * (usado por liberarVaga — sem vínculo órfão) e registra auditoria da remoção.
 */
export async function removerVinculoOcupanteVaga(
  vagaId: string,
  ocupanteId: string | null | undefined,
  contexto: {
    vagaCodigo?: string | null
    vagaFuncao?: string | null
    ocupanteNome?: string | null
    ocupanteCodigo?: string | null
  } = {},
): Promise<void> {
  if (!ocupanteId) return
  const rotuloVaga = contexto.vagaCodigo || contexto.vagaFuncao || vagaId

  const { error: errDel } = await db
    .from('profissional_vagas')
    .delete()
    .eq('profissional_id', ocupanteId)
    .eq('vaga_id', vagaId)
  if (errDel) {
    console.error(
      `Erro ao remover vínculo da vaga ${vagaId} do profissional ${ocupanteId}:`,
      errDel,
    )
    throw new Error('Falha ao remover o vínculo do ocupante com a vaga liberada.')
  }

  await registrarAuditoria({
    entidade: 'Profissionais',
    acao: 'Substituição de Vínculo',
    registro_codigo: contexto.ocupanteCodigo || null,
    descricao: `Vínculo com a vaga "${rotuloVaga}" removido do profissional "${contexto.ocupanteNome || 'Ocupante'}" (${contexto.ocupanteCodigo || 'sem código'}) — a vaga foi liberada e voltou ao status ABERTA.`,
    detalhes: {
      tipo_evento: 'liberacao_vinculo_vaga',
      origem: 'liberacao_vaga',
      vaga_id: vagaId,
      vaga_codigo: contexto.vagaCodigo || null,
      vaga_funcao: contexto.vagaFuncao || null,
      profissional_anterior_id: ocupanteId,
      profissional_anterior_nome: contexto.ocupanteNome || null,
      profissional_anterior_codigo: contexto.ocupanteCodigo || null,
    },
  })
}
