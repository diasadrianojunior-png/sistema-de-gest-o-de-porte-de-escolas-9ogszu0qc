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
import { rotuloModalidadeVaga, rotuloPeriodoVaga } from '@/services/vagas'
import {
  deleteDistribuicao,
  getDistribuicoes,
  getProfissionaisParaDistribuicao,
  getVagasParaDistribuicao,
  ProfissionalOpcaoDistribuicao,
  rotuloVagaComUnidadeTurma,
  salvarDistribuicao,
  VagaOpcaoDistribuicao,
} from '@/services/distribuicao'
import type { Distribuicao } from '@/services/distribuicao'

interface FormularioDistribuicao {
  id?: string
  ano_letivo: string
  vaga_id: string
  profissional_id: string
}

const FORMULARIO_VAZIO: FormularioDistribuicao = {
  ano_letivo: '',
  vaga_id: '',
  profissional_id: '',
}

export default function Distribuicao() {
  const { toast } = useToast()
  const { isAdmin, canEdit } = useAuth()
  const podeEditar = isAdmin || canEdit('distribuicao')

  const [registros, setRegistros] = useState<Distribuicao[]>([])
  const [vagas, setVagas] = useState<VagaOpcaoDistribuicao[]>([])
  const [profissionais, setProfissionais] = useState<ProfissionalOpcaoDistribuicao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [filtroTexto, setFiltroTexto] = useState('')
  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [formulario, setFormulario] = useState<FormularioDistribuicao>(FORMULARIO_VAZIO)
  const [erroFormulario, setErroFormulario] = useState<string | null>(null)
  const [exclusaoPendente, setExclusaoPendente] = useState<Distribuicao | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [paginaAtual, setPaginaAtual] = useState(1)

  useEffect(() => {
    carregar()
    getVagasParaDistribuicao()
      .then(setVagas)
      .catch((e: any) =>
        toast({
          title: 'Erro ao carregar vagas',
          description: e?.message ?? 'Tente novamente.',
          variant: 'destructive',
        }),
      )
    getProfissionaisParaDistribuicao()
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
      setRegistros(await getDistribuicoes())
    } catch (e: any) {
      toast({
        title: 'Erro ao carregar distribuições',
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
        (r.vagas?.codigo ?? '').toLowerCase().includes(texto) ||
        (r.vagas?.unidades_escolares?.nome ?? '').toLowerCase().includes(texto) ||
        (r.vagas?.turma?.nome ?? '').toLowerCase().includes(texto) ||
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

  const vagasDoAnoSelecionado = useMemo(() => {
    if (!formulario.ano_letivo) return []
    return vagas.filter((v) => String(v.ano_letivo) === formulario.ano_letivo)
  }, [vagas, formulario.ano_letivo])

  const vagaSelecionada = useMemo(
    () => vagas.find((v) => v.id === formulario.vaga_id) ?? null,
    [vagas, formulario.vaga_id],
  )

  const abrirCriacao = () => {
    setFormulario(FORMULARIO_VAZIO)
    setErroFormulario(null)
    setDialogoAberto(true)
  }

  const abrirEdicao = (r: Distribuicao) => {
    setFormulario({
      id: r.id,
      ano_letivo: String(r.ano_letivo),
      vaga_id: r.vaga_id,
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
    if (!formulario.vaga_id) {
      setErroFormulario('Informe a Vaga.')
      return
    }
    if (!formulario.profissional_id) {
      setErroFormulario('Informe o Profissional.')
      return
    }
    setSalvando(true)
    try {
      await salvarDistribuicao({
        id: formulario.id,
        ano_letivo: Number(formulario.ano_letivo),
        vaga_id: formulario.vaga_id,
        profissional_id: formulario.profissional_id,
      })
      toast({
        title: formulario.id ? 'Distribuição atualizada' : 'Distribuição criada',
        description: formulario.id
          ? 'As alterações foram registradas na Auditoria.'
          : 'O identificador DIS-XXXX foi gerado automaticamente.',
      })
      setDialogoAberto(false)
      setFormulario(FORMULARIO_VAZIO)
      await carregar()
    } catch (e: any) {
      setErroFormulario(e?.message ?? 'Não foi possível salvar a distribuição.')
    } finally {
      setSalvando(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!exclusaoPendente) return
    setExcluindo(true)
    try {
      await deleteDistribuicao(exclusaoPendente.id)
      toast({
        title: 'Distribuição excluída',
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
          <h1 className="text-2xl font-bold text-slate-900">Distribuição</h1>
          <p className="text-sm text-slate-600">
            Distribuição de Profissionais por Vaga e Ano Letivo. Cada Vaga recebe uma única
            Distribuição em cada Ano Letivo: vagas Itinerantes aceitam qualquer Profissional e vagas
            Fixas exigem Profissional vinculado à Unidade Escolar da vaga, considerando TODAS as
            unidades vinculadas a ele (unidade principal e unidades das vagas a que está vinculado).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BotaoAjudaModulo menuKey="distribuicao" />
          {podeEditar && <Button onClick={abrirCriacao}>+ Nova Distribuição</Button>}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Label htmlFor="filtro-distribuicao">
            Buscar por identificador, ano, vaga ou profissional
          </Label>
          <Input
            id="filtro-distribuicao"
            placeholder="Ex.: DIS-0001, 2026 ou nome do profissional"
            value={filtroTexto}
            onChange={(e) => setFiltroTexto(e.target.value)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Distribuições ({listaFiltrada.length}
            {listaFiltrada.length !== registros.length && ` de ${registros.length}`})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <p className="text-sm text-slate-500">Carregando...</p>
          ) : listaFiltrada.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma distribuição encontrada.</p>
          ) : (
            <div className="border rounded-md overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">Identificador</TableHead>
                    <TableHead className="w-28">Ano Letivo</TableHead>
                    <TableHead>Vaga</TableHead>
                    <TableHead>Unidade Escolar</TableHead>
                    <TableHead>Turma</TableHead>
                    <TableHead>Profissional</TableHead>
                    {podeEditar && <TableHead className="w-40 text-right">Ações</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itensPaginados.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.identificador}</TableCell>
                      <TableCell>{r.ano_letivo}</TableCell>
                      <TableCell>
                        <span className="font-mono text-xs">{r.vagas?.codigo ?? '—'}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          {r.vagas?.modalidade ? rotuloModalidadeVaga(r.vagas.modalidade) : ''}
                        </span>
                      </TableCell>
                      <TableCell>{r.vagas?.unidades_escolares?.nome ?? '—'}</TableCell>
                      <TableCell>
                        {r.vagas?.turma?.nome ? (
                          <span>
                            {r.vagas.turma.nome}
                            {r.vagas.turma.codigo ? (
                              <span className="ml-1 text-xs text-slate-500">
                                ({r.vagas.turma.codigo})
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </TableCell>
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
        rotuloItens="distribuições"
      />

      <Dialog open={dialogoAberto} onOpenChange={setDialogoAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{formulario.id ? 'Editar Distribuição' : 'Nova Distribuição'}</DialogTitle>
            <DialogDescription>
              Ano Letivo, Vaga e Profissional são obrigatórios. A mesma Vaga não pode se repetir no
              mesmo Ano Letivo. Vagas Itinerantes aceitam qualquer Profissional; vagas Fixas exigem
              Profissional vinculado à Unidade Escolar da vaga, considerando TODAS as unidades
              vinculadas a ele no módulo Profissionais.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dist-ano">Ano Letivo *</Label>
              <select
                id="dist-ano"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={formulario.ano_letivo}
                onChange={(e) => {
                  setErroFormulario(null)
                  // Dependência dinâmica: ao mudar o Ano Letivo, a Vaga selecionada
                  // deixa de ser válida (só vagas do ano seguem disponíveis).
                  setFormulario((atual) => ({
                    ...atual,
                    ano_letivo: e.target.value,
                    vaga_id: '',
                    profissional_id: atual.profissional_id,
                  }))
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
              <Label htmlFor="dist-vaga">Vaga *</Label>
              <select
                id="dist-vaga"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={formulario.vaga_id}
                onChange={(e) => {
                  setErroFormulario(null)
                  setFormulario((atual) => ({ ...atual, vaga_id: e.target.value }))
                }}
                disabled={!formulario.ano_letivo}
              >
                <option value="">
                  {formulario.ano_letivo ? 'Selecione a Vaga' : 'Selecione primeiro o Ano Letivo'}
                </option>
                {vagasDoAnoSelecionado.map((v) => (
                  <option key={v.id} value={v.id}>
                    {rotuloVagaComUnidadeTurma(v)}
                    {` — ${rotuloModalidadeVaga(v.modalidade)}`}
                    {v.periodo ? ` — ${rotuloPeriodoVaga(v.periodo)}` : ''}
                  </option>
                ))}
              </select>
              {formulario.ano_letivo && vagasDoAnoSelecionado.length === 0 && (
                <p className="text-xs text-slate-500">
                  Nenhuma vaga encontrada para o Ano Letivo selecionado
                  {formulario.id ? '' : ' (ou sem vínculo com suas unidades)'}.
                </p>
              )}
              {vagaSelecionada && (
                <p className="text-xs text-slate-500">
                  Unidade Escolar da vaga:{' '}
                  <span className="font-medium">
                    {vagaSelecionada.unidade_nome ?? 'não informada'}
                  </span>
                  {vagaSelecionada.turma_nome
                    ? ` · Turma: ${vagaSelecionada.turma_nome}${
                        vagaSelecionada.turma_codigo ? ` (${vagaSelecionada.turma_codigo})` : ''
                      }`
                    : ''}
                  {' — '}
                  Modalidade da vaga:{' '}
                  <span className="font-medium">
                    {rotuloModalidadeVaga(vagaSelecionada.modalidade)}
                  </span>
                  {vagaSelecionada.modalidade === 'ITINERANTE'
                    ? ' — aceita qualquer Profissional.'
                    : ' — exige Profissional vinculado à Unidade Escolar da vaga (considerando todas as unidades vinculadas a ele).'}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dist-profissional">Profissional *</Label>
              <select
                id="dist-profissional"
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
            <DialogTitle>Excluir Distribuição</DialogTitle>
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
