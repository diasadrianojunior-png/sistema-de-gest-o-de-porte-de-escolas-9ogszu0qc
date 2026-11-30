import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  HandHeart,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Trash2,
  ArrowLeft,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import { useToast } from '@/hooks/use-toast'
import {
  MAX_VAGAS_MANIFESTACAO,
  PRIORIDADES_VALIDAS,
  getCargoDoProfissionalLogado,
  getManifestacaoExistente,
  limparManifestacao,
  listarEditaisElegiveis,
  listarVagasAbertasDoCargo,
  registrarAuditoriaManifestacao,
  removerEscolha,
  salvarManifestacao,
  enviarEmailManifestacao,
} from '@/services/manifestacao-interesse'
import type {
  EditalElegivelManifestacao,
  EscolhaManifestacao,
  ManifestacaoInteresse,
  PrioridadeManifestacao,
  VagaOpcaoManifestacao,
} from '@/services/manifestacao-interesse'

/**
 * Manifestação de Interesse (grupo Processamento — perfil Profissional Candidato).
 *
 * Passo 1: lista SOMENTE editais em que o usuário está inscrito
 * (inscricoes_movimentacao, por user_id) e com o período de inscrição ABERTO na
 * data do sistema (Educação Especial OU Geral). Sem edital elegível, aviso.
 *
 * Passo 2: vagas ABERTAS do cargo do usuário (cargo vem de profissional_vagas,
 * via profissionais.email_profissional = e-mail do usuário — profissionais não
 * tem coluna cargo) e cujo Período é igual ao Período de Fixação do
 * Profissional (comparação insensível a caixa/espaços/acentos). O usuário
 * escolhe ATÉ 3 vagas com prioridade 1/2/3 e
 * confirma: salvamento (delete+insert com rollback), e-mail assíncrono via edge
 * function enviar-email (acao 'manifestacao') e auditoria de cada tentativa.
 *
 * Enquanto o período estiver aberto a manifestação existente (MAN-XXXX) é
 * carregada pré-preenchida: pode ALTERAR (trocar vaga/prioridade), remover uma
 * escolha (Cancelamento na auditoria) ou LIMPAR TODAS.
 */

const dataBonita = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const [ano, mes, dia] = iso.split('-')
  return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso
}

const CHAVE_PASSO = 'manifestacao-interesse:passo'
const CHAVE_EDITAL_ID = 'manifestacao-interesse:edital-id'

const ROTULO_FASE: Record<string, string> = {
  educacao_especial: 'Educação Especial',
  geral: 'Geral',
}

type MapaEscolhas = Record<string, PrioridadeManifestacao | undefined>

export default function ManifestacaoInteresse() {
  const { toast } = useToast()

  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [editais, setEditais] = useState<EditalElegivelManifestacao[]>([])
  const [editalSelecionado, setEditalSelecionado] = useState<EditalElegivelManifestacao | null>(
    null,
  )

  // Passo 2
  const [carregandoVagas, setCarregandoVagas] = useState(false)
  const [vagas, setVagas] = useState<VagaOpcaoManifestacao[]>([])
  const [cargoNome, setCargoNome] = useState<string | null>(null)
  const [periodoFixacao, setPeriodoFixacao] = useState<string | null>(null)
  const [semCargo, setSemCargo] = useState(false)
  const [escolhas, setEscolhas] = useState<MapaEscolhas>({})
  const [manifestacaoAnterior, setManifestacaoAnterior] = useState<ManifestacaoInteresse[]>([])
  const [salvando, setSalvando] = useState(false)
  const [limpando, setLimpando] = useState(false)
  const [confirmada, setConfirmada] = useState<{ identificador: string | null } | null>(null)
  const [avisoEmail, setAvisoEmail] = useState<string | null>(null)
  const [dialogoConfirmacao, setDialogoConfirmacao] = useState(false)
  const [dialogoLimpeza, setDialogoLimpeza] = useState(false)

  const escolhasPriorizadas = useMemo(
    () =>
      PRIORIDADES_VALIDAS.map((p) => {
        const vagaId = Object.entries(escolhas).find(([, pr]) => pr === p)?.[0]
        return vagaId ? { vaga_id: vagaId, prioridade: p } : null
      }).filter((e): e is EscolhaManifestacao => e !== null),
    [escolhas],
  )
  const totalEscolhas = escolhasPriorizadas.length
  const podeConfirmar = totalEscolhas >= 1

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      const elegiveis = await listarEditaisElegiveis()
      setEditais(elegiveis)

      const passoSalvo = sessionStorage.getItem(CHAVE_PASSO)
      const editalSalvoId = sessionStorage.getItem(CHAVE_EDITAL_ID)
      if (passoSalvo === '2' && editalSalvoId) {
        const restaurado = elegiveis.find((x) => x.edital.id === editalSalvoId) ?? null
        if (restaurado) {
          setEditalSelecionado(restaurado)
        } else {
          sessionStorage.removeItem(CHAVE_PASSO)
          sessionStorage.removeItem(CHAVE_EDITAL_ID)
        }
      }
    } catch (e) {
      console.error('Erro ao carregar editais elegíveis:', e)
      setErro('Não foi possível carregar seus editais com inscrição aberta. Tente novamente.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
  }, [carregar])

  /** Carrega vagas do cargo + manifestação existente ao entrar no passo 2. */
  const abrirEdital = useCallback(async (elegivel: EditalElegivelManifestacao) => {
    setEditalSelecionado(elegivel)
    setVagas([])
    setEscolhas({})
    setManifestacaoAnterior([])
    setPeriodoFixacao(null)
    setSemCargo(false)
    setCargoNome(null)
    setConfirmada(null)
    setAviso(null)
    setAvisoEmail(null)
    setErro(null)
    sessionStorage.setItem(CHAVE_PASSO, '2')
    sessionStorage.setItem(CHAVE_EDITAL_ID, elegivel.edital.id)

    setCarregandoVagas(true)
    try {
      const cargo = await getCargoDoProfissionalLogado()
      if (!cargo) {
        setSemCargo(true)
      } else {
        setPeriodoFixacao(cargo.periodo_fixacao)
        setCargoNome(cargo.cargo_nome)
        const [abertas, existente] = await Promise.all([
          listarVagasAbertasDoCargo(cargo.cargo_id, cargo.periodo_fixacao),
          getManifestacaoExistente(elegivel.edital.id),
        ])
        setVagas(abertas)
        setManifestacaoAnterior(existente)
        const mapa: MapaEscolhas = {}
        existente.forEach((m) => {
          mapa[m.vaga_id] = (m.prioridade as PrioridadeManifestacao) ?? undefined
        })
        setEscolhas(mapa)
        if (abertas.length === 0) {
          setAviso(
            'Não há vagas ABERTAS no momento compatíveis com o seu cargo e o seu Período de ' +
              'Fixação. Acompanhe o edital — novas vagas podem ser abertas durante o período de ' +
              'inscrição.',
          )
        }
      }
    } catch (e) {
      console.error('Erro ao carregar vagas/manifestação:', e)
      setErro('Não foi possível carregar as vagas do seu cargo. Tente novamente.')
    } finally {
      setCarregandoVagas(false)
    }
  }, [])

  const voltarPasso1 = () => {
    setEditalSelecionado(null)
    sessionStorage.removeItem(CHAVE_PASSO)
    sessionStorage.removeItem(CHAVE_EDITAL_ID)
  }

  /** Define/troca/remove a prioridade de uma vaga (uma prioridade por vaga). */
  const definirPrioridade = (vagaId: string, prioridade: PrioridadeManifestacao | undefined) => {
    setEscolhas((atual) => {
      const novo = { ...atual }
      if (prioridade === undefined) {
        delete novo[vagaId]
        return novo
      }
      // Remove a mesma prioridade de outra vaga (prioridade é única)
      Object.keys(novo).forEach((k) => {
        if (novo[k] === prioridade) delete novo[k]
      })
      novo[vagaId] = prioridade
      return novo
    })
  }

  const confirmarManifestacao = async () => {
    if (!editalSelecionado || !podeConfirmar || salvando) return
    const elegivel = editalSelecionado
    const edital = elegivel.edital
    setSalvando(true)
    setErro(null)
    try {
      const resultado = await salvarManifestacao(edital.id, escolhasPriorizadas)

      registrarAuditoriaManifestacao({
        acao: resultado.editou ? 'Edição' : 'Criação',
        identificador: resultado.identificador,
        edital,
        escolhas: escolhasPriorizadas,
        descricao:
          `Manifestação de Interesse ${resultado.identificador ?? ''} ` +
          `${resultado.editou ? 'EDITADA' : 'REGISTRADA'} pelo próprio usuário no edital ` +
          `${edital.identificador} (Edital nº ${edital.numero_edital}, Ano Letivo ` +
          `${edital.ano_letivo}) — ${resultado.salvas} vaga(s) com prioridade ` +
          escolhasPriorizadas.map((e) => `${e.prioridade}`).join(', ') +
          '.',
      })

      setConfirmada({ identificador: resultado.identificador })
      setAviso(null)

      // Re carrega a manifestação persistida (códigos MAN-XXXX do banco)
      const existente = await getManifestacaoExistente(edital.id)
      setManifestacaoAnterior(existente)

      // E-mail ASSÍNCRONO — nunca bloqueia nem desfaz o salvamento.
      void enviarEmailManifestacao({
        identificador: resultado.identificador,
        edital_identificador: edital.identificador,
        numero_edital: edital.numero_edital,
        ano_letivo: edital.ano_letivo,
        vagas: escolhasPriorizadas.map((e) => {
          const vaga = vagas.find((v) => v.id === e.vaga_id)
          return { vaga_codigo: vaga?.codigo ?? '—', prioridade: e.prioridade }
        }),
      })
        .then((envio) => {
          setAvisoEmail(
            envio.sucesso
              ? `E-mail de confirmação enviado para o seu e-mail cadastrado.`
              : envio.mensagem,
          )
        })
        .catch(() => {
          setAvisoEmail(
            'Manifestação salva! Porém o e-mail de confirmação não pôde ser enviado ' +
              '(verifique a conta de e-mail ativa no módulo Contas de E-mail).',
          )
        })

      toast({
        title: 'Manifestação confirmada',
        description: `Manifestação ${resultado.identificador ?? ''} salva com ${resultado.salvas} vaga(s).`,
      })
    } catch (e) {
      const mensagem =
        e instanceof Error
          ? e.message
          : 'Não foi possível salvar sua manifestação. Tente novamente.'
      setErro(mensagem)
      toast({ title: 'Erro na manifestação', description: mensagem, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  /** Remove UMA escolha (pelo X da linha) — Cancelamento na auditoria. */
  const removerUmaEscolha = async (vagaId: string) => {
    if (!editalSelecionado) return
    try {
      const removidas = await removerEscolha(editalSelecionado.edital.id, vagaId)
      if (removidas > 0) {
        const vaga = vagas.find((v) => v.id === vagaId)
        registrarAuditoriaManifestacao({
          acao: 'Exclusão',
          identificador: manifestacaoAnterior[0]?.identificador ?? null,
          edital: editalSelecionado.edital,
          detalhes: {
            remocao: 'individual',
            vaga_id: vagaId,
            vaga_codigo: vaga?.codigo ?? null,
          },
          descricao:
            `Escolha da vaga ${vaga?.codigo ?? vagaId} REMOVIDA da manifestação de interesse ` +
            `${manifestacaoAnterior[0]?.identificador ?? ''} pelo próprio usuário no edital ` +
            `${editalSelecionado.edital.identificador}.`,
        })
        setEscolhas((atual) => {
          const novo = { ...atual }
          delete novo[vagaId]
          return novo
        })
        setConfirmada(null)
        toast({ title: 'Escolha removida', description: 'A vaga saiu da sua manifestação.' })
      }
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível remover a escolha.'
      toast({ title: 'Erro ao remover', description: mensagem, variant: 'destructive' })
    }
  }

  /** Limpa TODAS as escolhas — diálogo de confirmação + Cancelamento na auditoria. */
  const confirmarLimpeza = async () => {
    if (!editalSelecionado || limpando) return
    setLimpando(true)
    try {
      const removidas = await limparManifestacao(editalSelecionado.edital.id)
      setDialogoLimpeza(false)
      if (removidas > 0) {
        registrarAuditoriaManifestacao({
          acao: 'Exclusão',
          identificador: manifestacaoAnterior[0]?.identificador ?? null,
          edital: editalSelecionado.edital,
          escolhas: escolhasPriorizadas,
          detalhes: { remocao: 'todas', quantidade: removidas },
          descricao:
            `Manifestação de interesse ${manifestacaoAnterior[0]?.identificador ?? ''} ` +
            `LIMPA (todas as ${removidas} escolhas removidas) pelo próprio usuário no edital ` +
            `${editalSelecionado.edital.identificador}.`,
        })
        setEscolhas({})
        setConfirmada(null)
        toast({ title: 'Escolhas limpas', description: 'Todas as suas escolhas foram removidas.' })
      }
    } catch (e) {
      const mensagem = e instanceof Error ? e.message : 'Não foi possível limpar as escolhas.'
      setDialogoLimpeza(false)
      toast({ title: 'Erro ao limpar', description: mensagem, variant: 'destructive' })
    } finally {
      setLimpando(false)
    }
  }

  const edital = editalSelecionado?.edital
  const fase = editalSelecionado?.fase
  const escolhasSalvasNoBanco = manifestacaoAnterior.length

  return (
    <div className="min-h-dvh bg-slate-50">
      <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
        {/* Cabeçalho padrão do sistema */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <HandHeart className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Manifestação de Interesse
              </h1>
              <p className="text-sm text-muted-foreground">
                Escolha até {MAX_VAGAS_MANIFESTACAO} vagas abertas do seu cargo com o Período igual
                ao seu Período de Fixação e defina a prioridade de cada escolha (1, 2 ou 3).
              </p>
            </div>
          </div>
          <BotaoAjudaModulo menuKey="manifestacao_interesse" />
        </div>

        {confirmada && (
          <Alert className="border-green-200 bg-green-50">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertTitle className="text-green-800">Manifestação confirmada!</AlertTitle>
            <AlertDescription className="text-green-700">
              Sua manifestação foi registrada
              {confirmada.identificador ? (
                <>
                  {' '}
                  com o identificador <strong>{confirmada.identificador}</strong>
                </>
              ) : null}
              . Você pode ALTERAR as escolhas ou retirar todas enquanto o período de inscrição
              estiver aberto. O envio do e-mail de confirmação para o seu e-mail cadastrado foi
              disparado — o resultado aparece logo abaixo.
            </AlertDescription>
          </Alert>
        )}

        {avisoEmail && (
          <Alert className="border-amber-200 bg-amber-50">
            <AlertTitle className="text-amber-800">Aviso sobre o e-mail de confirmação</AlertTitle>
            <AlertDescription className="text-amber-800">{avisoEmail}</AlertDescription>
          </Alert>
        )}

        {aviso && (
          <Alert className="border-sky-200 bg-sky-50">
            <Info className="h-4 w-4 text-sky-600" />
            <AlertTitle className="text-sky-800">Informação</AlertTitle>
            <AlertDescription className="text-sky-800">{aviso}</AlertDescription>
          </Alert>
        )}

        {erro && (
          <Alert variant="destructive">
            <AlertTitle>Erro</AlertTitle>
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        )}

        {carregando ? (
          <Card>
            <CardContent className="py-10 flex flex-col items-center gap-2 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-sm">Carregando editais elegíveis...</span>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Passo 1: escolha do edital elegível */}
            {!editalSelecionado && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">1. Escolha o edital</CardTitle>
                  <CardDescription>
                    Somente editais em que você está inscrito e cujo período de inscrição está
                    ABERTO na data de hoje (Educação Especial ou Geral).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {editais.length === 0 ? (
                    <Alert className="border-amber-200 bg-amber-50">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <AlertTitle className="text-amber-800">
                        Nenhum edital elegível no momento
                      </AlertTitle>
                      <AlertDescription className="text-amber-800">
                        Você não está inscrito em nenhum edital com inscrições abertas hoje. Para
                        manifestar interesse, primeiro se inscreva no edital pelo módulo{' '}
                        <strong>Inscrição para Processo de Movimentação</strong> enquanto o período
                        estiver aberto.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    editais.map((item) => {
                      const selecionado = editalSelecionado?.edital.id === item.edital.id
                      return (
                        <div
                          key={item.edital.id}
                          className={`rounded-lg border p-3 transition-colors ${
                            selecionado
                              ? 'border-primary bg-primary/5'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900">
                                {item.edital.identificador} — Edital nº {item.edital.numero_edital}{' '}
                                (Ano Letivo {item.edital.ano_letivo})
                              </p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Período aberto ({ROTULO_FASE[item.fase]}) · Educação Especial:{' '}
                                {dataBonita(item.edital.data_inicio_inscricao_educacao_especial)} a{' '}
                                {dataBonita(item.edital.data_termino_inscricao_educacao_especial)} ·
                                Geral: {dataBonita(item.edital.data_inicio_inscricao_geral)} a{' '}
                                {dataBonita(item.edital.data_termino_inscricao_geral)}
                              </p>
                            </div>
                            <Button size="sm" onClick={() => void abrirEdital(item)}>
                              Manifestar interesse
                            </Button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </CardContent>
              </Card>
            )}

            {/* Passo 2: vagas do cargo + prioridades */}
            {editalSelecionado && edital && (
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <CardTitle className="text-base">2. Escolha as vagas do seu cargo</CardTitle>
                      <CardDescription>
                        {edital.identificador} — Edital nº {edital.numero_edital} (Ano Letivo{' '}
                        {edital.ano_letivo}) · Período aberto ({ROTULO_FASE[fase ?? 'geral']})
                        {cargoNome ? ` · Cargo: ${cargoNome}` : ''}
                        {periodoFixacao ? ` · Período de Fixação: ${periodoFixacao}` : ''}
                      </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" className="gap-1.5" onClick={voltarPasso1}>
                      <ArrowLeft className="w-4 h-4" />
                      Voltar
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {carregandoVagas ? (
                    <div className="py-8 flex flex-col items-center gap-2 text-muted-foreground">
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                      <span className="text-sm">Carregando vagas do seu cargo...</span>
                    </div>
                  ) : semCargo ? (
                    <Alert className="border-amber-200 bg-amber-50">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <AlertTitle className="text-amber-800">Cargo não identificado</AlertTitle>
                      <AlertDescription className="text-amber-800">
                        Não foi possível identificar o cargo do profissional vinculado ao seu
                        usuário (vínculo pelo e-mail cadastrado e cargo registrado em
                        Profissional/Vagas). Procure a administração do sistema para corrigir o
                        cadastro.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <>
                      {escolhasSalvasNoBanco > 0 && (
                        <Alert className="border-green-200 bg-green-50">
                          <CheckCircle2 className="h-4 w-4 text-green-600" />
                          <AlertTitle className="text-green-800">
                            Manifestação existente ({manifestacaoAnterior[0]?.identificador})
                          </AlertTitle>
                          <AlertDescription className="text-green-700">
                            Você já manifestou interesse em {escolhasSalvasNoBanco} vaga(s) neste
                            edital. As escolhas estão pré-preenchidas abaixo — altere à vontade e
                            confirme novamente para atualizar.
                          </AlertDescription>
                        </Alert>
                      )}

                      {vagas.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-2">
                          Nenhuma vaga ABERTA encontrada para o seu cargo com o Período igual ao seu
                          Período de Fixação neste momento.
                        </p>
                      ) : (
                        <div className="rounded-lg border border-slate-200 overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b bg-slate-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                                <th className="px-3 py-2 font-semibold">Vaga</th>
                                <th className="px-3 py-2 font-semibold">Unidade</th>
                                <th className="px-3 py-2 font-semibold">Período</th>
                                <th className="px-3 py-2 font-semibold">Modalidade</th>
                                <th className="px-3 py-2 font-semibold">Prioridade</th>
                              </tr>
                            </thead>
                            <tbody>
                              {vagas.map((v) => {
                                const prioridade = escolhas[v.id]
                                return (
                                  <tr key={v.id} className="border-b last:border-b-0">
                                    <td className="px-3 py-2 font-medium text-slate-800">
                                      {v.codigo || '—'}
                                    </td>
                                    <td className="px-3 py-2 text-slate-700">
                                      {v.unidade_nome ?? '—'}
                                    </td>
                                    <td className="px-3 py-2 text-slate-700">{v.periodo ?? '—'}</td>
                                    <td className="px-3 py-2 text-slate-700">
                                      {v.modalidade ?? '—'}
                                    </td>
                                    <td className="px-3 py-2 w-40">
                                      <Select
                                        value={prioridade ? String(prioridade) : undefined}
                                        onValueChange={(valor) =>
                                          definirPrioridade(
                                            v.id,
                                            valor === 'none'
                                              ? undefined
                                              : (Number(valor) as PrioridadeManifestacao),
                                          )
                                        }
                                      >
                                        <SelectTrigger
                                          className="h-8 w-28"
                                          aria-label={`Prioridade da vaga ${v.codigo || 'sem código'}`}
                                        >
                                          <SelectValue placeholder="—" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="none">Sem escolha</SelectItem>
                                          {PRIORIDADES_VALIDAS.map((p) => (
                                            <SelectItem key={p} value={String(p)}>
                                              {p}º
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Resumo das escolhas com prioridade definida */}
                      {totalEscolhas > 0 && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm space-y-1">
                          <p className="font-semibold text-slate-800">
                            Escolhas com prioridade ({totalEscolhas}/{MAX_VAGAS_MANIFESTACAO}):
                          </p>
                          {escolhasPriorizadas.map((e) => {
                            const vaga = vagas.find((v) => v.id === e.vaga_id)
                            return (
                              <div
                                key={e.vaga_id}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="text-slate-700">
                                  <strong>{e.prioridade}º</strong> — Vaga {vaga?.codigo ?? '—'}
                                  {vaga?.unidade_nome ? ` (${vaga.unidade_nome})` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void removerUmaEscolha(e.vaga_id)}
                                  className="inline-flex items-center gap-1 text-xs text-red-700 hover:text-red-800 hover:underline"
                                  aria-label={`Remover a vaga ${vaga?.codigo ?? ''} da manifestação`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Retirar
                                </button>
                              </div>
                            )
                          })}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        <Button
                          variant="outline"
                          className="gap-2 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                          disabled={limpando || totalEscolhas === 0}
                          onClick={() => setDialogoLimpeza(true)}
                        >
                          <Trash2 className="w-4 h-4" />
                          Limpar escolhas
                        </Button>
                        <Button
                          onClick={() => setDialogoConfirmacao(true)}
                          disabled={!podeConfirmar || salvando}
                          className="gap-2"
                        >
                          {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
                          Confirmar Manifestação
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      {/* Diálogo de confirmação do salvamento */}
      <AlertDialog
        open={dialogoConfirmacao}
        onOpenChange={(aberto) => {
          if (!aberto && !salvando) setDialogoConfirmacao(false)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Manifestação</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  Você está manifestando interesse nas seguintes vagas do edital{' '}
                  <strong className="text-foreground">
                    {edital?.identificador} (Edital nº {edital?.numero_edital}, Ano Letivo{' '}
                    {edital?.ano_letivo})
                  </strong>
                  :
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {escolhasPriorizadas.map((e) => {
                    const vaga = vagas.find((v) => v.id === e.vaga_id)
                    return (
                      <li key={e.vaga_id}>
                        <strong className="text-foreground">{e.prioridade}º</strong> — Vaga{' '}
                        {vaga?.codigo ?? '—'}
                        {vaga?.unidade_nome ? ` (${vaga.unidade_nome})` : ''}
                      </li>
                    )
                  })}
                </ul>
                <p>
                  Um e-mail de confirmação será enviado para o seu e-mail cadastrado. Enquanto o
                  período de inscrição estiver aberto, você poderá alterar ou limpar estas escolhas.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={salvando}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={salvando}
              onClick={(e) => {
                e.preventDefault()
                void confirmarManifestacao()
              }}
            >
              {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
              {salvando ? 'Salvando...' : 'Confirmar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Diálogo de confirmação da limpeza total */}
      <AlertDialog
        open={dialogoLimpeza}
        onOpenChange={(aberto) => {
          if (!aberto && !limpando) setDialogoLimpeza(false)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar todas as escolhas</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  Todas as {totalEscolhas} escolha(s) da sua manifestação de interesse no edital{' '}
                  <strong className="text-foreground">{edital?.identificador}</strong> serão
                  removidas.
                </p>
                <p>
                  Você poderá fazer novas escolhas enquanto o período de inscrição estiver aberto.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={limpando}>Manter escolhas</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
              disabled={limpando}
              onClick={(e) => {
                e.preventDefault()
                void confirmarLimpeza()
              }}
            >
              {limpando && <Loader2 className="w-4 h-4 animate-spin" />}
              {limpando ? 'Limpando...' : 'Limpar todas'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
