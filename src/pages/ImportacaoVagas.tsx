import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import { Label } from '@/components/ui/label'
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/use-auth'
import { registrarAuditoria } from '@/services/auditoria'
import { rotuloPeriodoVaga } from '@/services/vagas'
import { PaginacaoTabela, ITENS_POR_PAGINA_PADRAO } from '@/components/PaginacaoTabela'
import {
  PreviaImportacaoVagas,
  ResultadoGravacaoVagas,
  carregarLotesImportacaoVagas,
  gravarImportacaoVagas,
  previaImportacaoVagas,
  reverterImportacaoVagas,
  type LoteImportacaoVagas,
} from '@/services/vagas-importacao'

const ANO_ATUAL = new Date().getFullYear()
const ANOS_LETIVO = [ANO_ATUAL, ANO_ATUAL + 1]

const ImportacaoVagas = () => {
  const { toast } = useToast()
  const { user } = useAuth()
  const inputArquivoRef = useRef<HTMLInputElement>(null)

  const [arquivo, setArquivo] = useState<File | null>(null)
  const [anoLetivo, setAnoLetivo] = useState<string>(String(ANO_ATUAL + 1))
  const [previa, setPrevia] = useState<PreviaImportacaoVagas | null>(null)
  const [carregandoPrevia, setCarregandoPrevia] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoGravacaoVagas | null>(null)
  const [lotes, setLotes] = useState<LoteImportacaoVagas[]>([])
  const [loteReverter, setLoteReverter] = useState<LoteImportacaoVagas | null>(null)
  const [revertendo, setRevertendo] = useState(false)
  const [pagina, setPagina] = useState(1)

  const carregarLotes = useCallback(async () => {
    try {
      const lista = await carregarLotesImportacaoVagas(10)
      setLotes(lista)
      return lista
    } catch {
      return []
    }
  }, [])

  useEffect(() => {
    void carregarLotes()
  }, [carregarLotes])

  const usuarioAtual = useMemo(
    () => ({
      nome: user?.email || 'Sistema',
      email: user?.email || 'sistema@local',
    }),
    [user],
  )

  const linhasComExcecao = useMemo(
    () => previa?.linhas.filter((l) => l.excecoes.length > 0) ?? [],
    [previa],
  )

  /** Matrícula/Nome só aparecem quando a planilha os traz (planilhas antigas). */
  const temMatricula = useMemo(
    () => previa?.linhas.some((l) => l.matricula.trim() || l.nome.trim()) ?? false,
    [previa],
  )

  /** Resumo de exceções por campo (cargo, função, escola, titular/ocupante não resolvido). */
  const excecoesPorCampo = useMemo(() => {
    const contagem = new Map<string, number>()
    for (const l of linhasComExcecao)
      for (const ex of l.excecoes) contagem.set(ex.campo, (contagem.get(ex.campo) ?? 0) + 1)
    return [...contagem.entries()].sort((a, b) => b[1] - a[1])
  }, [linhasComExcecao])

  const linhasPaginadas = useMemo(() => {
    if (!previa) return []
    const inicio = (pagina - 1) * ITENS_POR_PAGINA_PADRAO
    return previa.linhas.slice(inicio, inicio + ITENS_POR_PAGINA_PADRAO)
  }, [previa, pagina])

  const selecionarArquivo = (f: File | null) => {
    if (!f) return
    setArquivo(f)
    setPrevia(null)
    setResultado(null)
    setPagina(1)
  }

  const gerarPrevia = async () => {
    if (!arquivo) {
      toast({
        title: 'Selecione o arquivo XLSX antes de gerar a pré-visualização.',
        variant: 'destructive',
      })
      return
    }
    setCarregandoPrevia(true)
    setResultado(null)
    try {
      const p = await previaImportacaoVagas(arquivo)
      setPrevia(p)
      setPagina(1)
      // ANO_LETIVO da coluna é a sugestão padrão; o usuário pode trocar depois.
      if (p.anoLetivoSugerido) setAnoLetivo(String(p.anoLetivoSugerido))
      toast({
        title: 'Pré-visualização gerada',
        description: `${p.totalLinhas} linha(s) — ${p.comFuncao} com função, ${p.semFuncaoSoTurma} só turma, ${p.comOcupante} com ocupante resolvido, ${p.excecoes} em exceção.`,
      })
    } catch (e) {
      toast({
        title: 'Erro ao ler o arquivo',
        description: e instanceof Error ? e.message : 'Verifique se o arquivo é um XLSX válido.',
        variant: 'destructive',
      })
    } finally {
      setCarregandoPrevia(false)
    }
  }

  const gravar = async () => {
    if (!previa) return
    setGravando(true)
    try {
      const r = await gravarImportacaoVagas(previa, Number(anoLetivo), usuarioAtual)
      if (!r.sucesso || !r.resultado) {
        toast({ title: 'Erro na gravação', description: r.erro, variant: 'destructive' })
        return
      }
      setResultado(r.resultado)
      setPrevia(null)
      setArquivo(null)
      if (inputArquivoRef.current) inputArquivoRef.current.value = ''
      await carregarLotes()
      await registrarAuditoria({
        entidade: 'Importação de Vagas',
        acao: 'Gravação',
        descricao: `Confirmação da importação do arquivo "${previa.arquivoNome}" (lote ${r.resultado.lote_id}).`,
        detalhes: { ...r.resultado },
      })
      toast({
        title: 'Importação gravada',
        description: `${r.resultado.vagas_novas} vaga(s) nova(s), ${r.resultado.vagas_atualizadas} atualizada(s), ${r.resultado.excecoes} exceção(ões).`,
      })
    } finally {
      setGravando(false)
    }
  }

  const reverter = async () => {
    if (!loteReverter) return
    setRevertendo(true)
    try {
      const r = await reverterImportacaoVagas(loteReverter.id, usuarioAtual)
      if (!r.sucesso) {
        toast({ title: 'Erro na reversão', description: r.erro, variant: 'destructive' })
        return
      }
      await carregarLotes()
      await registrarAuditoria({
        entidade: 'Importação de Vagas',
        acao: 'Reversão',
        descricao: `Reversão do lote ${loteReverter.codigo} — ${r.vagasRemovidas ?? 0} vaga(s) removida(s).`,
        detalhes: { lote_id: loteReverter.id, vagas_removidas: r.vagasRemovidas ?? 0 },
      })
      toast({
        title: 'Lote revertido',
        description: `${r.vagasRemovidas ?? 0} vaga(s) removida(s).`,
      })
    } finally {
      setRevertendo(false)
      setLoteReverter(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Importação de Vagas 2026</h1>
          <p className="text-sm text-muted-foreground">
            Importação do arquivo XLSX da Câmbé com pré-visualização obrigatória, exceções e lote
            reversível.
          </p>
        </div>
        <BotaoAjudaModulo menuKey="importacao_vagas" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-5 w-5" /> Arquivo e ano letivo
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="arquivo-vagas">Arquivo XLSX</Label>
              <Input
                id="arquivo-vagas"
                ref={inputArquivoRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => selecionarArquivo(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ano-letivo-vagas">Ano letivo</Label>
              <Select value={anoLetivo} onValueChange={setAnoLetivo}>
                <SelectTrigger id="ano-letivo-vagas">
                  <SelectValue placeholder="Selecione o ano letivo" />
                </SelectTrigger>
                <SelectContent>
                  {ANOS_LETIVO.map((a) => (
                    <SelectItem key={a} value={String(a)}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <Button onClick={gerarPrevia} disabled={!arquivo || carregandoPrevia}>
                {carregandoPrevia ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                Gerar pré-visualização
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {resultado && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Importação gravada</AlertTitle>
          <AlertDescription>
            {resultado.total_linhas} linha(s) processada(s): {resultado.vagas_novas} vaga(s)
            nova(s), {resultado.vagas_atualizadas} atualizada(s), {resultado.sem_funcao} sem função,{' '}
            {resultado.sem_profissional} sem profissional, {resultado.excecoes} exceção(ões).
          </AlertDescription>
        </Alert>
      )}

      {previa && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contagens da pré-visualização</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Total de linhas</p>
                <p className="text-2xl font-bold">{previa.totalLinhas}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Com função</p>
                <p className="text-2xl font-bold">{previa.comFuncao}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Sem função (só turma)</p>
                <p className="text-2xl font-bold">{previa.semFuncaoSoTurma}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Com ocupante resolvido</p>
                <p className="text-2xl font-bold">{previa.comOcupante}</p>
              </div>
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950">
                <p className="text-xs text-muted-foreground">Em exceção</p>
                <p className="text-2xl font-bold text-amber-700 dark:text-amber-400">
                  {previa.excecoes}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Linhas importadas ({previa.linhas.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Linha</TableHead>
                      {temMatricula && <TableHead>Matrícula</TableHead>}
                      {temMatricula && <TableHead>Nome</TableHead>}
                      <TableHead>Código</TableHead>
                      <TableHead>Escola</TableHead>
                      <TableHead>Cargo (original → resolvido)</TableHead>
                      <TableHead>Função (original → resolvida)</TableHead>
                      <TableHead>Turma</TableHead>
                      <TableHead>Período</TableHead>
                      <TableHead>Titular</TableHead>
                      <TableHead>Ocupante</TableHead>
                      <TableHead>Status (planilha → vaga)</TableHead>
                      <TableHead className="w-24">Situação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {linhasPaginadas.map((l) => (
                      <TableRow
                        key={`${l.linha}-${l.nome}`}
                        className={
                          l.excecoes.length > 0 ? 'bg-amber-50/70 dark:bg-amber-950/40' : undefined
                        }
                      >
                        <TableCell>{l.linha}</TableCell>
                        {temMatricula && <TableCell>{l.matricula}</TableCell>}
                        {temMatricula && (
                          <TableCell className="max-w-48 truncate">{l.nome}</TableCell>
                        )}
                        <TableCell className="max-w-28 font-mono text-xs">
                          {l.codigo || '—'}
                        </TableCell>
                        <TableCell className="max-w-40 truncate">{l.escola}</TableCell>
                        <TableCell>
                          <div className="text-sm">{l.cargoOriginal || '—'}</div>
                          {l.cargoResolvido && (
                            <div className="text-xs text-muted-foreground">
                              → {l.cargoResolvido}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">{l.funcaoOriginal || '—'}</div>
                          {l.funcaoResolvida && (
                            <div className="text-xs text-muted-foreground">
                              → {l.funcaoResolvida}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>{l.turma || '—'}</TableCell>
                        <TableCell>{rotuloPeriodoVaga(l.periodo)}</TableCell>
                        <TableCell className="max-w-44">
                          <div className="truncate text-sm">{l.titularNome || '—'}</div>
                          {l.titularResolvido && l.titularResolvido !== l.titularNome && (
                            <div className="truncate text-xs text-muted-foreground">
                              → {l.titularResolvido}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="max-w-44">
                          <div className="truncate text-sm">{l.ocupanteNome || '—'}</div>
                          {l.ocupanteResolvido && l.ocupanteResolvido !== l.ocupanteNome && (
                            <div className="truncate text-xs text-muted-foreground">
                              → {l.ocupanteResolvido}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="whitespace-nowrap text-xs">
                            {l.statusPlanilha || '—'}{' '}
                            <span className="text-muted-foreground">→</span>{' '}
                            <Badge
                              variant={l.statusResultante === 'OCUPADA' ? 'default' : 'secondary'}
                            >
                              {l.statusResultante === 'OCUPADA' ? 'Ocupada' : 'Aberta'}
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell>
                          {l.excecoes.length > 0 ? (
                            <Badge variant="destructive">Exceção</Badge>
                          ) : l.funcaoResolvida ? (
                            <Badge variant="secondary">OK</Badge>
                          ) : (
                            <Badge variant="outline">Só turma</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {linhasPaginadas.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={temMatricula ? 12 : 10}
                          className="text-center text-sm text-muted-foreground"
                        >
                          Nenhuma linha carregada.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <PaginacaoTabela
                paginaAtual={pagina}
                onMudarPagina={setPagina}
                totalRegistros={previa.linhas.length}
                rotuloItens="linhas"
              />
            </CardContent>
          </Card>

          {linhasComExcecao.length > 0 && (
            <Card className="border-amber-300 dark:border-amber-700">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" /> Exceções ({linhasComExcecao.length})
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {excecoesPorCampo.map(([campo, qtd]) => `${campo}: ${qtd}`).join(' · ')}
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {linhasComExcecao.map((l) => (
                  <div
                    key={`exc-${l.linha}-${l.nome}`}
                    className="rounded-md border border-amber-200 bg-amber-50/60 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40"
                  >
                    <p className="font-medium">
                      Linha {l.linha} — {l.ocupanteNome || l.titularNome || l.nome || '(sem nome)'}
                      {l.escola ? ` · ${l.escola}` : ''}
                      {l.codigo ? ` · ${l.codigo}` : ''}
                    </p>
                    {l.excecoes.map((ex, i) => (
                      <p key={i} className="text-muted-foreground">
                        <span className="font-medium">{ex.campo}:</span> "{ex.original}" —{' '}
                        {ex.motivo}
                      </p>
                    ))}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="flex justify-end">
            <Button onClick={gravar} disabled={gravando || previa.excecoes > 0}>
              {gravando ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              )}
              Confirmar importação
            </Button>
          </div>
        </>
      )}

      {lotes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Últimos lotes</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Arquivo</TableHead>
                  <TableHead>Linhas</TableHead>
                  <TableHead>Novas</TableHead>
                  <TableHead>Atualizadas</TableHead>
                  <TableHead>Exceções</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lotes.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-mono text-xs">{l.codigo}</TableCell>
                    <TableCell className="max-w-48 truncate">{l.arquivo_nome}</TableCell>
                    <TableCell>{l.total_linhas}</TableCell>
                    <TableCell>{l.vagas_novas}</TableCell>
                    <TableCell>{l.vagas_atualizadas}</TableCell>
                    <TableCell>{l.excecoes}</TableCell>
                    <TableCell>
                      <Badge variant={l.status === 'CONCLUIDO' ? 'secondary' : 'outline'}>
                        {l.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {l.status === 'CONCLUIDO' && (
                        <Button variant="outline" size="sm" onClick={() => setLoteReverter(l)}>
                          <RotateCcw className="mr-1 h-3 w-3" /> Reverter
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!loteReverter} onOpenChange={(open) => !open && setLoteReverter(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverter lote {loteReverter?.codigo}</DialogTitle>
            <DialogDescription>
              Esta ação remove as vagas criadas pelo lote {loteReverter?.codigo} (
              {loteReverter?.arquivo_nome}). As vagas que apenas foram atualizadas pela reimportação
              permanecem. A ação é registrada na auditoria.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLoteReverter(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={reverter} disabled={revertendo}>
              {revertendo ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-2 h-4 w-4" />
              )}
              Confirmar reversão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ImportacaoVagas
