import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Save,
  TriangleAlert,
  Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import {
  carregarExcecoesImportacao,
  carregarLotesImportacao,
  gravarImportacaoProfissionais,
  previaImportacaoProfissionais,
  reverterImportacaoProfissionais,
  LinhaPreviaImportacao,
  PreviaImportacao,
  ResultadoImportacao,
} from '@/services/profissionais-importacao'
import { ROTULOS_CLASSIFICACAO } from '@/services/profissionais-importacao-parser'

interface LoteImportacao {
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
}

interface ExcecaoImportacao {
  id: string
  nome_profissional: string | null
  email_profissional: string | null
  original: string
  motivo: string
  resolvido: boolean
  especialidade_nome_corrigida: string | null
}

const corClassificacao: Record<string, string> = {
  INVALIDO_EXCECAO: 'bg-red-50 text-red-700 border-red-200',
  FORA_DA_EDUCACAO: 'bg-amber-50 text-amber-700 border-amber-200',
  EDUCACAO_SEM_ESPECIALIDADE: 'bg-sky-50 text-sky-700 border-sky-200',
  EDUCACAO_COM_ESPECIALIDADE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

export default function ImportacaoProfissionais() {
  const { toast } = useToast()
  const { isAdmin, canEdit } = useAuth()
  const podeEditar = isAdmin || canEdit('importacao_profissionais')

  const [arquivo, setArquivo] = useState<File | null>(null)
  const [previa, setPrevia] = useState<PreviaImportacao | null>(null)
  const [processandoPrevia, setProcessandoPrevia] = useState(false)
  const [erroPrevia, setErroPrevia] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const [dialogoGravarAberto, setDialogoGravarAberto] = useState(false)
  const [resultadoGravacao, setResultadoGravacao] = useState<
    ResultadoImportacao['resultado'] | null
  >(null)
  const [erroGravacao, setErroGravacao] = useState<string | null>(null)
  const [lotes, setLotes] = useState<LoteImportacao[]>([])
  const [excecoes, setExcecoes] = useState<ExcecaoImportacao[]>([])
  const [carregandoLotes, setCarregandoLotes] = useState(false)
  const [loteParaReverter, setLoteParaReverter] = useState<LoteImportacao | null>(null)
  const [revertendo, setRevertendo] = useState(false)
  const inputArquivoRef = useRef<HTMLInputElement>(null)

  const carregarLotesEExcecoes = async () => {
    setCarregandoLotes(true)
    try {
      const [lotesCarregados, excecoesCarregadas] = await Promise.all([
        carregarLotesImportacao(),
        carregarExcecoesImportacao(),
      ])
      setLotes(lotesCarregados)
      setExcecoes(excecoesCarregadas)
    } catch (e: any) {
      toast({
        title: 'Erro ao carregar lotes/exceções',
        description: e?.message ?? 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setCarregandoLotes(false)
    }
  }

  useEffect(() => {
    carregarLotesEExcecoes()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selecionarArquivo = (f: File | null) => {
    setArquivo(f)
    setPrevia(null)
    setErroPrevia(null)
    setResultadoGravacao(null)
    setErroGravacao(null)
  }

  const gerarPrevia = async () => {
    if (!arquivo) return
    setProcessandoPrevia(true)
    setErroPrevia(null)
    try {
      const p = await previaImportacaoProfissionais(arquivo)
      setPrevia(p)
      toast({
        title: 'Pré-visualização gerada',
        description: `${p.importados} profissional(is) com formações/especialidades a processar.`,
      })
    } catch (e: any) {
      setErroPrevia(e?.message ?? 'Falha ao ler o arquivo.')
    } finally {
      setProcessandoPrevia(false)
    }
  }

  const confirmarGravacao = async () => {
    if (!arquivo || !previa) return
    setDialogoGravarAberto(false)
    setGravando(true)
    setErroGravacao(null)
    try {
      const linhas: LinhaPreviaImportacao[] = previa.linhas
      const resultado = await gravarImportacaoProfissionais(linhas, arquivo.name)
      setResultadoGravacao(resultado as unknown as ResultadoImportacao['resultado'])
      setPrevia(null)
      setArquivo(null)
      if (inputArquivoRef.current) inputArquivoRef.current.value = ''
      toast({
        title: 'Importação gravada com sucesso',
        description: 'O lote está registrado na Auditoria e pode ser revertido.',
      })
      carregarLotesEExcecoes()
    } catch (e: any) {
      setErroGravacao(e?.message ?? 'Falha ao gravar a importação.')
      toast({
        title: 'Erro ao gravar a importação',
        description: e?.message ?? 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setGravando(false)
    }
  }

  const confirmarReversao = async () => {
    if (!loteParaReverter) return
    setRevertendo(true)
    try {
      await reverterImportacaoProfissionais(loteParaReverter.id)
      toast({
        title: 'Lote revertido',
        description: `O lote ${loteParaReverter.codigo ?? ''} foi revertido e registrado na Auditoria.`,
      })
      setLoteParaReverter(null)
      carregarLotesEExcecoes()
    } catch (e: any) {
      toast({
        title: 'Erro ao reverter o lote',
        description: e?.message ?? 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setRevertendo(false)
    }
  }

  return (
    <div className="p-6 space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Importação de Profissionais</h1>
          <p className="text-sm text-slate-600">
            Importa profissionais da planilha XLSX da CAME, atualizando quem já existe por e-mail
            (nunca duplica), gravando até 3 títulos de pós-graduação como formação e atribuindo
            especialidade de atuação quando o casamento com o catálogo for claro.
          </p>
        </div>
        <BotaoAjudaModulo menuKey="importacao_profissionais" />
      </div>

      {/* Upload */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-primary" />
            Arquivo da Planilha (XLSX)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="importacao-arquivo">Arquivo XLSX de profissionais *</Label>
              <input
                ref={inputArquivoRef}
                id="importacao-arquivo"
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => selecionarArquivo(e.target.files?.[0] ?? null)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-0.5 file:text-xs file:font-medium"
              />
            </div>
            <Button onClick={gerarPrevia} disabled={!arquivo || processandoPrevia}>
              {processandoPrevia ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Lendo planilha...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Gerar Pré-visualização
                </>
              )}
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            A aba "Profissionais 2" do arquivo é lida; linhas do mesmo profissional (mesmo e-mail)
            são agrupadas. A gravação só acontece após a pré-visualização ser confirmada.
          </p>
        </CardContent>
      </Card>

      {/* Pré-visualização obrigatória */}
      {previa && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Pré-visualização (NADA foi gravado ainda)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Contagens resumidas */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500 font-medium">Linhas no arquivo</p>
                <p className="text-xl font-bold text-slate-900">{previa.totalLinhas}</p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700 font-medium">Importados</p>
                <p className="text-xl font-bold text-emerald-800">{previa.importados}</p>
              </div>
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
                <p className="text-xs text-sky-700 font-medium">Com especialidade atribuída</p>
                <p className="text-xl font-bold text-sky-800">{previa.comEspecialidadeAtribuida}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs text-amber-700 font-medium">Fora da educação</p>
                <p className="text-xl font-bold text-amber-800">{previa.foraDaEducacao}</p>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-xs text-red-700 font-medium">Em exceção</p>
                <p className="text-xl font-bold text-red-800">{previa.emExcecao}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Ignorados (sem formação/especialidade): {previa.ignorados}. Prévia não distingue
              CRIAR/ATUALIZAR: a decisão é feita no servidor por e-mail (nunca duplica).
            </p>

            {/* Tabela de linhas */}
            <div className="rounded-lg border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Linha</th>
                    <th className="px-3 py-2 text-left font-semibold">Nome</th>
                    <th className="px-3 py-2 text-left font-semibold">E-mail</th>
                    <th className="px-3 py-2 text-left font-semibold">Unidade</th>
                    <th className="px-3 py-2 text-left font-semibold">Formações / Especialidade</th>
                    <th className="px-3 py-2 text-left font-semibold">Exceção</th>
                  </tr>
                </thead>
                <tbody>
                  {previa.linhas.slice(0, 50).map((l) => (
                    <tr key={l._chave} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-1.5 text-slate-500">{l.linha}</td>
                      <td className="px-3 py-1.5 text-slate-800">{l.nome || '—'}</td>
                      <td className="px-3 py-1.5 text-slate-600">{l.email || '—'}</td>
                      <td className="px-3 py-1.5 text-slate-600">{l.unidade_nome || '—'}</td>
                      <td className="px-3 py-1.5 space-y-1">
                        {l.formacoes.length === 0 && <span className="text-slate-400">—</span>}
                        {l.formacoes.map((f, idx) => (
                          <div key={idx} className="flex items-center gap-1.5 flex-wrap">
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${corClassificacao[f.classificacao] ?? ''}`}
                            >
                              {ROTULOS_CLASSIFICACAO[f.classificacao]}
                            </Badge>
                            <span className="text-slate-700">{f.titulo}</span>
                            {f.especialidade && (
                              <Badge variant="outline" className="text-[10px] bg-primary/5">
                                → {f.especialidade}
                              </Badge>
                            )}
                          </div>
                        ))}
                      </td>
                      <td className="px-3 py-1.5">
                        {l.temExcecao ? (
                          <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700">
                            Sim
                          </Badge>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {previa.linhas.length > 50 && (
              <p className="text-xs text-slate-500">
                Mostrando as primeiras 50 linhas de {previa.linhas.length} profissionais agrupados.
              </p>
            )}

            {podeEditar && (
              <div className="flex gap-2 flex-wrap">
                <Button onClick={() => setDialogoGravarAberto(true)} disabled={gravando}>
                  {gravando ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Gravando...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Confirmar Gravação
                    </>
                  )}
                </Button>
                <Button variant="outline" onClick={() => setPrevia(null)} disabled={gravando}>
                  Descartar Pré-visualização
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Erro de leitura do arquivo */}
      {erroPrevia && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert className="w-4 h-4" />
          <AlertTitle>Erro ao ler a planilha</AlertTitle>
          <AlertDescription>{erroPrevia}</AlertDescription>
        </Alert>
      )}

      {/* Erro de gravação */}
      {erroGravacao && (
        <Alert variant="destructive" role="alert">
          <TriangleAlert className="w-4 h-4" />
          <AlertTitle>Erro ao gravar a importação</AlertTitle>
          <AlertDescription>{erroGravacao}</AlertDescription>
        </Alert>
      )}

      {/* Resultado da gravação */}
      {resultadoGravacao && (
        <Alert className="border-emerald-300 bg-emerald-50 text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <AlertTitle>Importação gravada com sucesso</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 space-y-0.5">
              <li>
                Linhas processadas: {resultadoGravacao.importados + resultadoGravacao.atualizados}
              </li>
              <li>Profissionais novos: {resultadoGravacao.importados}</li>
              <li>Profissionais atualizados por e-mail: {resultadoGravacao.atualizados}</li>
              <li>
                Formações gravadas:{' '}
                {resultadoGravacao.formacoes_criadas + resultadoGravacao.formacoes_atualizadas}
              </li>
              <li>Especialidades atribuídas: {resultadoGravacao.especialidades_atribuidas}</li>
              <li>Exceções em lista: {resultadoGravacao.excecoes}</li>
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {/* Lotes recentes (com reversão) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Download className="w-4 h-4 text-primary" />
            Lotes de Importação Recentes
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {carregandoLotes ? (
            <p className="text-sm text-slate-500 flex items-center gap-2" role="status">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando lotes...
            </p>
          ) : lotes.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum lote de importação registrado ainda.</p>
          ) : (
            <div className="rounded-lg border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Lote</th>
                    <th className="px-3 py-2 text-left font-semibold">Arquivo</th>
                    <th className="px-3 py-2 text-left font-semibold">Novos</th>
                    <th className="px-3 py-2 text-left font-semibold">Atualizados</th>
                    <th className="px-3 py-2 text-left font-semibold">Formações</th>
                    <th className="px-3 py-2 text-left font-semibold">Especialidades</th>
                    <th className="px-3 py-2 text-left font-semibold">Exceções</th>
                    <th className="px-3 py-2 text-left font-semibold">Status</th>
                    <th className="px-3 py-2 text-left font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {lotes.map((l) => (
                    <tr key={l.id} className="border-t border-slate-100">
                      <td className="px-3 py-1.5 font-medium text-slate-800">{l.codigo ?? '—'}</td>
                      <td className="px-3 py-1.5 text-slate-600 max-w-[180px] truncate">
                        {l.arquivo_nome}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700">{l.profissionais_novos}</td>
                      <td className="px-3 py-1.5 text-slate-700">{l.profissionais_atualizados}</td>
                      <td className="px-3 py-1.5 text-slate-700">
                        {l.formacoes_criadas + l.formacoes_atualizadas}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700">{l.especialidades_atribuidas}</td>
                      <td className="px-3 py-1.5 text-slate-700">{l.excecoes}</td>
                      <td className="px-3 py-1.5">
                        <Badge
                          variant="outline"
                          className={
                            l.status === 'REVERTIDO'
                              ? 'bg-slate-100 text-slate-500 border-slate-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }
                        >
                          {l.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-1.5">
                        {podeEditar && l.status === 'CONCLUIDO' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setLoteParaReverter(l)}
                            disabled={revertendo}
                            className="gap-1 text-xs"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reverter
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Lista de exceções navegável */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Lista de Exceções da Importação
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {carregandoLotes ? (
            <p className="text-sm text-slate-500 flex items-center gap-2" role="status">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando exceções...
            </p>
          ) : excecoes.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhuma exceção pendente — todas as células da(s) última(s) importação(ões) foram
              classificadas sem problema.
            </p>
          ) : (
            <div className="rounded-lg border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Profissional</th>
                    <th className="px-3 py-2 text-left font-semibold">E-mail</th>
                    <th className="px-3 py-2 text-left font-semibold">Conteúdo original</th>
                    <th className="px-3 py-2 text-left font-semibold">Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {excecoes.map((exc) => (
                    <tr key={exc.id} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-1.5 text-slate-800">{exc.nome_profissional || '—'}</td>
                      <td className="px-3 py-1.5 text-slate-600">
                        {exc.email_profissional || '—'}
                      </td>
                      <td className="px-3 py-1.5 text-slate-700 max-w-[280px]">{exc.original}</td>
                      <td className="px-3 py-1.5 text-slate-600">{exc.motivo || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Diálogo de confirmação da gravação */}
      <Dialog
        open={dialogoGravarAberto}
        onOpenChange={(aberto) => {
          if (!aberto) setDialogoGravarAberto(false)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar a Gravação da Importação</DialogTitle>
            <DialogDescription>
              Confirma a gravação dos profissionais da planilha? Profissionais existentes são
              ATUALIZADOS por e-mail (nunca duplicados) e até 3 formações por profissional são
              gravadas. A operação é registrada na Auditoria e o lote pode ser revertido depois.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialogoGravarAberto(false)}
              disabled={gravando}
            >
              Cancelar
            </Button>
            <Button onClick={confirmarGravacao} disabled={gravando}>
              {gravando ? 'Gravando...' : 'Confirmar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de confirmação da reversão */}
      <Dialog
        open={!!loteParaReverter}
        onOpenChange={(aberto) => {
          if (!aberto) setLoteParaReverter(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverter o Lote de Importação</DialogTitle>
            <DialogDescription>
              Confirma a reversão do lote {loteParaReverter?.codigo ?? ''}? Formações, vínculos de
              especialidade e profissionais NOVOS criados por este lote serão removidos;
              profissionais que já existiam permanecem com seus dados anteriores. A operação é
              registrada na Auditoria.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setLoteParaReverter(null)}
              disabled={revertendo}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmarReversao} disabled={revertendo}>
              {revertendo ? 'Revertendo...' : 'Reverter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
