import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import { PaginacaoTabela, ITENS_POR_PAGINA_PADRAO } from '@/components/PaginacaoTabela'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/use-auth'
import { ANOS_LETIVOS } from '@/pages/Etapas'
import {
  baixarArquivoEdital,
  deleteEditalMovimentacao,
  EditalMovimentacao,
  getCargosParaEdital,
  getEditaisMovimentacao,
  CargoEditalOpcao,
  salvarEditalMovimentacao,
  validarArquivoEdital,
} from '@/services/editais-movimentacao'

/**
 * Tela do cadastro de Editais de Movimentação (Cadastros Mestres).
 * Mesmos padrões da tela de Excedentes da Distribuição: dialog de formulário,
 * tabela com busca e paginação, exclusão com confirmação e modal de detalhe.
 */

interface FormularioEdital {
  id?: string
  identificador?: string
  ano_letivo: string
  numero_edital: string
  data_inicio_inscricao_educacao_especial: string
  data_termino_inscricao_educacao_especial: string
  data_inicio_inscricao_geral: string
  data_termino_inscricao_geral: string
  cargo_ids: string[]
  arquivo: File | null
}

/** Converte 'AAAA-MM-DD' (tipo date do Postgres) para dd/mm/aaaa. */
function formatarDataBR(valor?: string | null): string {
  if (!valor) return '—'
  const [ano, mes, dia] = valor.slice(0, 10).split('-')
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : '—'
}

/** Tamanho legível (KB/MB) do arquivo do edital. */
function formatarTamanho(bytes?: number | null): string {
  if (!bytes && bytes !== 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const FORMULARIO_VAZIO: FormularioEdital = {
  ano_letivo: '',
  numero_edital: '',
  data_inicio_inscricao_educacao_especial: '',
  data_termino_inscricao_educacao_especial: '',
  data_inicio_inscricao_geral: '',
  data_termino_inscricao_geral: '',
  cargo_ids: [],
  arquivo: null,
}

export default function EditaisMovimentacao() {
  const { toast } = useToast()
  const { isAdmin, canEdit } = useAuth()
  const podeEditar = isAdmin || canEdit('editais_movimentacao')

  const [registros, setRegistros] = useState<EditalMovimentacao[]>([])
  const [cargos, setCargos] = useState<CargoEditalOpcao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtroTexto, setFiltroTexto] = useState('')
  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [formulario, setFormulario] = useState<FormularioEdital>(FORMULARIO_VAZIO)
  const [erroFormulario, setErroFormulario] = useState<string | null>(null)
  const [exclusaoPendente, setExclusaoPendente] = useState<EditalMovimentacao | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [detalhe, setDetalhe] = useState<EditalMovimentacao | null>(null)
  const [paginaAtual, setPaginaAtual] = useState(1)

  useEffect(() => {
    carregar()
    getCargosParaEdital()
      .then(setCargos)
      .catch((e: any) =>
        toast({
          title: 'Erro ao carregar cargos',
          description: e?.message ?? 'Tente novamente.',
          variant: 'destructive',
        }),
      )
  }, [])

  const carregar = async () => {
    setCarregando(true)
    try {
      setRegistros(await getEditaisMovimentacao())
    } catch (e: any) {
      toast({
        title: 'Erro ao carregar editais',
        description: e?.message ?? 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  const listaFiltrada = useMemo(() => {
    const texto = filtroTexto.trim().toLowerCase()
    if (texto === '') return registros
    return registros.filter(
      (r) =>
        r.identificador.toLowerCase().includes(texto) ||
        String(r.ano_letivo).includes(texto) ||
        r.numero_edital.toLowerCase().includes(texto) ||
        (r.cargos || []).some((c) => c.nome.toLowerCase().includes(texto)),
    )
  }, [registros, filtroTexto])

  const itensPorPagina = ITENS_POR_PAGINA_PADRAO
  const totalPaginas = Math.max(1, Math.ceil(listaFiltrada.length / itensPorPagina))
  const paginaAtualEfetiva = Math.min(paginaAtual, totalPaginas)
  const itensPaginados = useMemo(
    () =>
      listaFiltrada.slice(
        (paginaAtualEfetiva - 1) * itensPorPagina,
        paginaAtualEfetiva * itensPorPagina,
      ),
    [listaFiltrada, paginaAtualEfetiva, itensPorPagina],
  )

  const abrirCriacao = () => {
    setFormulario(FORMULARIO_VAZIO)
    setErroFormulario(null)
    setDialogoAberto(true)
  }

  const abrirEdicao = (r: EditalMovimentacao) => {
    setFormulario({
      id: r.id,
      identificador: r.identificador,
      ano_letivo: String(r.ano_letivo),
      numero_edital: r.numero_edital,
      data_inicio_inscricao_educacao_especial: r.data_inicio_inscricao_educacao_especial,
      data_termino_inscricao_educacao_especial: r.data_termino_inscricao_educacao_especial,
      data_inicio_inscricao_geral: r.data_inicio_inscricao_geral,
      data_termino_inscricao_geral: r.data_termino_inscricao_geral,
      cargo_ids: (r.cargos || []).map((c) => c.id),
      arquivo: null,
    })
    setErroFormulario(null)
    setDialogoAberto(true)
  }

  const toggleCargo = (cargoId: string) => {
    setErroFormulario(null)
    setFormulario((atual) => ({
      ...atual,
      cargo_ids: atual.cargo_ids.includes(cargoId)
        ? atual.cargo_ids.filter((c) => c !== cargoId)
        : [...atual.cargo_ids, cargoId],
    }))
  }

  const escolherArquivo = (file: File | null) => {
    setErroFormulario(null)
    if (!file) return
    const erro = validarArquivoEdital(file)
    if (erro) {
      setErroFormulario(erro)
      return
    }
    setFormulario((atual) => ({ ...atual, arquivo: file }))
  }

  const salvar = async () => {
    setErroFormulario(null)
    if (!formulario.ano_letivo) {
      setErroFormulario('Informe o Ano Letivo.')
      return
    }
    if (!formulario.numero_edital.trim()) {
      setErroFormulario('Informe o Número do Edital.')
      return
    }
    if (!formulario.cargo_ids.length) {
      setErroFormulario('Selecione ao menos um Cargo do Edital.')
      return
    }
    setSalvando(true)
    try {
      const { identificador } = await salvarEditalMovimentacao({
        id: formulario.id,
        ano_letivo: Number(formulario.ano_letivo),
        numero_edital: formulario.numero_edital,
        data_inicio_inscricao_educacao_especial: formulario.data_inicio_inscricao_educacao_especial,
        data_termino_inscricao_educacao_especial:
          formulario.data_termino_inscricao_educacao_especial,
        data_inicio_inscricao_geral: formulario.data_inicio_inscricao_geral,
        data_termino_inscricao_geral: formulario.data_termino_inscricao_geral,
        cargo_ids: formulario.cargo_ids,
        arquivo: formulario.arquivo,
      })
      toast({
        title: formulario.id ? 'Edital atualizado' : 'Edital criado',
        description: formulario.id
          ? 'As alterações foram registradas na Auditoria.'
          : `O identificador ${identificador} foi gerado automaticamente.`,
      })
      setDialogoAberto(false)
      setFormulario(FORMULARIO_VAZIO)
      await carregar()
    } catch (e: any) {
      setErroFormulario(e?.message ?? 'Não foi possível salvar o edital.')
    } finally {
      setSalvando(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!exclusaoPendente) return
    setExcluindo(true)
    try {
      await deleteEditalMovimentacao(exclusaoPendente)
      toast({
        title: 'Edital excluído',
        description: 'A exclusão foi registrada na Auditoria.',
      })
      setExclusaoPendente(null)
      await carregar()
    } catch (e: any) {
      toast({
        title: 'Não foi possível excluir',
        description: e?.message ?? 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setExcluindo(false)
    }
  }

  const baixarArquivo = async (r: EditalMovimentacao) => {
    try {
      await baixarArquivoEdital(r)
    } catch (e: any) {
      toast({
        title: 'Erro no download',
        description: e?.message ?? 'Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  // Aceita null: durante a animação de saída do modal de detalhe o state já
  // pode estar null (Radix mantém o conteúdo montado), e editais sem arquivo
  // anexado também chegam aqui sem nome.
  const rotuloArquivo = (r: EditalMovimentacao | null): string =>
    r?.arquivo_nome ? r.arquivo_nome : 'Nenhum arquivo anexado.'

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Editais de Movimentação</h1>
          <p className="text-sm text-slate-600">
            Cadastro dos editais de movimentação por Ano Letivo, com período de inscrição para
            Educação Especial e inscrição geral, cargos vinculados e o Arquivo do Edital Oficial
            (PDF, com busca por conteúdo indexado).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BotaoAjudaModulo menuKey="editais_movimentacao" />
          {podeEditar && <Button onClick={abrirCriacao}>+ Novo Edital</Button>}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Label htmlFor="filtro-edital">Buscar por identificador, ano, número ou cargo</Label>
          <Input
            id="filtro-edital"
            placeholder="Ex.: EDI-0001, 2026, 001/2026 ou Professor"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Editais de Movimentação ({listaFiltrada.length}
            {listaFiltrada.length !== registros.length && ` de ${registros.length}`})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <p className="text-sm text-slate-500">Carregando...</p>
          ) : listaFiltrada.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum edital encontrado.</p>
          ) : (
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">Identificador</TableHead>
                    <TableHead className="w-24">Ano Letivo</TableHead>
                    <TableHead>Número do Edital</TableHead>
                    <TableHead className="w-72">Cargos</TableHead>
                    <TableHead className="w-36">Inscrições (Esp. | Geral)</TableHead>
                    <TableHead className="w-36">Arquivo Oficial</TableHead>
                    {podeEditar && <TableHead className="w-48 text-right">Ações</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itensPaginados.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.identificador}</TableCell>
                      <TableCell>{r.ano_letivo}</TableCell>
                      <TableCell className="font-medium">{r.numero_edital}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(r.cargos || []).length === 0 && <span>—</span>}
                          {(r.cargos || []).map((c) => (
                            <Badge key={c.id} variant="secondary" className="font-normal">
                              {c.nome}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatarDataBR(r.data_inicio_inscricao_educacao_especial)} –{' '}
                        {formatarDataBR(r.data_termino_inscricao_educacao_especial)}
                        <br />
                        {formatarDataBR(r.data_inicio_inscricao_geral)} –{' '}
                        {formatarDataBR(r.data_termino_inscricao_geral)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.arquivo_nome ? (
                          <button
                            type="button"
                            className="text-blue-600 underline underline-offset-2 text-left"
                            onClick={() => baixarArquivo(r)}
                          >
                            {r.arquivo_nome}
                          </button>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </TableCell>
                      {podeEditar && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="outline" size="sm" onClick={() => setDetalhe(r)}>
                              Detalhe
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => abrirEdicao(r)}>
                              Editar
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setExclusaoPendente(r)}
                            >
                              Excluir
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <PaginacaoTabela
        paginaAtual={paginaAtualEfetiva}
        totalRegistros={listaFiltrada.length}
        itensPorPagina={itensPorPagina}
        onMudarPagina={setPaginaAtual}
        rotuloItens="editais"
      />

      <Dialog open={dialogoAberto} onOpenChange={setDialogoAberto}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {formulario.id ? 'Editar Edital de Movimentação' : 'Novo Edital de Movimentação'}
            </DialogTitle>
            <DialogDescription>
              Todos os campos são obrigatórios. O término de cada inscrição não pode ser menor que o
              início, e o Início da Inscrição Geral deve ser posterior ao Término da Inscrição para
              Educação Especial (o mesmo dia não é permitido). É possível vincular mais de um cargo
              ao mesmo edital.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {formulario.identificador && (
              <div className="space-y-1.5">
                <Label htmlFor="ed-identificador">Identificação</Label>
                <Input
                  id="ed-identificador"
                  value={formulario.identificador}
                  readOnly
                  disabled
                  className="font-mono text-xs bg-muted"
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ed-ano">Ano Letivo *</Label>
                <select
                  id="ed-ano"
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={formulario.ano_letivo}
                  onChange={(e) => {
                    setErroFormulario(null)
                    setFormulario((atual) => ({ ...atual, ano_letivo: e.target.value }))
                  }}
                >
                  <option value="">Selecione o Ano Letivo</option>
                  {ANOS_LETIVOS.map((a) => (
                    <option key={String(a)} value={String(a)}>
                      {String(a)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ed-numero">Número do Edital *</Label>
                <Input
                  id="ed-numero"
                  value={formulario.numero_edital}
                  onChange={(e) => {
                    setErroFormulario(null)
                    setFormulario((atual) => ({ ...atual, numero_edital: e.target.value }))
                  }}
                  placeholder="Ex.: 001/2026"
                />
              </div>
            </div>
            <div className="rounded-md border p-3 space-y-3">
              <p className="text-sm font-medium">Inscrição para Educação Especial *</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ed-inicio-esp">Data de Início</Label>
                  <Input
                    id="ed-inicio-esp"
                    type="date"
                    value={formulario.data_inicio_inscricao_educacao_especial}
                    onChange={(e) => {
                      setErroFormulario(null)
                      setFormulario((atual) => ({
                        ...atual,
                        data_inicio_inscricao_educacao_especial: e.target.value,
                      }))
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ed-fim-esp">Data de Término</Label>
                  <Input
                    id="ed-fim-esp"
                    type="date"
                    value={formulario.data_termino_inscricao_educacao_especial}
                    onChange={(e) => {
                      setErroFormulario(null)
                      setFormulario((atual) => ({
                        ...atual,
                        data_termino_inscricao_educacao_especial: e.target.value,
                      }))
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="rounded-md border p-3 space-y-3">
              <p className="text-sm font-medium">Inscrição Geral *</p>
              <p className="text-xs text-slate-500">
                A Data de Início deve ser posterior à Data de Término da Inscrição para Educação
                Especial — o mesmo dia não é permitido.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ed-inicio-geral">Data de Início</Label>
                  <Input
                    id="ed-inicio-geral"
                    type="date"
                    value={formulario.data_inicio_inscricao_geral}
                    onChange={(e) => {
                      setErroFormulario(null)
                      setFormulario((atual) => ({
                        ...atual,
                        data_inicio_inscricao_geral: e.target.value,
                      }))
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ed-fim-geral">Data de Têrmino</Label>
                  <Input
                    id="ed-fim-geral"
                    type="date"
                    value={formulario.data_termino_inscricao_geral}
                    onChange={(e) => {
                      setErroFormulario(null)
                      setFormulario((atual) => ({
                        ...atual,
                        data_termino_inscricao_geral: e.target.value,
                      }))
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Cargo(s) do Edital * (selecione um ou mais)</Label>
              <div className="rounded-md border p-3 max-h-44 overflow-y-auto space-y-1.5">
                {cargos.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    Nenhum cargo cadastrado — cadastre no módulo de Cargos.
                  </p>
                ) : (
                  cargos.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 text-sm cursor-pointer rounded px-1 py-0.5 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        className="accent-slate-900"
                        checked={formulario.cargo_ids.includes(c.id)}
                        onChange={() => toggleCargo(c.id)}
                      />
                      <span>
                        {c.nome}
                        {c.codigo ? (
                          <span className="ml-2 font-mono text-xs text-slate-500">{c.codigo}</span>
                        ) : null}
                      </span>
                    </label>
                  ))
                )}
              </div>
              {formulario.cargo_ids.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {formulario.cargo_ids.map((id) => {
                    const c = cargos.find((x) => x.id === id)
                    return (
                      <Badge key={id} variant="secondary" className="font-normal">
                        {c?.nome ?? 'Cargo'}
                      </Badge>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ed-arquivo">Arquivo do Edital Oficial (PDF)</Label>
              <Input
                id="ed-arquivo"
                type="file"
                accept="application/pdf"
                onChange={(e) => escolherArquivo(e.target.files?.[0] ?? null)}
              />
              {formulario.arquivo && (
                <p className="text-xs text-slate-600">
                  Arquivo selecionado: {formulario.arquivo.name} (
                  {Math.ceil(formulario.arquivo.size / 1024)} KB)
                </p>
              )}
              {!formulario.arquivo && formulario.id && (
                <p className="text-xs text-slate-500">
                  Sem novo arquivo selecionado — o PDF anexado anteriormente é mantido.
                </p>
              )}
              <p className="text-xs text-slate-500">
                O conteúdo do PDF é indexado (até 25 milhões de caracteres) para busca por palavras.
              </p>
            </div>
            {erroFormulario && (
              <p className="text-sm text-red-600" role="alert">
                {erroFormulario}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogoAberto(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detalhe} onOpenChange={(aberto) => !aberto && setDetalhe(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Edital {detalhe?.identificador ?? ''} · Edital nº {detalhe?.numero_edital ?? ''}
            </DialogTitle>
            <DialogDescription>
              Ano Letivo {detalhe?.ano_letivo ?? ''} — detalhes do edital de movimentação.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div>
              <p className="font-medium">Cargo(s) do Edital</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {(detalhe?.cargos || []).length === 0 && <span className="text-slate-500">—</span>}
                {(detalhe?.cargos || []).map((c) => (
                  <Badge key={c.id} variant="secondary" className="font-normal">
                    {c.nome}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="font-medium">Inscrição para Educação Especial</p>
              <p>
                {formatarDataBR(detalhe?.data_inicio_inscricao_educacao_especial ?? '')} a{' '}
                {formatarDataBR(detalhe?.data_termino_inscricao_educacao_especial ?? '')}
              </p>
            </div>
            <div>
              <p className="font-medium">Inscrição Geral</p>
              <p>
                {formatarDataBR(detalhe?.data_inicio_inscricao_geral ?? '')} a{' '}
                {formatarDataBR(detalhe?.data_termino_inscricao_geral ?? '')}
              </p>
            </div>
            <div>
              <p className="font-medium">Arquivo do Edital Oficial</p>
              {detalhe?.arquivo_nome ? (
                <button
                  type="button"
                  className="text-blue-600 underline underline-offset-2 text-left"
                  onClick={() => detalhe && baixarArquivo(detalhe)}
                >
                  {detalhe.arquivo_nome}
                </button>
              ) : (
                <p className="text-slate-500">{rotuloArquivo(detalhe)}</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetalhe(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!exclusaoPendente}
        onOpenChange={(aberto) => {
          if (!aberto) setExclusaoPendente(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir Edital de Movimentação</DialogTitle>
            <DialogDescription>
              Confirme a exclusão de {exclusaoPendente?.identificador ?? ''} — Edital nº{' '}
              {exclusaoPendente?.numero_edital ?? ''} ({exclusaoPendente?.ano_letivo ?? ''}).
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            O Arquivo do Edital Oficial e seu conteúdo indexado também serão removidos. Esta ação
            não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setExclusaoPendente(null)}
              disabled={excluindo}
            >
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmarExclusao} disabled={excluindo}>
              {excluindo ? 'Excluindo...' : 'Excluir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
