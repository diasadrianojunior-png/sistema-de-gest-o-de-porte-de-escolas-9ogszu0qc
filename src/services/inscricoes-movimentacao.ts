import { supabase } from '@/lib/supabase/client'
import { registrarAuditoria } from '@/services/auditoria'
import {
  CargoProfissionalInfo,
  getCargoDoProfissionalLogado,
} from '@/services/manifestacao-interesse'
import {
  EditalMovimentacao,
  FaseInscricaoMovimentacao,
  InscricaoMovimentacao,
} from '@/types/gestao-escolar'

/**
 * Inscrição para Processo de Movimentação (grupo Processamento).
 *
 * Banco (migração 20261202100000): tabela `inscricoes_movimentacao`
 * (identificador INS-XXXX gerado por trigger; unique (edital_id, user_id) —
 * um usuário só se inscreve UMA vez por edital).
 *
 * Editais abertos: a data atual do sistema deve estar dentro do intervalo da
 * fase de inscrição (Educação Especial OU Geral) do edital.
 *
 * Sincronização com o Profissional: ao CONFIRMAR a inscrição, o atributo
 * "Inscrição no Processo Seletivo" do profissional correspondente (card por
 * ano letivo, tabela profissional_ano_inscricoes) é marcado como SIM para o
 * Ano Letivo do edital; ao CANCELAR, volta a NÃO. A atualização é server-side
 * (RPC sincronizar_inscricao_profissional, migração 20261203100000) — o
 * profissional é localizado pelo e-mail do usuário logado, o mesmo vínculo do
 * Primeiro Acesso. Sem profissional correspondente, o aviso é registrado na
 * Auditoria e a inscrição NÃO falha.
 */

const db = supabase as any
const TABELA = 'inscricoes_movimentacao'
const NOME_BUCKET = 'editais-movimentacao'

export interface EditalAberto extends EditalMovimentacao {
  fase_atual: FaseInscricaoMovimentacao
}

/** Rótulo amigável da fase de inscrição. */
export function rotuloFase(fase: FaseInscricaoMovimentacao): string {
  return fase === 'educacao_especial' ? 'Inscrição — Educação Especial' : 'Inscrição Geral'
}

/** Data de hoje (sistema) no formato YYYY-MM-DD, comparável às datas do edital. */
function hojeISO(): string {
  const agora = new Date()
  const ano = agora.getFullYear()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/** Verifica se a data atual está dentro do intervalo [inicio, termino] da fase. */
function faseAbertaNoPeriodo(
  inicio: string | null | undefined,
  termino: string | null | undefined,
): boolean {
  if (!inicio || !termino) return false
  const hoje = hojeISO()
  return hoje >= inicio && hoje <= termino
}

/**
 * Lista SOMENTE os editais abertos segundo a data atual do sistema, marcando
 * em qual fase de inscrição cada um está (Educação Especial ou Geral).
 */
export async function listarEditaisAbertos(): Promise<EditalAberto[]> {
  const hoje = hojeISO()

  const { data, error } = await db
    .from('editais_movimentacao')
    .select(
      `id, identificador, ano_letivo, numero_edital,
       data_inicio_inscricao_educacao_especial, data_termino_inscricao_educacao_especial,
       data_inicio_inscricao_geral, data_termino_inscricao_geral,
       arquivo_nome, arquivo_path, arquivo_tamanho_bytes, created_at, updated_at`,
    )
    .lte('data_inicio_inscricao_educacao_especial', hoje)
    .gte('data_termino_inscricao_geral', hoje)
    .order('ano_letivo', { ascending: false })
    .order('identificador', { ascending: true })

  if (error) {
    console.error('Erro ao listar editais abertos:', error)
    throw error
  }

  const resultado: EditalAberto[] = []
  for (const row of ((data as any[]) || []) as EditalMovimentacao[]) {
    if (
      faseAbertaNoPeriodo(
        row.data_inicio_inscricao_educacao_especial,
        row.data_termino_inscricao_educacao_especial,
      )
    ) {
      resultado.push({ ...row, fase_atual: 'educacao_especial' })
      continue
    }
    if (faseAbertaNoPeriodo(row.data_inicio_inscricao_geral, row.data_termino_inscricao_geral)) {
      resultado.push({ ...row, fase_atual: 'geral' })
    }
  }
  return resultado
}

/** Motivo da lista vazia de editais para o candidato. */
export type MotivoListaVaziaEditais =
  | 'sem_cargo' // profissional não localizado ou sem cargo em profissional_vagas
  | 'sem_edital_compativel' // cargo identificado, mas nenhum edital aberto contempla o cargo
  | 'sem_edital_aberto' // nenhum edital aberto hoje (independente de cargo)

/**
 * Resultado da listagem de editais abertos do candidato, com o motivo da
 * lista vazia (para exibir o aviso amigável correto no passo 1).
 */
export interface ListaEditaisCandidato {
  editais: EditalAberto[]
  cargo: CargoProfissionalInfo | null
  motivoListaVazia: MotivoListaVaziaEditais | null
}

/**
 * Lista os editais abertos para o CANDIDATO logado: somente editais cujos
 * "Cargo(s) do Edital" (editais_movimentacao_cargos) incluem o cargo do
 * profissional vinculado ao usuário (vínculo por e-mail, cargo via
 * profissional_vagas — reutilizado da Manifestação de Interesse).
 *
 * - Sem cargo identificado -> lista vazia com motivo 'sem_cargo' (aviso amigável).
 * - Sem edital compatível  -> lista vazia com motivo 'sem_edital_compativel'.
 * - Nenhum edital aberto hoje (independente de cargo) -> 'sem_edital_aberto'.
 */
export async function listarEditaisAbertosDoCandidato(): Promise<ListaEditaisCandidato> {
  const abertosHoje = await listarEditaisAbertos()

  let cargo: CargoProfissionalInfo | null = null
  try {
    cargo = await getCargoDoProfissionalLogado()
  } catch {
    cargo = null
  }

  if (!cargo) {
    return { editais: [], cargo: null, motivoListaVazia: 'sem_cargo' }
  }

  // Cargo(s) de todos os editais abertos — filtra pelos que incluem o cargo.
  const ids = abertosHoje.map((e) => e.id)
  if (ids.length === 0) {
    return { editais: [], cargo, motivoListaVazia: 'sem_edital_aberto' }
  }

  const { data: vinculos, error } = await db
    .from('editais_movimentacao_cargos')
    .select('edital_id')
    .in('edital_id', ids)
    .eq('cargo_id', cargo.cargo_id)

  if (error) {
    console.error('Erro ao verificar cargos dos editais abertos:', error)
    throw error
  }

  const editaisPermitidos = new Set(
    ((vinculos ?? []) as { edital_id: string }[]).map((v) => v.edital_id),
  )
  const editais = abertosHoje.filter((e) => editaisPermitidos.has(e.id))

  return {
    editais,
    cargo,
    motivoListaVazia: editais.length === 0 ? 'sem_edital_compativel' : null,
  }
}

/** Resultado da sincronização do atributo no Profissional. */
export interface SincronizacaoProfissionalResultado {
  sincronizado: boolean
  profissional_codigo: string | null
  profissional_nome: string | null
  /** Motivo quando sincronizado = false: sem profissional correspondente ou falha na chamada. */
  motivo: 'profissional_nao_encontrado' | 'erro_chamada' | null
}

/**
 * Sincroniza o atributo "Inscrição no Processo Seletivo" do Profissional
 * correspondente ao usuário logado, para o Ano Letivo informado:
 *  - inscrito = true  ao CONFIRMAR a inscrição (marca o atributo como SIM);
 *  - inscrito = false ao CANCELAR a inscrição (retira o atributo).
 *
 * O RPC (SECURITY DEFINER) deriva o usuário de auth.uid() — o JWT vai
 * automaticamente na chamada do client — e localiza o profissional pelo
 * e-mail (auth.users / usuarios_sistema x profissionais.email_profissional).
 * Nunca lança erro: se não houver profissional correspondente (ou falha de
 * chamada), devolve null e o chamador registra o aviso na Auditoria — a
 * inscrição em si NÃO é afetada.
 */
async function sincronizarInscricaoProfissional(
  anoLetivo: number,
  inscrito: boolean,
): Promise<SincronizacaoProfissionalResultado | null> {
  try {
    const { data, error } = await db.rpc('sincronizar_inscricao_profissional', {
      p_ano_letivo: anoLetivo,
      p_inscrito: inscrito,
    })

    if (error) {
      console.warn('Aviso: falha ao sincronizar inscrição no Profissional:', error)
      return {
        sincronizado: false,
        profissional_codigo: null,
        profissional_nome: null,
        motivo: 'erro_chamada',
      }
    }

    const linha = Array.isArray(data) ? data[0] : data
    if (!linha || !linha.sincronizado) {
      return {
        sincronizado: false,
        profissional_codigo: null,
        profissional_nome: null,
        motivo: 'profissional_nao_encontrado',
      }
    }

    return {
      sincronizado: true,
      profissional_codigo: linha.profissional_codigo ?? null,
      profissional_nome: linha.profissional_nome ?? null,
      motivo: null,
    }
  } catch (e) {
    console.warn('Aviso: exceção ao sincronizar inscrição no Profissional:', e)
    return {
      sincronizado: false,
      profissional_codigo: null,
      profissional_nome: null,
      motivo: 'erro_chamada',
    }
  }
}

/**
 * Registra na Auditoria a atualização (ou a impossibilidade) do atributo
 * "Inscrição no Processo Seletivo" do Profissional:
 *  - Atualizado  -> entidade "Profissionais", ação Edição, código PRO-XXXX;
 *  - Sem correspondente -> entidade "Inscrição para Processo de Movimentação",
 *    com aviso — a inscrição não é bloqueada nem desfeita.
 */
async function registrarAuditoriaSincronizacao(
  resultado: SincronizacaoProfissionalResultado | null,
  contexto: {
    inscrito: boolean
    acaoFluxo: 'confirmação' | 'cancelamento'
    identificador: string
    editalIdentificador: string
    anoLetivo: number
  },
): Promise<void> {
  const { inscrito, acaoFluxo, identificador, editalIdentificador, anoLetivo } = contexto
  const rotuloValor = inscrito ? 'SIM (inscrito)' : 'NÃO (não inscrito)'

  try {
    if (resultado?.sincronizado && resultado.profissional_codigo) {
      await registrarAuditoria({
        entidade: 'Profissionais',
        acao: 'Edição',
        registro_codigo: resultado.profissional_codigo,
        descricao:
          `Atributo "Inscrição no Processo Seletivo" (Ano Letivo ${anoLetivo}) atualizado para ` +
          `${rotuloValor} no Profissional ${resultado.profissional_codigo}` +
          `${resultado.profissional_nome ? ` (${resultado.profissional_nome})` : ''} em decorrência ` +
          `da ${acaoFluxo} da inscrição ${identificador} no edital ${editalIdentificador}.`,
        detalhes: {
          tipo_evento: 'sincronizacao_inscricao_profissional',
          atributo: 'Inscrição no Processo Seletivo',
          ano_letivo: anoLetivo,
          valor_novo: inscrito,
          profissional_codigo: resultado.profissional_codigo,
          profissional_nome: resultado.profissional_nome,
          inscricao_identificador: identificador,
          edital_identificador: editalIdentificador,
          origem_fluxo: acaoFluxo,
        },
      })
    } else {
      const motivo = resultado?.motivo || 'profissional_nao_encontrado'
      const descricaoMotivo =
        motivo === 'erro_chamada'
          ? `a chamada ao servidor de sincronização FALHOU — o atributo "Inscrição no Processo ` +
            `Seletivo" do Profissional não foi atualizado (verifique os logs do sistema).`
          : `NÃO foi encontrado Profissional correspondente ao usuário logado (vínculo pelo ` +
            `e-mail cadastrado) — o atributo "Inscrição no Processo Seletivo" do Profissional ` +
            `não foi atualizado.`
      await registrarAuditoria({
        entidade: 'Inscrição para Processo de Movimentação',
        acao: 'Edição',
        registro_codigo: identificador,
        descricao:
          `Na ${acaoFluxo} da inscrição ${identificador} no edital ${editalIdentificador} ` +
          `(Ano Letivo ${anoLetivo}), ${descricaoMotivo} A inscrição não foi afetada.`,
        detalhes: {
          tipo_evento: 'sincronizacao_inscricao_profissional',
          atributo: 'Inscrição no Processo Seletivo',
          sincronizado: false,
          motivo,
          ano_letivo: anoLetivo,
          valor_desejado: inscrito,
          inscricao_identificador: identificador,
          edital_identificador: editalIdentificador,
          origem_fluxo: acaoFluxo,
        },
      })
    }
  } catch (e) {
    console.warn('Aviso: falha ao registrar auditoria da sincronização com o Profissional:', e)
  }
}

/** Inscrições do usuário logado (para bloquear duplicidade com mensagem amigável). */
export async function listarMinhasInscricoes(): Promise<InscricaoMovimentacao[]> {
  const { data: userData, error: erroUser } = await db.auth.getUser()
  if (erroUser || !userData?.user) return []

  const { data, error } = await db
    .from(TABELA)
    .select(
      `id, identificador, edital_id, user_id, fase, concordou_termos, created_at,
       editais_movimentacao(identificador, numero_edital, ano_letivo)`,
    )
    .eq('user_id', userData.user.id)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Erro ao listar inscrições do usuário:', error)
    throw error
  }

  return ((data as any[]) || []).map((row) => ({
    id: row.id,
    identificador: row.identificador,
    edital_id: row.edital_id,
    user_id: row.user_id,
    fase: row.fase as FaseInscricaoMovimentacao,
    concordou_termos: row.concordou_termos,
    created_at: row.created_at,
    edital: row.editais_movimentacao
      ? ({
          id: row.edital_id,
          identificador: row.editais_movimentacao.identificador,
          numero_edital: row.editais_movimentacao.numero_edital,
          ano_letivo: row.editais_movimentacao.ano_letivo,
        } as EditalMovimentacao)
      : null,
  }))
}

/**
 * Salva a inscrição do usuário logado no edital aberto escolhido.
 *
 * Proteção SERVER-SIDE: a gravação é feita pela RPC public.inscrever_em_edital
 * (SECURITY DEFINER), que valida — no servidor, sem depender do frontend —
 * edital aberto na data atual, cargo do candidato presente nos "Cargo(s) do
 * Edital" (editais_movimentacao_cargos), duplicidade e profissional/cargo
 * identificáveis, e só então insere. O salvamento client-side direto na tabela
 * foi removido: mesmo contornando a tela, a inserção é recusada pelo servidor.
 * Antes da RPC, uma validação equivalente no cliente (cargo x cargo(s) do
 * edital) devolve o erro amigável sem round-trip desnecessário.
 *
 * Após gravar, sincroniza o atributo "Inscrição no Processo Seletivo" no
 * Profissional correspondente (inscrito = Sim no ano letivo do edital) e
 * registra a atualização na Auditoria — sem falhar a inscrição.
 */
export async function salvarInscricao(input: {
  edital: EditalAberto
  fase: FaseInscricaoMovimentacao
}): Promise<{ id: string; identificador: string }> {
  const { data: userData, error: erroUser } = await db.auth.getUser()
  if (erroUser || !userData?.user) {
    throw new Error('Sessão expirada. Faça login novamente para se inscrever.')
  }

  // Revalida contra o banco: o edital ainda está na fase indicada hoje?
  const abertos = await listarEditaisAbertos()
  const editalAtual = abertos.find((e) => e.id === input.edital.id)
  if (!editalAtual || editalAtual.fase_atual !== input.fase) {
    throw new Error(
      'Este edital não está mais com inscrições abertas na fase indicada. Recarregue a página e verifique as opções.',
    )
  }

  // Duplicidade com mensagem amigável (unique edital_id + user_id no banco)
  const { data: existente, error: erroBusca } = await db
    .from(TABELA)
    .select('id, identificador')
    .eq('edital_id', input.edital.id)
    .eq('user_id', userData.user.id)
    .maybeSingle()
  if (erroBusca) {
    console.error('Erro ao verificar inscrição existente:', erroBusca)
    throw new Error('Não foi possível verificar sua inscrição. Tente novamente.')
  }
  if (existente) {
    throw new Error(
      `Você já está inscrito neste edital (inscrição ${existente.identificador}). ` +
        'Não é possível se inscrever mais de uma vez no mesmo edital.',
    )
  }

  // Validação client-side (candidato x Cargo(s) do Edital), antes da RPC.
  let cargo: CargoProfissionalInfo | null = null
  try {
    cargo = await getCargoDoProfissionalLogado()
  } catch {
    cargo = null
  }
  if (!cargo?.cargo_id) {
    const mensagem =
      'Não foi possível identificar o seu Cargo. Sem o cargo do seu cadastro, não é possível ' +
      'verificar a compatibilidade com o edital. Procure a administração do sistema.'
    await registrarRecusaCargoIncompativel(input.edital, 'sem_cargo', mensagem)
    throw new Error(mensagem)
  }
  const { data: vinculoCargo, error: erroVinculo } = await db
    .from('editais_movimentacao_cargos')
    .select('edital_id')
    .eq('edital_id', input.edital.id)
    .eq('cargo_id', cargo.cargo_id)
    .maybeSingle()
  if (erroVinculo) {
    console.error('Erro ao verificar cargo do edital:', erroVinculo)
    throw new Error(
      'Não foi possível validar a compatibilidade do seu cargo com o edital. Tente novamente.',
    )
  }
  if (!vinculoCargo) {
    const mensagem =
      'Este edital não contempla o seu Cargo. Você só pode se inscrever em editais que incluem ' +
      'o cargo do seu cadastro na lista "Cargo(s) do Edital".'
    await registrarRecusaCargoIncompativel(input.edital, 'cargo_incompativel', mensagem)
    throw new Error(mensagem)
  }

  // Gravação SERVER-SIDE: RPC valida (edital aberto, cargo do candidato nos
  // Cargo(s) do Edital, duplicidade, profissional/cargo identificáveis) e insere.
  const { data: rpcData, error: erroRpc } = await db.rpc('inscrever_em_edital', {
    p_edital_id: input.edital.id,
    p_fase: input.fase,
  })

  const linhaRpc = Array.isArray(rpcData) ? rpcData[0] : rpcData
  if (erroRpc) {
    console.error('Erro na RPC inscrever_em_edital:', erroRpc)
    throw new Error(erroRpc.message || 'Não foi possível salvar sua inscrição. Tente novamente.')
  }
  if (!linhaRpc?.sucesso) {
    const mensagem = linhaRpc?.erro || 'Não foi possível salvar sua inscrição. Tente novamente.'
    // Recusa server-side: quando o motivo é cargo, registra na Auditoria.
    if (cargo && /cargo/i.test(mensagem)) {
      await registrarRecusaCargoIncompativel(input.edital, 'cargo_incompativel_servidor', mensagem)
    }
    throw new Error(mensagem)
  }

  const novaId = (linhaRpc.inscricao_id as string) ?? ''
  const novoIdentificador = (linhaRpc.identificador as string) ?? ''

  await registrarAuditoria({
    entidade: 'Inscrição para Processo de Movimentação',
    acao: 'Criação',
    registro_codigo: novoIdentificador,
    descricao:
      `Inscrição realizada no edital ${input.edital.identificador} ` +
      `(Edital nº ${input.edital.numero_edital}, Ano Letivo ${input.edital.ano_letivo}) — ` +
      `fase ${rotuloFase(input.fase)}, com concordância com os termos do edital.`,
    detalhes: {
      tipo_evento: 'inscricao_movimentacao',
      inscricao_id: novaId,
      identificador: novoIdentificador,
      edital_id: input.edital.id,
      edital_identificador: input.edital.identificador,
      numero_edital: input.edital.numero_edital,
      ano_letivo: input.edital.ano_letivo,
      fase: input.fase,
      concordou_termos: true,
      cargo_id: cargo.cargo_id,
      cargo_nome: cargo.cargo_nome,
    },
  })

  // Sincroniza o atributo "Inscrição no Processo Seletivo" do Profissional
  // correspondente (marca como SIM para o Ano Letivo do edital). Falha ou
  // ausência de profissional correspondente NÃO desfaz nem bloqueia a inscrição.
  const sincronizacao = await sincronizarInscricaoProfissional(input.edital.ano_letivo, true)
  await registrarAuditoriaSincronizacao(sincronizacao, {
    inscrito: true,
    acaoFluxo: 'confirmação',
    identificador: novoIdentificador,
    editalIdentificador: input.edital.identificador,
    anoLetivo: input.edital.ano_letivo,
  })

  return { id: novaId, identificador: novoIdentificador }
}

/**
 * Registra na Auditoria a RECUSA de uma inscrição por cargo incompatível
 * (ou sem cargo identificável) — entidade "Inscrição para Processo de
 * Movimentação", ação "Recusa de Inscrição". Nunca lança: falha de auditoria
 * não altera o comportamento da recusa.
 */
async function registrarRecusaCargoIncompativel(
  edital: EditalAberto,
  motivo: string,
  mensagem: string,
): Promise<void> {
  try {
    await registrarAuditoria({
      entidade: 'Inscrição para Processo de Movimentação',
      acao: 'Recusa de Inscrição',
      descricao:
        `Inscrição RECUSADA no edital ${edital.identificador} ` +
        `(Edital nº ${edital.numero_edital}, Ano Letivo ${edital.ano_letivo}): o edital não ` +
        `contempla o Cargo do candidato — somente editais com o cargo do candidato na lista ` +
        `"Cargo(s) do Edital" aceitam inscrição. Motivo registrado: ${motivo}.`,
      detalhes: {
        tipo_evento: 'inscricao_movimentacao_recusa_cargo',
        motivo,
        edital_id: edital.id,
        edital_identificador: edital.identificador,
        numero_edital: edital.numero_edital,
        ano_letivo: edital.ano_letivo,
        mensagem_exibida: mensagem,
      },
    })
  } catch (e) {
    console.warn('Aviso: falha ao registrar auditoria da recusa por cargo incompatível:', e)
  }
}

/**
 * Cancela a inscrição do PRÓPRIO usuário logado em um edital.
 *
 * Segurança: o DELETE é sempre filtrado por id da inscrição E user_id do
 * usuário autenticado — nunca exclui inscrição de outro usuário. Se a
 * inscrição já não existir mais (ou não pertencer ao usuário), nada é
 * excluído e um erro amigável é lançado.
 */
export async function cancelarInscricao(input: {
  inscricao: InscricaoMovimentacao
  edital: EditalAberto
}): Promise<void> {
  const { data: userData, error: erroUser } = await db.auth.getUser()
  if (erroUser || !userData?.user) {
    throw new Error('Sessão expirada. Faça login novamente para cancelar sua inscrição.')
  }

  const { data, error } = await db
    .from(TABELA)
    .delete()
    .eq('id', input.inscricao.id)
    .eq('user_id', userData.user.id)
    .select('id, identificador')

  if (error) {
    console.error('Erro ao cancelar inscrição:', error)
    throw new Error(error.message || 'Não foi possível cancelar sua inscrição. Tente novamente.')
  }

  if (!data || data.length === 0) {
    throw new Error(
      'Esta inscrição não foi encontrada para o seu usuário. ' +
        'Ela pode já ter sido cancelada — recarregue a página.',
    )
  }

  await registrarAuditoria({
    entidade: 'Inscrição para Processo de Movimentação',
    acao: 'Cancelamento',
    registro_codigo: input.inscricao.identificador,
    descricao:
      `Inscrição ${input.inscricao.identificador} CANCELADA pelo próprio usuário no edital ` +
      `${input.edital.identificador} (Edital nº ${input.edital.numero_edital}, ` +
      `Ano Letivo ${input.edital.ano_letivo}) — fase ${rotuloFase(input.edital.fase_atual)}.`,
    detalhes: {
      tipo_evento: 'inscricao_movimentacao',
      acao: 'cancelamento_inscricao',
      inscricao_id: input.inscricao.id,
      identificador: input.inscricao.identificador,
      edital_id: input.edital.id,
      edital_identificador: input.edital.identificador,
      numero_edital: input.edital.numero_edital,
      ano_letivo: input.edital.ano_letivo,
      fase: input.edital.fase_atual,
    },
  })

  // Sincroniza o atributo "Inscrição no Processo Seletivo" do Profissional
  // correspondente (retira o atributo — NÃO — para o Ano Letivo do edital).
  // Falha ou ausência de profissional correspondente NÃO desfaz o cancelamento.
  const sincronizacao = await sincronizarInscricaoProfissional(input.edital.ano_letivo, false)
  await registrarAuditoriaSincronizacao(sincronizacao, {
    inscrito: false,
    acaoFluxo: 'cancelamento',
    identificador: input.inscricao.identificador,
    editalIdentificador: input.edital.identificador,
    anoLetivo: input.edital.ano_letivo,
  })
}

export interface ResultadoEnvioEmail {
  sucesso: boolean
  mensagem: string
}

/**
 * Dispara o e-mail de confirmação OU de cancelamento da inscrição pela edge
 * function `enviar-email` (campo `acao` do payload: 'confirmacao' ou
 * 'cancelamento' — o padrão, quando ausente, é confirmação).
 *
 * A edge function exige o JWT do usuário logado, envia SOMENTE para o e-mail do
 * próprio usuário autenticado (nunca um destinatário vindo do payload) e usa a
 * conta SMTP ativa do módulo Contas de E-mail. Se falhar (ou não haver conta
 * ativa), retorna { sucesso: false } com mensagem amigável — a inscrição já foi
 * salva/cancelada e NÃO é afetada.
 */
export async function enviarEmailConfirmacaoInscricao(
  payload: {
    identificador: string
    edital_identificador: string
    numero_edital: string
    ano_letivo: string | number
    fase: string
  },
  acao: 'confirmacao' | 'cancelamento' = 'confirmacao',
): Promise<ResultadoEnvioEmail> {
  const rotuloAcao = acao === 'cancelamento' ? 'cancelamento' : 'confirmação'
  try {
    const { data: sessao, error: erroSessao } = await db.auth.getSession()
    const token = sessao?.session?.access_token
    if (erroSessao || !token) {
      return {
        sucesso: false,
        mensagem:
          `Inscrição ${acao === 'cancelamento' ? 'cancelada' : 'confirmada'}! Porém o e-mail de ` +
          `${rotuloAcao} não pôde ser enviado (sessão expirada — faça login novamente).`,
      }
    }

    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/enviar-email`
    const resposta = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...payload, acao }),
    })

    const corpo: any = await resposta.json().catch(() => ({}))

    if (!resposta.ok || !corpo?.success) {
      console.warn(`Falha ao enviar e-mail de ${rotuloAcao}:`, resposta.status, corpo)
      return {
        sucesso: false,
        mensagem:
          corpo?.error ||
          `Inscrição ${acao === 'cancelamento' ? 'cancelada' : 'confirmada'}! Porém o e-mail de ` +
            `${rotuloAcao} não pôde ser enviado (verifique a conta de e-mail ativa no módulo ` +
            'Contas de E-mail).',
      }
    }

    return { sucesso: true, mensagem: corpo?.message || `E-mail de ${rotuloAcao} enviado.` }
  } catch (e) {
    console.warn(`Exceção ao disparar e-mail de ${rotuloAcao}:`, e)
    return {
      sucesso: false,
      mensagem:
        `Inscrição ${acao === 'cancelamento' ? 'cancelada' : 'confirmada'}! Porém o e-mail de ` +
        `${rotuloAcao} não pôde ser enviado (verifique a conta de e-mail ativa no módulo ` +
        'Contas de E-mail).',
    }
  }
}

/** Download do PDF do edital a partir do bucket privado (mesmo mecanismo dos Editais). */
export async function baixarArquivoEditalAberto(edital: EditalAberto): Promise<void> {
  if (!edital.arquivo_path) return
  const { data, error } = await supabase.storage
    .from(NOME_BUCKET)
    .createSignedUrl(edital.arquivo_path, 60)
  if (error || !data?.signedUrl) {
    throw new Error('Não foi possível gerar o link de download do arquivo do edital.')
  }
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
}
