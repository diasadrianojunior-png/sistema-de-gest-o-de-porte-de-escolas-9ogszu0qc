import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Pencil, Trash2, Search, Tags } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { useAuth } from '@/hooks/use-auth'
import {
  contarReferenciasGenero,
  deleteGenero,
  getGeneros,
  salvarGenero,
  validarNomeGenero,
} from '@/services/generos'
import type { Genero } from '@/types/gestao-escolar'

export default function Genero() {
  const { toast } = useToast()
  const { canEdit } = useAuth()
  const podeEditar = canEdit('genero')

  const [generos, setGeneros] = useState<Genero[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')

  // Formulário
  const [dialogAberto, setDialogAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [codigoForm, setCodigoForm] = useState('—')
  const [nomeForm, setNomeForm] = useState('')
  const [erroNome, setErroNome] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Exclusão
  const [excluindo, setExcluindo] = useState<Genero | null>(null)
  const [referenciasExclusao, setReferenciasExclusao] = useState(0)
  const [verificandoVinculo, setVerificandoVinculo] = useState(false)

  const carregar = async () => {
    setCarregando(true)
    try {
      const lista = await getGeneros()
      setGeneros(lista)
    } catch (e: any) {
      console.error('Erro ao carregar gêneros:', e)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar a lista de gêneros. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return generos
    return generos.filter(
      (g) => g.nome?.toLowerCase().includes(q) || (g.codigo ?? '').toLowerCase().includes(q),
    )
  }, [generos, busca])

  const abrirNovo = () => {
    setEditandoId(null)
    setCodigoForm('—')
    setNomeForm('')
    setErroNome(null)
    setDialogAberto(true)
  }

  const abrirEdicao = (g: Genero) => {
    setEditandoId(g.id)
    setCodigoForm(g.codigo ?? '—')
    setNomeForm(g.nome ?? '')
    setErroNome(null)
    setDialogAberto(true)
  }

  const salvar = async () => {
    const erroValidacao = validarNomeGenero(nomeForm)
    if (erroValidacao) {
      setErroNome(erroValidacao)
      return
    }
    setErroNome(null)
    setSalvando(true)
    try {
      await salvarGenero({
        id: editandoId ?? undefined,
        codigo: editandoId ? codigoForm : undefined,
        nome: nomeForm,
      })
      toast({
        title: editandoId ? 'Gênero atualizado' : 'Gênero criado',
        description: editandoId
          ? 'O gênero foi atualizado com sucesso.'
          : 'O gênero foi cadastrado com sucesso.',
      })
      setDialogAberto(false)
      await carregar()
    } catch (e: any) {
      console.error('Erro ao salvar gênero:', e)
      toast({
        title: 'Erro ao salvar',
        description: e?.message || 'Não foi possível salvar o gênero. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const pedirExclusao = async (g: Genero) => {
    setExcluindo(g)
    setVerificandoVinculo(true)
    setReferenciasExclusao(0)
    try {
      const refs = await contarReferenciasGenero(g.id)
      setReferenciasExclusao(refs)
    } catch (e) {
      console.error('Erro ao verificar vínculos do gênero:', e)
      setReferenciasExclusao(0)
    } finally {
      setVerificandoVinculo(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!excluindo) return
    try {
      await deleteGenero(excluindo.id)
      toast({
        title: 'Gênero excluído',
        description: `O gênero "${excluindo.nome}" foi removido com sucesso.`,
      })
    } catch (e: any) {
      console.error('Erro ao excluir gênero:', e)
      // Aviso de vínculo em uso (serviço já devolve mensagem amigável)
      toast({
        title: 'Não é possível excluir',
        description: e?.message || 'Erro ao excluir o gênero. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setExcluindo(null)
      setReferenciasExclusao(0)
      await carregar()
    }
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gênero</h1>
          <p className="text-sm text-slate-500">
            Cadastro de gêneros utilizados no sistema (Cadastros de Apoio).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BotaoAjudaModulo menuKey="genero" />
          {podeEditar && (
            <Button onClick={abrirNovo} className="gap-2">
              <Plus className="w-4 h-4" />
              Novo Gênero
            </Button>
          )}
        </div>
      </div>

      {/* Lista */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Tags className="w-4 h-4 text-primary" />
                Gêneros cadastrados
              </CardTitle>
              <CardDescription>
                A identificação (GEN-XXXX) é gerada automaticamente pelo sistema — o usuário não
                digita.
              </CardDescription>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por nome ou identificação..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-8 bg-white"
                aria-label="Buscar gêneros"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <div className="flex items-center justify-center py-10 gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm">Carregando gêneros...</span>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="w-32">Identificação</TableHead>
                    <TableHead>Nome do Gênero</TableHead>
                    <TableHead className="w-24 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listaFiltrada.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-sm text-slate-500 py-8">
                        {busca
                          ? 'Nenhum gênero encontrado para a busca informada.'
                          : 'Nenhum gênero cadastrado ainda.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    listaFiltrada.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell className="font-mono text-xs text-slate-600">
                          {g.codigo ?? '—'}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">{g.nome}</TableCell>
                        <TableCell className="text-right">
                          {podeEditar && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => abrirEdicao(g)}
                                aria-label={`Editar gênero ${g.nome}`}
                                className="h-8 w-8 text-slate-500 hover:text-primary"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => pedirExclusao(g)}
                                aria-label={`Excluir gênero ${g.nome}`}
                                className="h-8 w-8 text-slate-500 hover:text-red-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog de formulário (novo/editar) */}
      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editandoId ? 'Editar Gênero' : 'Novo Gênero'}</DialogTitle>
            <DialogDescription>
              {editandoId
                ? 'Altere o nome do gênero e salve para confirmar.'
                : 'A identificação será gerada automaticamente pelo sistema.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="codigo-genero">Identificação</Label>
              <Input
                id="codigo-genero"
                value={codigoForm}
                readOnly
                disabled
                className="bg-slate-50"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nome-genero">
                Nome do Gênero <span className="text-red-500">*</span>
              </Label>
              <Input
                id="nome-genero"
                value={nomeForm}
                onChange={(e) => {
                  setNomeForm(e.target.value)
                  if (erroNome) setErroNome(validarNomeGenero(e.target.value))
                }}
                placeholder="Ex.: Masculino"
                maxLength={120}
                aria-invalid={!!erroNome}
                aria-describedby={erroNome ? 'erro-nome-genero' : undefined}
                autoFocus
              />
              {erroNome && (
                <p id="erro-nome-genero" className="text-xs text-red-600 font-medium">
                  {erroNome}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogAberto(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando} className="gap-2">
              {salvando && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AlertDialog de exclusão (com aviso de vínculo) */}
      <AlertDialog
        open={!!excluindo}
        onOpenChange={(open) => {
          if (!open) {
            setExcluindo(null)
            setReferenciasExclusao(0)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir gênero?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Você está prestes a excluir o gênero{' '}
                  <strong>
                    "{excluindo?.nome}" ({excluindo?.codigo ?? '—'})
                  </strong>
                  . Esta ação não pode ser desfeita.
                </p>
                {verificandoVinculo ? (
                  <p className="flex items-center gap-2 text-slate-600">
                    <Loader2 className="w-3 h-3 animate-spin" /> Verificando vínculos...
                  </p>
                ) : referenciasExclusao > 0 ? (
                  <p className="font-medium text-amber-700">
                    Atenção: este gênero está em uso por {referenciasExclusao} profissional(is)
                    cadastrado(s). A exclusão será bloqueada enquanto houver vínculo.
                  </p>
                ) : (
                  <p className="text-slate-600">
                    Nenhum vínculo encontrado — o gênero pode ser excluído com segurança.
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={verificandoVinculo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                confirmarExclusao()
              }}
              disabled={verificandoVinculo || referenciasExclusao > 0}
              className="bg-red-600 hover:bg-red-700"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
