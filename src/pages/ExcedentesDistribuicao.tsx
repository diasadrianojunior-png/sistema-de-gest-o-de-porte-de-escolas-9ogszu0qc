import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  deleteExcedenteDistribuicao,
  ExcedenteDistribuicao,
  getExcedentesDistribuicao,
  getProfissionaisParaExcedentes,
  ProfissionalOpcaoExcedente,
  salvarExcedenteDistribuicao,
} from '@/services/excedentes-distribuicao'

interface FormularioExcedente {
  id?: string
  ano_letivo: string
  profissional_id: string
}

const FORMULARIO_VAZIO: FormularioExcedente = { ano_letivo: '', profissional_id: '' }

export default function ExcedentesDistribuicao() {
  const { toast } = useToast()
  const { isAdmin, canEdit } = useAuth()
  const podeEditar = isAdmin || canEdit('excedentes_distribuicao')

  const [registros, setRegistros] = useState<ExcedenteDistribuicao[]>([])
  const [profissionais, setProfissionais] = useState<ProfissionalOpcaoExcedente[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtroTexto, setFiltroTexto] = useState('')
  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [formulario, setFormulario] = useState<FormularioExcedente>(FORMULARIO_VAZIO)
  const [erroFormulario, setErroFormulario] = useState<string | null>(null)
  const [exclusaoPendente, setExclusaoPendente] = useState<ExcedenteDistribuicao | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [paginaAtual, setPaginaAtual] = useState(1)

  useEffect(() => {
    carregar()
    getProfissionaisParaExcedentes()
      .then(setProfissionais)
      .catch((e: any) =>
        toast({
          title: 'Erro ao carregar profissionais',
          description: e?.message ?? 'Tente novamente.',
          variant: 'destructive',
        }),
      )
  }, [])

  const carregar = async () => {
    setCarregando(true)
    try {
      setRegistros(await getExcedentesDistribuicao())
    } catch (e: any) {
      toast({
        title: 'Erro ao carregar excedentes',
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
        (r.profissionais?.nome ?? '').toLowerCase().includes(texto) ||
        (r.profissionais?.codigo ?? '').toLowerCase().includes(texto),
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

  const abrirEdicao = (r: ExcedenteDistribuicao) => {
    setFormulario({
      id: r.id,
      ano_letivo: String(r.ano_letivo),
      profissional_id: r.profissional_id,
    })
    setErroFormulario(null)
    setDialogoAberto(true)
  }

  const salvar = async () => {
    setErroFormulario(null)
    if (!formulario.ano_letivo) {
      setErroFormulario('Informe o Ano Letivo.')
      return
    }
    if (!formulario.profissional_id) {
      setErroFormulario('Informe o Profissional.')
      return
    }
    setSalvando(true)
    try {
      await salvarExcedenteDistribuicao({
        id: formulario.id,
        ano_letivo: Number(formulario.ano_letivo),
        profissional_id: formulario.profissional_id,
      })
      toast({
        title: formulario.id ? 'Excedente atualizado' : 'Excedente criado',
        description: formulario.id
          ? 'As alterações foram registradas na Auditoria.'
          : 'O identificador EXC-XXXX foi gerado automaticamente.',
      })
      setDialogoAberto(false)
      setFormulario(FORMULARIO_VAZIO)
      await carregar()
    } catch (e: any) {
      setErroFormulario(e?.message ?? 'Não foi possível salvar o excedente.')
    } finally {
      setSalvando(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!exclusaoPendente) return
    setExcluindo(true)
    try {
      await deleteExcedenteDistribuicao(exclusaoPendente.id)
      toast({
        title: 'Excedente excluído',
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

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Excedentes da Distribuição</h1>
          <p className="text-sm text-slate-600">
            Cadastro dos excedentes da distribuição por Ano Letivo e Profissional. Cada Profissional
            aparece uma única vez em cada Ano Letivo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BotaoAjudaModulo menuKey="excedentes_distribuicao" />
          {podeEditar && <Button onClick={abrirCriacao}>+ Novo Excedente</Button>}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Label htmlFor="filtro-excedente">Buscar por identificador, ano ou profissional</Label>
          <Input
            id="filtro-excedente"
            placeholder="Ex.: EXC-0001 ou 2026"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Excedentes da Distribuição ({listaFiltrada.length}
            {listaFiltrada.length !== registros.length && ` de ${registros.length}`})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <p className="text-sm text-slate-500">Carregando...</p>
          ) : listaFiltrada.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum excedente encontrado.</p>
          ) : (
            <div className="border rounded-md overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">Identificador</TableHead>
                    <TableHead className="w-32">Ano Letivo</TableHead>
                    <TableHead>Profissional</TableHead>
                    {podeEditar && <TableHead className="w-40 text-right">Ações</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itensPaginados.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.identificador}</TableCell>
                      <TableCell>{r.ano_letivo}</TableCell>
                      <TableCell className="font-medium">
                        {r.profissionais?.nome ?? '—'}
                        {r.profissionais?.codigo ? (
                          <span className="ml-2 font-mono text-xs text-slate-500">
                            {r.profissionais.codigo}
                          </span>
                        ) : null}
                      </TableCell>
                      {podeEditar && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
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
        rotuloItens="excedentes"
      />

      <Dialog open={dialogoAberto} onOpenChange={setDialogoAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {formulario.id
                ? 'Editar Excedente da Distribuição'
                : 'Novo Excedente da Distribuição'}
            </DialogTitle>
            <DialogDescription>
              Ano Letivo e Profissional são obrigatórios. O mesmo Profissional não pode se repetir
              no mesmo Ano Letivo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="exc-ano">Ano Letivo *</Label>
              <select
                id="exc-ano"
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
              <Label htmlFor="exc-profissional">Profissional *</Label>
              <select
                id="exc-profissional"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={formulario.profissional_id}
                onChange={(e) => {
                  setErroFormulario(null)
                  setFormulario((atual) => ({ ...atual, profissional_id: e.target.value }))
                }}
              >
                <option value="">Selecione o Profissional</option>
                {profissionais.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                    {p.codigo ? ` (${p.codigo})` : ''}
                  </option>
                ))}
              </select>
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

      <Dialog
        open={!!exclusaoPendente}
        onOpenChange={(aberto) => {
          if (!aberto) setExclusaoPendente(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir Excedente da Distribuição</DialogTitle>
            <DialogDescription>
              Confirme a exclusão de {exclusaoPendente?.identificador ?? ''} —{' '}
              {exclusaoPendente?.profissionais?.nome ?? ''} ({exclusaoPendente?.ano_letivo ?? ''}).
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-slate-600">Esta ação não pode ser desfeita.</p>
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
