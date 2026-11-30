import { useEffect, useMemo, useState } from 'react'
import {
  FileText,
  Loader2,
  CheckCircle2,
  ExternalLink,
  ClipboardCheck,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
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
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import { useToast } from '@/hooks/use-toast'
import {
  EditalAberto,
  ListaEditaisCandidato,
  listarEditaisAbertosDoCandidato,
  listarMinhasInscricoes,
  MotivoListaVaziaEditais,
  rotuloFase,
  salvarInscricao,
  enviarEmailConfirmacaoInscricao,
  cancelarInscricao,
} from '@/services/inscricoes-movimentacao'
import type { InscricaoMovimentacao } from '@/types/gestao-escolar'

/**
 * Inscrição para Processo de Movimentação (grupo Processamento).
 * O usuário escolhe um edital ABERTO (data atual dentro do período de inscrição
 * para Educação Especial ou Geral), acessa o PDF pelo link, concorda com os
 * termos (checkbox) e confirma — a inscrição é salva com identificador INS-XXXX,
 * o e-mail de confirmação é disparado de forma assíncrona (via conta SMTP ativa
 * do módulo Contas de E-mail) e o sistema VOLTA ao passo 1, permitindo nova
 * inscrição em outro edital.
 *
 * CANCELAMENTO: no passo 1, editais já inscritos (e ainda com período aberto —
 * todo edital listado está aberto hoje) oferecem o botão "Cancelar Inscrição",
 * com diálogo de confirmação; após confirmar, a inscrição do próprio usuário é
 * excluída (DELETE filtrado por id + user_id), registrada na Auditoria e a
 * listagem é recarregada — o edital volta a "não inscrito", podendo ser
 * inscrito novamente enquanto o período estiver aberto.
 *
 * O edital selecionado e o passo atual são persistidos em sessionStorage: se o
 * usuário abrir o PDF em outra aba e voltar (com remontagem do componente), a
 * tela permanece no passo 2 com o edital escolhido.
 */

const dataBonita = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  const [ano, mes, dia] = iso.split('-')
  return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso
}

const CHAVE_PASSO = 'inscricao-movimentacao:passo'
const CHAVE_EDITAL_ID = 'inscricao-movimentacao:edital-id'

export default function InscricaoMovimentacao() {
  const { toast } = useToast()
  const [carregando, setCarregando] = useState(true)
  const [editais, setEditais] = useState<EditalAberto[]>([])
  const [cargoAtual, setCargoAtual] = useState<ListaEditaisCandidato['cargo']>(null)
  const [motivoListaVazia, setMotivoListaVazia] = useState<MotivoListaVaziaEditais | null>(null)
  const [inscricoes, setInscricoes] = useState<InscricaoMovimentacao[]>([])
  const [editalSelecionado, setEditalSelecionado] = useState<EditalAberto | null>(null)
  const [concordou, setConcordou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [confirmada, setConfirmada] = useState<{ identificador: string } | null>(null)
  const [avisoEmail, setAvisoEmail] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [dialogoCancelamento, setDialogoCancelamento] = useState<{
    inscricao: InscricaoMovimentacao
    edital: EditalAberto
  } | null>(null)

  const inscricaoExistente = useMemo(() => {
    if (!editalSelecionado) return null
    return inscricoes.find((i) => i.edital_id === editalSelecionado.id) ?? null
  }, [editalSelecionado, inscricoes])

  /**
   * Passo 1: a inscrição de cada edital listado vem de listarMinhasInscricoes()
   * (filtrada por user_id no serviço) — logo é sempre do próprio usuário logado.
   */
  const minhasInscricoesPorEdital = useMemo(() => {
    const mapa = new Map<string, InscricaoMovimentacao>()
    inscricoes.forEach((i) => mapa.set(i.edital_id, i))
    return mapa
  }, [inscricoes])

  const carregar = async () => {
    setCarregando(true)
    setErro(null)
    try {
      const [listaCandidato, minhas] = await Promise.all([
        listarEditaisAbertosDoCandidato(),
        listarMinhasInscricoes(),
      ])
      setEditais(listaCandidato.editais)
      setCargoAtual(listaCandidato.cargo)
      setMotivoListaVazia(listaCandidato.motivoListaVazia)
      setInscricoes(minhas)

      // Restaura o passo e o edital escolhido (retorno de outra aba, ex. PDF do edital)
      const passoSalvo = sessionStorage.getItem(CHAVE_PASSO)
      const editalSalvoId = sessionStorage.getItem(CHAVE_EDITAL_ID)
      if (passoSalvo === '2' && editalSalvoId) {
        const editalRestaurado = listaCandidato.editais.find((e) => e.id === editalSalvoId) ?? null
        if (editalRestaurado) {
          setEditalSelecionado(editalRestaurado)
        } else {
          // O edital salvo não está mais aberto — volta ao passo 1
          sessionStorage.removeItem(CHAVE_PASSO)
          sessionStorage.removeItem(CHAVE_EDITAL_ID)
        }
      }
    } catch (e) {
      console.error('Erro ao carregar editais abertos:', e)
      setErro('Não foi possível carregar os editais abertos. Tente novamente mais tarde.')
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selecionarEdital = (edital: EditalAberto | null) => {
    setEditalSelecionado(edital)
    setConcordou(false)
    setConfirmada(null)
    setAvisoEmail(null)
    if (edital) {
      sessionStorage.setItem(CHAVE_PASSO, '2')
      sessionStorage.setItem(CHAVE_EDITAL_ID, edital.id)
    } else {
      sessionStorage.removeItem(CHAVE_PASSO)
      sessionStorage.removeItem(CHAVE_EDITAL_ID)
    }
  }

  const confirmarInscricao = async () => {
    if (!editalSelecionado || !concordou || salvando) return
    const edital = editalSelecionado
    setSalvando(true)
    setErro(null)
    try {
      const resultado = await salvarInscricao({
        edital,
        fase: edital.fase_atual,
      })

      // A inscrição foi salva — volta ao PASSO 1 para permitir nova inscrição
      // em outro edital. A lista de inscrições é atualizada para o edital
      // aparecer marcado como "✓ Você já está inscrito neste edital."
      setConfirmada({ identificador: resultado.identificador })
      selecionarEdital(null)

      // E-mail de confirmação: disparo ASSÍNCRONO — não trava a confirmação na
      // tela e a inscrição permanece salva mesmo se o envio falhar.
      void enviarEmailConfirmacaoInscricao({
        identificador: resultado.identificador,
        edital_identificador: edital.identificador,
        numero_edital: edital.numero_edital,
        ano_letivo: edital.ano_letivo,
        fase: rotuloFase(edital.fase_atual),
      })
        .then((envio) => {
          if (!envio.sucesso) {
            setAvisoEmail(envio.mensagem)
          }
        })
        .catch(() => {
          setAvisoEmail(
            'Inscrição confirmada! Porém o e-mail de confirmação não pôde ser enviado ' +
              '(verifique a conta de e-mail ativa no módulo Contas de E-mail).',
          )
        })

      const minhas = await listarMinhasInscricoes()
      setInscricoes(minhas)
      toast({
        title: 'Inscrição realizada',
        description: `Inscrição ${resultado.identificador} registrada com sucesso.`,
      })
    } catch (e) {
      const mensagem =
        e instanceof Error ? e.message : 'Não foi possível salvar sua inscrição. Tente novamente.'
      setErro(mensagem)
      toast({ title: 'Erro na inscrição', description: mensagem, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  const confirmarCancelamento = async () => {
    if (!dialogoCancelamento || cancelando) return
    const { inscricao, edital } = dialogoCancelamento
    setCancelando(true)
    setErro(null)
    try {
      await cancelarInscricao({ inscricao, edital })

      setDialogoCancelamento(null)

      // Reutiliza o carregamento existente: o edital volta a "não inscrito" na
      // listagem (sem a marcação ✓), podendo ser inscrito de novo enquanto o
      // período estiver aberto.
      const minhas = await listarMinhasInscricoes()
      setInscricoes(minhas)
      setConfirmada(null)
      // Se o usuário estava no passo 2 deste edital, volta ao passo 1 — o edital
      // não está mais inscrito e o passo 2 serve para nova inscrição.
      if (editalSelecionado?.id === edital.id) {
        selecionarEdital(null)
      }

      toast({
        title: 'Inscrição cancelada',
        description: `Inscrição ${inscricao.identificador} cancelada com sucesso.`,
      })

      // E-mail de cancelamento: disparo ASSÍNCRONO — nunca bloqueia nem desfaz o
      // cancelamento; se falhar, mostra aviso amigável (mesmo padrão do e-mail
      // de confirmação da inscrição).
      void enviarEmailConfirmacaoInscricao(
        {
          identificador: inscricao.identificador,
          edital_identificador: edital.identificador,
          numero_edital: edital.numero_edital,
          ano_letivo: edital.ano_letivo,
          fase: rotuloFase(edital.fase_atual),
        },
        'cancelamento',
      )
        .then((envio) => {
          if (!envio.sucesso) {
            setAvisoEmail(envio.mensagem)
          }
        })
        .catch(() => {
          setAvisoEmail(
            'Inscrição cancelada! Porém o e-mail de cancelamento não pôde ser enviado ' +
              '(verifique a conta de e-mail ativa no módulo Contas de E-mail).',
          )
        })
    } catch (e) {
      const mensagem =
        e instanceof Error ? e.message : 'Não foi possível cancelar sua inscrição. Tente novamente.'
      setDialogoCancelamento(null)
      setErro(mensagem)
      toast({ title: 'Erro ao cancelar inscrição', description: mensagem, variant: 'destructive' })
    } finally {
      setCancelando(false)
    }
  }

  return (
    <div className="min-h-dvh bg-slate-50">
      <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
        {/* Cabeçalho padrão do sistema */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <ClipboardCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Inscrição para Processo de Movimentação
              </h1>
              <p className="text-sm text-muted-foreground">
                Escolha um edital com inscrições abertas, leia o arquivo oficial e confirme sua
                inscrição.
              </p>
            </div>
          </div>
          <BotaoAjudaModulo menuKey="inscricao_movimentacao" />
        </div>

        {confirmada && (
          <Alert className="border-green-200 bg-green-50">
            <CheckCircle2 className="h-4 w-4 text-green-600" />
            <AlertTitle className="text-green-800">Inscrição confirmada!</AlertTitle>
            <AlertDescription className="text-green-700">
              Sua inscrição foi registrada com o identificador{' '}
              <strong>{confirmada.identificador}</strong>. Guarde este número — ele é a confirmação
              da sua inscrição no processo de movimentação. O envio do e-mail de confirmação para o
              seu e-mail cadastrado foi disparado — se não puder ser entregue, um aviso será exibido
              logo abaixo.
            </AlertDescription>
          </Alert>
        )}

        {avisoEmail && (
          <Alert className="border-amber-200 bg-amber-50">
            <AlertTitle className="text-amber-800">Aviso sobre o e-mail de confirmação</AlertTitle>
            <AlertDescription className="text-amber-800">{avisoEmail}</AlertDescription>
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
              <span className="text-sm">Carregando editais abertos...</span>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Passo 1: escolha do edital aberto (somente editais com o cargo do candidato) */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">1. Escolha o edital</CardTitle>
                <CardDescription>
                  Somente editais com inscrições ABERTAS hoje, conforme a data do sistema e os
                  períodos de inscrição (Educação Especial e Geral), e que contemplam o seu Cargo
                  {cargoAtual?.cargo_nome ? ` (${cargoAtual.cargo_nome})` : ''} na lista "Cargo(s)
                  do Edital".
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {editais.length === 0 ? (
                  <Alert className="border-amber-200 bg-amber-50">
                    <AlertTitle className="text-amber-800">
                      Nenhum edital aberto para o seu cargo
                    </AlertTitle>
                    <AlertDescription className="text-amber-800">
                      {motivoListaVazia === 'sem_cargo'
                        ? 'Não foi possível identificar o Cargo do seu cadastro. Sem o cargo não é possível verificar a compatibilidade com os editais. Procure a administração do sistema.'
                        : motivoListaVazia === 'sem_edital_aberto'
                          ? 'Nenhum edital com inscrições abertas na data de hoje. Consulte o módulo Editais de Movimentação para conferir os períodos de inscrição.'
                          : 'Nenhum dos editais com inscrições abertas contempla o Cargo do seu cadastro na lista "Cargo(s) do Edital". Você só pode se inscrever em editais que incluem o seu cargo.'}
                    </AlertDescription>
                  </Alert>
                ) : (
                  editais.map((edital) => {
                    const selecionado = editalSelecionado?.id === edital.id
                    const minhaInscricao = minhasInscricoesPorEdital.get(edital.id) ?? null
                    return (
                      <div
                        key={edital.id}
                        className={`rounded-lg border p-3 transition-colors ${
                          selecionado ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            id={`edital-${edital.id}`}
                            name="edital-selecionado"
                            checked={selecionado}
                            onChange={() => selecionarEdital(edital)}
                            className="mt-1 accent-primary"
                            aria-label={`Selecionar edital ${edital.identificador}`}
                          />
                          <div className="min-w-0 flex-1">
                            <Label
                              htmlFor={`edital-${edital.id}`}
                              className="font-semibold text-sm cursor-pointer text-slate-900"
                            >
                              {edital.identificador} — Edital nº {edital.numero_edital} (Ano Letivo{' '}
                              {edital.ano_letivo})
                            </Label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {rotuloFase(edital.fase_atual)} · Educação Especial:{' '}
                              {dataBonita(edital.data_inicio_inscricao_educacao_especial)} a{' '}
                              {dataBonita(edital.data_termino_inscricao_educacao_especial)} · Geral:{' '}
                              {dataBonita(edital.data_inicio_inscricao_geral)} a{' '}
                              {dataBonita(edital.data_termino_inscricao_geral)}
                            </p>
                            {minhaInscricao && (
                              <div className="flex items-center justify-between gap-2 flex-wrap mt-1">
                                <p className="text-xs font-semibold text-green-700">
                                  ✓ Você já está inscrito neste edital (
                                  {minhaInscricao.identificador}).
                                </p>
                                {/* Cancelamento disponível SOMENTE com período aberto: a
                                    lista do passo 1 só contém editais abertos hoje, então o
                                    botão nunca aparece para edital fora do período. */}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                                  disabled={cancelando}
                                  onClick={() =>
                                    setDialogoCancelamento({
                                      inscricao: minhaInscricao,
                                      edital,
                                    })
                                  }
                                >
                                  <XCircle className="w-4 h-4" />
                                  Cancelar Inscrição
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>

            {/* Passo 2: link do PDF + concordância com os termos */}
            {editalSelecionado && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">2. Leia o edital e concorde</CardTitle>
                  <CardDescription>
                    Abra o arquivo oficial do edital (
                    {editalSelecionado.arquivo_nome || 'PDF do edital'}) e leia os termos antes de
                    confirmar.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {editalSelecionado.arquivo_path ? (
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={async () => {
                        try {
                          const { baixarArquivoEditalAberto } =
                            await import('@/services/inscricoes-movimentacao')
                          await baixarArquivoEditalAberto(editalSelecionado)
                        } catch (e) {
                          console.error('Erro ao abrir o arquivo do edital:', e)
                          toast({
                            title: 'Erro ao abrir o arquivo',
                            description:
                              'Não foi possível gerar o link do PDF do edital. Tente novamente.',
                            variant: 'destructive',
                          })
                        }
                      }}
                    >
                      <FileText className="w-4 h-4" />
                      Abrir arquivo do edital (PDF)
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Nenhum arquivo PDF anexado a este edital.
                    </p>
                  )}

                  {inscricaoExistente && (
                    <Alert className="border-amber-200 bg-amber-50">
                      <AlertTitle className="text-amber-800">
                        Você já está inscrito neste edital
                      </AlertTitle>
                      <AlertDescription className="text-amber-800">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span>
                            Já existe uma inscrição sua neste edital (inscrição{' '}
                            <strong>{inscricaoExistente.identificador}</strong>). Não é possível se
                            inscrever mais de uma vez no mesmo edital.
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 border-red-200 bg-white text-red-700 hover:bg-red-50 hover:text-red-800"
                            disabled={cancelando}
                            onClick={() =>
                              setDialogoCancelamento({
                                inscricao: inscricaoExistente,
                                edital: editalSelecionado,
                              })
                            }
                          >
                            <XCircle className="w-4 h-4" />
                            Cancelar Inscrição
                          </Button>
                        </div>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 bg-slate-50">
                    <Checkbox
                      id="concordo-termos"
                      checked={concordou}
                      onCheckedChange={(v) => setConcordou(v === true)}
                    />
                    <Label
                      htmlFor="concordo-termos"
                      className="text-sm font-normal cursor-pointer text-slate-700 leading-snug"
                    >
                      Declaro que li o edital e CONCORDO com os termos do processo de movimentação.
                    </Label>
                  </div>

                  <div className="flex justify-end">
                    <Button
                      onClick={confirmarInscricao}
                      disabled={!concordou || salvando || !!inscricaoExistente}
                      className="gap-2"
                    >
                      {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
                      {salvando ? 'Confirmando...' : 'Confirmar inscrição'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      {/* Diálogo de confirmação do cancelamento da própria inscrição */}
      <AlertDialog
        open={dialogoCancelamento !== null}
        onOpenChange={(aberto) => {
          if (!aberto && !cancelando) setDialogoCancelamento(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar Inscrição</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  Sua inscrição{' '}
                  <strong className="text-foreground">
                    {dialogoCancelamento?.inscricao.identificador}
                  </strong>{' '}
                  no edital{' '}
                  <strong className="text-foreground">
                    {dialogoCancelamento?.edital.identificador} (Edital nº{' '}
                    {dialogoCancelamento?.edital.numero_edital}, Ano Letivo{' '}
                    {dialogoCancelamento?.edital.ano_letivo})
                  </strong>{' '}
                  será cancelada e removida do processo de movimentação.
                </p>
                <p>
                  Enquanto o período de inscrição deste edital estiver aberto, você poderá se
                  inscrever novamente nele, se quiser.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelando}>Manter inscrição</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600"
              disabled={cancelando}
              onClick={(e) => {
                e.preventDefault()
                void confirmarCancelamento()
              }}
            >
              {cancelando && <Loader2 className="w-4 h-4 animate-spin" />}
              {cancelando ? 'Cancelando...' : 'Cancelar Inscrição'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
