import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowRightLeft, Info, Loader2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/use-auth'
import { ANOS_LETIVOS } from '@/pages/Etapas'
import {
  contarVagasAno,
  processarMigracaoVagas,
  ResultadoMigracao,
} from '@/services/migracao-vagas'

export default function MigracaoVagas() {
  const { toast } = useToast()
  const { isAdmin, canEdit } = useAuth()
  const podeEditar = isAdmin || canEdit('migracao_vagas')

  const [anoOrigem, setAnoOrigem] = useState('')
  const [anoDestino, setAnoDestino] = useState('')
  const [vagasOrigem, setVagasOrigem] = useState<number | null>(null)
  const [vagasDestino, setVagasDestino] = useState<number | null>(null)
  const [verificando, setVerificando] = useState(false)
  const [processando, setProcessando] = useState(false)
  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [resultado, setResultado] = useState<ResultadoMigracao | null>(null)
  const [erroProcessamento, setErroProcessamento] = useState<string | null>(null)

  // Ao mudar qualquer ano, verifica as vagas dos dois anos (checagens prévias).
  useEffect(() => {
    setResultado(null)
    setErroProcessamento(null)
    if (!anoOrigem && !anoDestino) {
      setVagasOrigem(null)
      setVagasDestino(null)
      return
    }
    let cancelado = false
    const verificar = async () => {
      setVerificando(true)
      try {
        if (anoOrigem) {
          const n = await contarVagasAno(Number(anoOrigem))
          if (!cancelado) setVagasOrigem(n)
        } else {
          setVagasOrigem(null)
        }
        if (anoDestino) {
          const n = await contarVagasAno(Number(anoDestino))
          if (!cancelado) setVagasDestino(n)
        } else {
          setVagasDestino(null)
        }
      } catch (e: any) {
        if (!cancelado) {
          toast({
            title: 'Erro ao verificar as vagas do ano letivo',
            description: e?.message ?? 'Tente novamente.',
            variant: 'destructive',
          })
        }
      } finally {
        if (!cancelado) setVerificando(false)
      }
    }
    verificar()
    return () => {
      cancelado = true
    }
  }, [anoOrigem, anoDestino, toast])

  const anosIguais = !!anoOrigem && !!anoDestino && anoOrigem === anoDestino
  const podeProcessar = !!anoOrigem && !!anoDestino && !anosIguais && !verificando
  const origemSemVagas = vagasOrigem === 0
  const destinoTemVagas = (vagasDestino ?? 0) > 0

  const processar = async () => {
    setDialogoAberto(false)
    setProcessando(true)
    setErroProcessamento(null)
    setResultado(null)
    try {
      const resposta = await processarMigracaoVagas(Number(anoOrigem), Number(anoDestino))
      if (!resposta.success) {
        setErroProcessamento(resposta.error ?? 'Não foi possível processar a migração de vagas.')
        return
      }
      if (resposta.resultado) {
        setResultado(resposta.resultado)
        toast({
          title: 'Migração de Vagas processada',
          description: `${resposta.resultado.criadas} vaga(s) criada(s) e ${resposta.resultado.editadas} editada(s) no Ano Letivo ${resposta.resultado.ano_destino}.`,
        })
      }
    } catch (e: any) {
      setErroProcessamento(e?.message ?? 'Não foi possível processar a migração de vagas.')
    } finally {
      setProcessando(false)
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Migração de Vagas</h1>
          <p className="text-sm text-slate-600">
            Copia todas as vagas de cada Unidade Escolar do Ano Letivo de Origem para o Ano Letivo
            de Destino — gerando novos registros ou editando os já existentes na mesma unidade.
          </p>
        </div>
        <BotaoAjudaModulo menuKey="migracao_vagas" />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-primary" />
            Seleção dos Anos Letivos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="migr-ano-origem">Ano Letivo de Origem *</Label>
              <select
                id="migr-ano-origem"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={anoOrigem}
                onChange={(e) => setAnoOrigem(e.target.value)}
              >
                <option value="">Selecione o Ano Letivo de Origem</option>
                {ANOS_LETIVOS.map((a) => (
                  <option key={String(a)} value={String(a)}>
                    {String(a)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="migr-ano-destino">Ano Letivo de Destino *</Label>
              <select
                id="migr-ano-destino"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={anoDestino}
                onChange={(e) => setAnoDestino(e.target.value)}
              >
                <option value="">Selecione o Ano Letivo de Destino</option>
                {ANOS_LETIVOS.map((a) => (
                  <option key={String(a)} value={String(a)}>
                    {String(a)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {verificando && (
            <p className="text-sm text-slate-500 flex items-center gap-2" role="status">
              <Loader2 className="w-4 h-4 animate-spin" />
              Verificando as vagas dos anos letivos selecionados...
            </p>
          )}

          {anosIguais && (
            <Alert className="border-amber-300 bg-amber-50 text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <AlertTitle>Ano Letivo de Destino igual ao de Origem</AlertTitle>
              <AlertDescription>
                O Ano Letivo de Destino deve ser DIFERENTE do Ano Letivo de Origem.
              </AlertDescription>
            </Alert>
          )}

          {!anosIguais && origemSemVagas && (
            <Alert className="border-amber-300 bg-amber-50 text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <AlertTitle>O ano letivo de origem não possui vagas</AlertTitle>
              <AlertDescription>
                O Ano Letivo de Origem ({anoOrigem}) não possui vagas cadastradas. Nada a migrar —
                verifique o ano selecionado ou cadastre as vagas antes de processar a migração.
              </AlertDescription>
            </Alert>
          )}

          {!anosIguais && destinoTemVagas && !origemSemVagas && (
            <Alert className="border-sky-300 bg-sky-50 text-sky-900">
              <Info className="w-4 h-4 text-sky-600" />
              <AlertTitle>O ano letivo de destino já possui vagas</AlertTitle>
              <AlertDescription>
                Existem {vagasDestino} vaga(s) no Ano Letivo de Destino ({anoDestino}); os registros
                equivalentes serão EDITADOS durante a migração — nada é duplicado.
              </AlertDescription>
            </Alert>
          )}

          {!anosIguais &&
            !!anoOrigem &&
            !!anoDestino &&
            !origemSemVagas &&
            vagasOrigem !== null && (
              <p className="text-sm text-slate-600">
                O Ano Letivo de Origem ({anoOrigem}) possui{' '}
                <span className="font-semibold">{vagasOrigem}</span> vaga(s) a migrar.
              </p>
            )}

          {podeEditar && (
            <div>
              <Button
                onClick={() => setDialogoAberto(true)}
                disabled={!podeProcessar || processando}
              >
                {processando ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processando...
                  </>
                ) : (
                  'Processar a Migração'
                )}
              </Button>
            </div>
          )}

          {erroProcessamento && (
            <Alert variant="destructive" role="alert">
              <TriangleAlert className="w-4 h-4" />
              <AlertTitle>Erro ao processar a migração</AlertTitle>
              <AlertDescription>{erroProcessamento}</AlertDescription>
            </Alert>
          )}

          {resultado && (
            <Alert className="border-emerald-300 bg-emerald-50 text-emerald-900">
              <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
              <AlertTitle>Migração processada com sucesso</AlertTitle>
              <AlertDescription>
                <ul className="mt-1 space-y-0.5">
                  <li>
                    Vagas do Ano Letivo de Origem ({resultado.ano_origem}): {resultado.total_origem}
                  </li>
                  <li>
                    Novos registros criados no Ano {resultado.ano_destino}: {resultado.criadas}
                  </li>
                  <li>Registros existentes editados: {resultado.editadas}</li>
                  <li>Vagas migradas com profissionais: {resultado.com_profissionais}</li>
                  <li>Vagas migradas sem profissionais (Aberta): {resultado.sem_profissionais}</li>
                  <li>Vínculos de profissionais criados: {resultado.vinculos_criados}</li>
                  <li>Registros de distribuição ajustados: {resultado.distribuicoes}</li>
                </ul>
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogoAberto}
        onOpenChange={(aberto) => {
          if (!aberto) setDialogoAberto(false)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Processar a Migração de Vagas</DialogTitle>
            <DialogDescription>
              Confirma a migração das vagas do Ano Letivo {anoOrigem} para o Ano Letivo {anoDestino}
              {destinoTemVagas
                ? '? Existem vagas no ano de destino: os registros equivalentes serão editados durante a migração.'
                : '? Novos registros serão criados na mesma unidade escolar de cada vaga.'}{' '}
              Os profissionais migram somente nos cargos com "Permite Migração de Profissionais
              deste Cargo" = Sim.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-slate-600">A operação é registrada na Auditoria.</p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialogoAberto(false)}
              disabled={processando}
            >
              Cancelar
            </Button>
            <Button onClick={processar} disabled={processando}>
              {processando ? 'Processando...' : 'Confirmar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
