import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Pencil, Search, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import BotaoAjudaModulo from '@/components/BotaoAjudaModulo'
import PaginacaoTabela, { ITENS_POR_PAGINA_PADRAO } from '@/components/PaginacaoTabela'
import {
  PROCESSOS_OCUPACAO,
  ROTULOS_PROCESSO_OCUPACAO,
  ROTULOS_ANEXO_OCUPACAO,
  listarTodasInscricoesGestao,
  listarFuncoesDoEdital,
  validarEdicaoInscricao,
  salvarEdicaoInscricaoGestao,
  excluirInscricaoGestao,
  obterUrlAnexoGestao,
} from '@/services/gestao-inscritos-edital'
import type {
  InscricaoGestaoRow,
  ProcessoOcupacaoValor,
  FuncaoVinculadaEdital,
} from '@/services/gestao-inscritos-edital'
import type { AnexoOcupacaoRegistro } from '@/services/inscricao-ocupacao-funcoes'

const STATUS_EXCLUIDA = 'EXCLUIDA'

function badgeStatus(status: string) {
  if (status === STATUS_EXCLUIDA) return <Badge variant="destructive">Excluída</Badge>
  if (status === 'CANCELADA') return <Badge variant="outline">Cancelada</Badge>
  return <Badge variant="secondary">Ativa</Badge>
}

function rotulosProcessos(processos: string[] | null): string {
  if (!processos || processos.length === 0) return '—'
  return processos.map((p) => ROTULOS_PROCESSO_OCUPACAO[p as ProcessoOcupacaoValor] ?? p).join(', ')
}

function formatarData(valor: string | null): string {
  if (!valor) return '—'
  const d = new Date(valor)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

interface FormEdicao {
  nota_ficha_avaliacao: string
  faltas_injustificadas_ano: string
  pos_graduacao_eja: boolean
  carga_horaria_pos_eja: string
  instituicao_credenciada_mec: string
  regime_adaptacao: boolean
  processoValores: ProcessoOcupacaoValor[]
  funcaoIds: string[]
}

function formDeRow(row: InscricaoGestaoRow): FormEdicao {
  return {
    nota_ficha_avaliacao:
      row.nota_ficha_avaliacao === null || row.nota_ficha_avaliacao === undefined
        ? ''
        : String(row.nota_ficha_avaliacao),
    faltas_injustificadas_ano:
      row.faltas_injustificadas_ano === null || row.faltas_injustificadas_ano === undefined
        ? ''
        : String(row.faltas_injustificadas_ano),
    pos_graduacao_eja: row.pos_graduacao_eja,
    carga_horaria_pos_eja:
      row.carga_horaria_pos_eja === null || row.carga_horaria_pos_eja === undefined
        ? ''
        : String(row.carga_horaria_pos_eja),
    instituicao_credenciada_mec: row.instituicao_credenciada_mec ?? '',
    regime_adaptacao: row.regime_adaptacao,
    processoValores: (row.processos ?? []) as ProcessoOcupacaoValor[],
    funcaoIds: row.funcoes_escolhidas_ids ?? [],
  }
}

function snapshotDeRow(row: InscricaoGestaoRow): Record<string, unknown> {
  return {
    identificador: row.identificador,
    edital: `${row.edital_identificador ?? ''} ${row.edital_titulo}`.trim(),
    candidato: row.nome,
    email: row.email,
    nota_ficha_avaliacao: row.nota_ficha_avaliacao,
    faltas_injustificadas_ano: row.faltas_injustificadas_ano,
    pos_graduacao_eja: row.pos_graduacao_eja,
    carga_horaria_pos_eja: row.carga_horaria_pos_eja,
    instituicao_credenciada_mec: row.instituicao_credenciada_mec,
    regime_adaptacao: row.regime_adaptacao,
    status: row.status,
    processos: row.processos ?? [],
    funcoes_escolhidas: row.funcoes_escolhidas ?? [],
  }
}

export default function GestaoInscritosEdital() {
  const { toast } = useToast()

  const [carregando, setCarregando] = useState(true)
  const [rows, setRows] = useState<InscricaoGestaoRow[]>([])
  const [filtroEdital, setFiltroEdital] = useState<string>('todos')
  const [busca, setBusca] = useState('')
  const [mostrarExcluidas, setMostrarExcluidas] = useState(false)
  const [pagina, setPagina] = useState(1)

  // Edição
  const [rowEdicao, setRowEdicao] = useState<InscricaoGestaoRow | null>(null)
  const [form, setForm] = useState<FormEdicao | null>(null)
  const [funcoesEdital, setFuncoesEdital] = useState<FuncaoVinculadaEdital[]>([])
  const [salvando, setSalvando] = useState(false)

  // Exclusão
  const [rowExclusao, setRowExclusao] = useState<InscricaoGestaoRow | null>(null)
  const [justificativa, setJustificativa] = useState('')
  const [erroJustificativa, setErroJustificativa] = useState('')
  const [excluindo, setExcluindo] = useState(false)

  const editaisDisponiveis = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const r of rows) {
      if (!mapa.has(r.edital_id)) {
        mapa.set(r.edital_id, `${r.edital_identificador ?? ''} — ${r.edital_titulo}`)
      }
    }
    return Array.from(mapa.entries())
  }, [rows])

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return rows.filter((r) => {
      if (filtroEdital !== 'todos' && r.edital_id !== filtroEdital) return false
      if (!mostrarExcluidas && r.status === STATUS_EXCLUIDA) return false
      if (termo) {
        const nome = (r.nome ?? '').toLowerCase()
        const email = (r.email ?? '').toLowerCase()
        if (!nome.includes(termo) && !email.includes(termo)) return false
      }
      return true
    })
  }, [rows, filtroEdital, busca, mostrarExcluidas])

  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / ITENS_POR_PAGINA_PADRAO))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const linhasPagina = useMemo(() => {
    const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA_PADRAO
    return filtradas.slice(inicio, inicio + ITENS_POR_PAGINA_PADRAO)
  }, [filtradas, paginaAtual])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const dados = await listarTodasInscricoesGestao()
      setRows(dados)
    } catch (e) {
      toast({
        title: 'Erro ao carregar inscrições',
        description: e instanceof Error ? e.message : String(e),
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    setPagina(1)
  }, [filtroEdital, busca, mostrarExcluidas])

  const abrirEdicao = useCallback(async (row: InscricaoGestaoRow) => {
    setRowEdicao(row)
    setForm(formDeRow(row))
    setFuncoesEdital([])
    try {
      const funcoes = await listarFuncoesDoEdital(row.edital_id)
      setFuncoesEdital(funcoes)
    } catch {
      // Formulário continua aberto; funções escolhidas atuais permanecem marcadas.
    }
  }, [])

  const fecharEdicao = () => {
    setRowEdicao(null)
    setForm(null)
    setFuncoesEdital([])
  }

  const salvarEdicao = async () => {
    if (!rowEdicao || !form) return
    const dados = {
      nota_ficha_avaliacao:
        form.nota_ficha_avaliacao.trim() === '' ? null : Number(form.nota_ficha_avaliacao),
      faltas_injustificadas_ano:
        form.faltas_injustificadas_ano.trim() === ''
          ? null
          : Number(form.faltas_injustificadas_ano),
      pos_graduacao_eja: form.pos_graduacao_eja,
      carga_horaria_pos_eja:
        form.pos_graduacao_eja && form.carga_horaria_pos_eja.trim() !== ''
          ? Number(form.carga_horaria_pos_eja)
          : null,
      instituicao_credenciada_mec: form.instituicao_credenciada_mec,
      regime_adaptacao: form.regime_adaptacao,
      processoValores: form.processoValores,
      funcaoIds: form.funcaoIds,
    }
    const erro = validarEdicaoInscricao(dados)
    if (erro) {
      toast({ title: 'Validação', description: erro, variant: 'destructive' })
      return
    }
    const antes = snapshotDeRow(rowEdicao)
    setSalvando(true)
    try {
      await salvarEdicaoInscricaoGestao({
        id: rowEdicao.id,
        identificador: rowEdicao.identificador,
        dadosAntes: antes,
        dadosDepois: {
          ...antes,
          nota_ficha_avaliacao: dados.nota_ficha_avaliacao,
          faltas_injustificadas_ano: dados.faltas_injustificadas_ano,
          pos_graduacao_eja: dados.pos_graduacao_eja,
          carga_horaria_pos_eja: dados.carga_horaria_pos_eja,
          instituicao_credenciada_mec: dados.instituicao_credenciada_mec || null,
          regime_adaptacao: dados.regime_adaptacao,
          processos: dados.processoValores,
          funcoes_escolhidas_ids: dados.funcaoIds,
        },
        nota_ficha_avaliacao: dados.nota_ficha_avaliacao,
        faltas_injustificadas_ano: dados.faltas_injustificadas_ano,
        pos_graduacao_eja: dados.pos_graduacao_eja,
        carga_horaria_pos_eja: dados.carga_horaria_pos_eja,
        instituicao_credenciada_mec: dados.instituicao_credenciada_mec || null,
        regime_adaptacao: dados.regime_adaptacao,
        processoValores: dados.processoValores,
        funcaoIds: dados.funcaoIds,
      })
      toast({ title: 'Inscrição atualizada com sucesso.' })
      fecharEdicao()
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao salvar',
        description: e instanceof Error ? e.message : String(e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const abrirExclusao = (row: InscricaoGestaoRow) => {
    setRowExclusao(row)
    setJustificativa('')
    setErroJustificativa('')
  }

  const confirmarExclusao = async () => {
    if (!rowExclusao) return
    if (!justificativa.trim()) {
      setErroJustificativa('A justificativa é obrigatória para excluir a inscrição.')
      return
    }
    setExcluindo(true)
    try {
      await excluirInscricaoGestao(rowExclusao, justificativa, snapshotDeRow(rowExclusao))
      toast({ title: 'Inscrição excluída (logicamente) com sucesso.' })
      setRowExclusao(null)
      setJustificativa('')
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao excluir',
        description: e instanceof Error ? e.message : String(e),
        variant: 'destructive',
      })
    } finally {
      setExcluindo(false)
    }
  }

  const abrirAnexo = async (anexo: AnexoOcupacaoRegistro) => {
    try {
      const url = await obterUrlAnexoGestao(anexo.caminho)
      if (url) window.open(url, '_blank', 'noopener')
      else
        toast({
          title: 'Não foi possível gerar o link do anexo.',
          variant: 'destructive',
        })
    } catch {
      toast({ title: 'Erro ao gerar o link do anexo.', variant: 'destructive' })
    }
  }

  const toggleProcesso = (p: ProcessoOcupacaoValor) => {
    setForm((f) => {
      if (!f) return f
      const tem = f.processoValores.includes(p)
      return {
        ...f,
        processoValores: tem ? f.processoValores.filter((x) => x !== p) : [...f.processoValores, p],
      }
    })
  }

  const toggleFuncao = (id: string) => {
    setForm((f) => {
      if (!f) return f
      const tem = f.funcaoIds.includes(id)
      return {
        ...f,
        funcaoIds: tem ? f.funcaoIds.filter((x) => x !== id) : [...f.funcaoIds, id],
      }
    })
  }

  // Anexos da inscrição em edição (somente leitura), carregados por inscrição.
  const [anexosEdicao, setAnexosEdicao] = useState<AnexoOcupacaoRegistro[]>([])

  useEffect(() => {
    let ativo = true
    const carregarAnexos = async () => {
      if (!rowEdicao) {
        setAnexosEdicao([])
        return
      }
      try {
        const { data } = await supabase
          .from('inscricoes_ocupacao_anexos')
          .select('*')
          .eq('inscricao_id', rowEdicao.id)
          .order('created_at', { ascending: true })
        if (ativo) setAnexosEdicao((data ?? []) as AnexoOcupacaoRegistro[])
      } catch {
        if (ativo) setAnexosEdicao([])
      }
    }
    void carregarAnexos()
    return () => {
      ativo = false
    }
  }, [rowEdicao])

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Gestão de Inscritos por Edital</h1>
          <p className="text-sm text-muted-foreground">
            Edite ou exclua (logicamente) inscrições de candidatos nos editais de ocupação de
            funções.
          </p>
        </div>
        <BotaoAjudaModulo menuKey="gestao_inscritos_edital" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filtros</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="filtro-edital">Edital</Label>
            <Select value={filtroEdital} onValueChange={setFiltroEdital}>
              <SelectTrigger id="filtro-edital">
                <SelectValue placeholder="Todos os editais" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os editais</SelectItem>
                {editaisDisponiveis.map(([id, rotulo]) => (
                  <SelectItem key={id} value={id}>
                    {rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="busca-candidato">Buscar candidato</Label>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="busca-candidato"
                className="pl-8"
                placeholder="Nome ou e-mail"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-end space-x-2 pb-1">
            <Checkbox
              id="mostrar-excluidas"
              checked={mostrarExcluidas}
              onCheckedChange={(v) => setMostrarExcluidas(v === true)}
            />
            <Label htmlFor="mostrar-excluidas" className="cursor-pointer">
              Mostrar excluídas
            </Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 p-8">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Carregando inscrições…</span>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Inscrição</TableHead>
                    <TableHead>Edital</TableHead>
                    <TableHead>Candidato</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Funções</TableHead>
                    <TableHead>Processos</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhasPagina.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                        Nenhuma inscrição encontrada com os filtros atuais.
                      </TableCell>
                    </TableRow>
                  ) : (
                    linhasPagina.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-medium">{row.identificador}</TableCell>
                        <TableCell>
                          {row.edital_identificador} — {row.edital_titulo}
                        </TableCell>
                        <TableCell>{row.nome ?? '—'}</TableCell>
                        <TableCell>{row.email ?? '—'}</TableCell>
                        <TableCell>{row.funcoes_escolhidas?.join(', ') || '—'}</TableCell>
                        <TableCell>{rotulosProcessos(row.processos)}</TableCell>
                        <TableCell>{badgeStatus(row.status)}</TableCell>
                        <TableCell>{formatarData(row.data_inscricao)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Editar inscrição ${row.identificador}`}
                              onClick={() => void abrirEdicao(row)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              aria-label={`Excluir inscrição ${row.identificador}`}
                              onClick={() => abrirExclusao(row)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <div className="p-4">
                <PaginacaoTabela
                  paginaAtual={paginaAtual}
                  totalPaginas={totalPaginas}
                  totalItens={filtradas.length}
                  itensPorPagina={ITENS_POR_PAGINA_PADRAO}
                  onPageChange={setPagina}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Dialog de edição */}
      <Dialog open={!!rowEdicao} onOpenChange={(o) => !o && fecharEdicao()}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar inscrição {rowEdicao?.identificador ?? ''}</DialogTitle>
            <DialogDescription>
              {rowEdicao?.nome} — {rowEdicao?.edital_identificador} {rowEdicao?.edital_titulo}
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 py-2">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="nota-ficha">Nota da ficha de avaliação</Label>
                  <Input
                    id="nota-ficha"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.nota_ficha_avaliacao}
                    onChange={(e) =>
                      setForm((f) => (f ? { ...f, nota_ficha_avaliacao: e.target.value } : f))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="faltas">Faltas injustificadas no ano</Label>
                  <Input
                    id="faltas"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={form.faltas_injustificadas_ano}
                    onChange={(e) =>
                      setForm((f) => (f ? { ...f, faltas_injustificadas_ano: e.target.value } : f))
                    }
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="pos-eja"
                  checked={form.pos_graduacao_eja}
                  onCheckedChange={(v) =>
                    setForm((f) => (f ? { ...f, pos_graduacao_eja: v === true } : f))
                  }
                />
                <Label htmlFor="pos-eja" className="cursor-pointer">
                  Possui pós-graduação em EJA
                </Label>
              </div>

              {form.pos_graduacao_eja && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="carga-eja">Carga horária da pós (mín. 360h)</Label>
                    <Input
                      id="carga-eja"
                      type="number"
                      min="360"
                      inputMode="numeric"
                      value={form.carga_horaria_pos_eja}
                      onChange={(e) =>
                        setForm((f) => (f ? { ...f, carga_horaria_pos_eja: e.target.value } : f))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="instituicao">Instituição credenciada pelo MEC</Label>
                    <Input
                      id="instituicao"
                      value={form.instituicao_credenciada_mec}
                      onChange={(e) =>
                        setForm((f) =>
                          f ? { ...f, instituicao_credenciada_mec: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="regime-adaptacao"
                  checked={form.regime_adaptacao}
                  onCheckedChange={(v) =>
                    setForm((f) => (f ? { ...f, regime_adaptacao: v === true } : f))
                  }
                />
                <Label htmlFor="regime-adaptacao" className="cursor-pointer">
                  Regime de adaptação
                </Label>
              </div>

              <div className="space-y-2">
                <Label>Funções escolhidas</Label>
                <div className="rounded-md border p-3">
                  {(funcoesEdital.length > 0
                    ? funcoesEdital
                    : (form.funcaoIds.map((id) => ({ id, nome: id })) as FuncaoVinculadaEdital[])
                  ).map((f) => (
                    <div key={f.id} className="flex items-center space-x-2 py-1">
                      <Checkbox
                        id={`funcao-${f.id}`}
                        checked={form.funcaoIds.includes(f.id)}
                        onCheckedChange={() => toggleFuncao(f.id)}
                      />
                      <Label htmlFor={`funcao-${f.id}`} className="cursor-pointer">
                        {f.nome}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Processos seletivos</Label>
                <div className="rounded-md border p-3">
                  {PROCESSOS_OCUPACAO.map((p) => (
                    <div key={p} className="flex items-center space-x-2 py-1">
                      <Checkbox
                        id={`proc-${p}`}
                        checked={form.processoValores.includes(p)}
                        onCheckedChange={() => toggleProcesso(p)}
                      />
                      <Label htmlFor={`proc-${p}`} className="cursor-pointer">
                        {ROTULOS_PROCESSO_OCUPACAO[p]}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Anexos existentes (somente leitura)</Label>
                {anexosEdicao.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhum anexo registrado nesta inscrição.
                  </p>
                ) : (
                  <ul className="list-inside list-disc text-sm">
                    {anexosEdicao.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          className="text-primary underline"
                          onClick={() => void abrirAnexo(a)}
                        >
                          {a.nome_arquivo ?? ROTULOS_ANEXO_OCUPACAO[a.tipo_anexo] ?? a.tipo_anexo}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={fecharEdicao} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={() => void salvarEdicao()} disabled={salvando}>
              {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de exclusão lógica */}
      <Dialog open={!!rowExclusao} onOpenChange={(o) => !o && setRowExclusao(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Excluir inscrição {rowExclusao?.identificador ?? ''}</DialogTitle>
            <DialogDescription>
              A exclusão é lógica: o status passa a EXCLUIDA e a inscrição sai da listagem padrão do
              candidato. Esta ação é registrada na auditoria.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="justificativa-exclusao">
              Justificativa da exclusão <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="justificativa-exclusao"
              rows={4}
              placeholder="Informe o motivo da exclusão (obrigatório)"
              value={justificativa}
              onChange={(e) => {
                setJustificativa(e.target.value)
                if (e.target.value.trim()) setErroJustificativa('')
              }}
            />
            {erroJustificativa && <p className="text-sm text-destructive">{erroJustificativa}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRowExclusao(null)} disabled={excluindo}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void confirmarExclusao()}
              disabled={excluindo}
            >
              {excluindo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar exclusão
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
