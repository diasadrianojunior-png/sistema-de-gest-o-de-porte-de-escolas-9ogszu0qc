import { useEffect, useMemo, useState } from 'react'
import { Loader2, Plus, Pencil, Trash2, Search, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
  contarReferenciasTipoDocumento,
  deleteTipoDocumento,
  getTiposDocumento,
  salvarTipoDocumento,
  validarEmpregoTipoDocumento,
  validarNomeTipoDocumento,
} from '@/services/tipos-documento'
import type { TipoDocumento } from '@/types/gestao-escolar'

export default function TiposDocumento() {
  const { toast } = useToast()
  const { canEdit } = useAuth()
  const podeEditar = canEdit('tipos_documento')

  const [tipos, setTipos] = useState<TipoDocumento[]>([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState('')

  // Formulário
  const [dialogAberto, setDialogAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [codigoForm, setCodigoForm] = useState('—')
  const [nomeForm, setNomeForm] = useState('')
  const [empregoForm, setEmpregoForm] = useState<string>('') // '' | 'sim' | 'nao'
  const [erroNome, setErroNome] = useState<string | null>(null)
  const [erroEmprego, setErroEmprego] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Exclusão
  const [excluindo, setExcluindo] = useState<TipoDocumento | null>(null)
  const [referenciasExclusao, setReferenciasExclusao] = useState(0)
  const [verificandoVinculo, setVerificandoVinculo] = useState(false)

  const carregar = async () => {
    setCarregando(true)
    try {
      const lista = await getTiposDocumento()
      setTipos(lista)
    } catch (e: any) {
      console.error('Erro ao carregar tipos de documento:', e)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar a lista de tipos de documento. Tente novamente.',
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
    if (!q) return tipos
    return tipos.filter(
      (t) => t.nome?.toLowerCase().includes(q) || (t.codigo ?? '').toLowerCase().includes(q),
    )
  }, [tipos, busca])

  const abrirNovo = () => {
    setEditandoId(null)
    setCodigoForm('—')
    setNomeForm('')
    setEmpregoForm('')
    setErroNome(null)
    setErroEmprego(null)
    setDialogAberto(true)
  }

  const abrirEdicao = (t: TipoDocumento) => {
    setEditandoId(t.id)
    setCodigoForm(t.codigo ?? '—')
    setNomeForm(t.nome ?? '')
    setEmpregoForm(t.emprego ? 'sim' : 'nao')
    setErroNome(null)
    setErroEmprego(null)
    setDialogAberto(true)
  }

  const salvar = async () => {
    const erroValidacaoNome = validarNomeTipoDocumento(nomeForm)
    const erroValidacaoEmprego = validarEmpregoTipoDocumento(
      empregoForm === '' ? null : empregoForm === 'sim',
    )
    if (erroValidacaoNome || erroValidacaoEmprego) {
      setErroNome(erroValidacaoNome)
      setErroEmprego(erroValidacaoEmprego)
      return
    }
    setErroNome(null)
    setErroEmprego(null)
    setSalvando(true)
    try {
      await salvarTipoDocumento({
        id: editandoId ?? undefined,
        codigo: editandoId ? codigoForm : undefined,
        nome: nomeForm,
        emprego: empregoForm === 'sim',
      })
      toast({
        title: editandoId ? 'Tipo de Documento atualizado' : 'Tipo de Documento criado',
        description: editandoId
          ? 'O tipo de documento foi atualizado com sucesso.'
          : 'O tipo de documento foi cadastrado com sucesso.',
      })
      setDialogAberto(false)
      await carregar()
    } catch (e: any) {
      console.error('Erro ao salvar tipo de documento:', e)
      toast({
        title: 'Erro ao salvar',
        description: e?.message || 'Não foi possível salvar o tipo de documento. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const pedirExclusao = async (t: TipoDocumento) => {
    setExcluindo(t)
    setVerificandoVinculo(true)
    setReferenciasExclusao(0)
    try {
      const refs = await contarReferenciasTipoDocumento(t.id)
      setReferenciasExclusao(refs)
    } catch (err) {
      console.error('Erro ao verificar vínculos do tipo de documento:', err)
      setReferenciasExclusao(0)
    } finally {
      setVerificandoVinculo(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!excluindo) return
    try {
      await deleteTipoDocumento(excluindo.id)
      toast({
        title: 'Tipo de Documento excluído',
        description: `O tipo de documento "${excluindo.nome}" foi removido com sucesso.`,
      })
    } catch (e: any) {
      console.error('Erro ao excluir tipo de documento:', e)
      // Aviso de vínculo em uso (serviço já devolve mensagem amigável)
      toast({
        title: 'Não é possível excluir',
        description: e?.message || 'Erro ao excluir o tipo de documento. Tente novamente.',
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tipos de Documento</h1>
          <p className="text-sm text-slate-500">
            Cadastro dos tipos de documento utilizados no sistema (Cadastros de Apoio).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BotaoAjudaModulo menuKey="tipos_documento" />
          {podeEditar && (
            <Button onClick={abrirNovo} className="gap-2">
              <Plus className="w-4 h-4" />
              Novo Tipo de Documento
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
                <FileText className="w-4 h-4 text-primary" />
                Tipos de Documento cadastrados
              </CardTitle>
              <CardDescription>
                A identificação (TDO-XXXX) é gerada automaticamente pelo sistema — o usuário não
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
                aria-label="Buscar tipos de documento"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <div className="flex items-center justify-center py-10 gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm">Carregando tipos de documento...</span>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="w-32">Identificação</TableHead>
                    <TableHead>Nome do Tipo de Documento</TableHead>
                    <TableHead className="w-40">Emprego</TableHead>
                    <TableHead className="w-24 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listaFiltrada.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-sm text-slate-500 py-8">
                        {busca
                          ? 'Nenhum tipo de documento encontrado para a busca informada.'
                          : 'Nenhum tipo de documento cadastrado ainda.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    listaFiltrada.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono text-xs text-slate-600">
                          {t.codigo ?? '—'}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">{t.nome}</TableCell>
                        <TableCell>
                          <span
                            className={
                              t.emprego
                                ? 'inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800'
                                : 'inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600'
                            }
                          >
                            {t.emprego ? 'Sim' : 'Não'}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {podeEditar && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => abrirEdicao(t)}
                                aria-label={`Editar tipo de documento ${t.nome}`}
                                className="h-8 w-8 text-slate-500 hover:text-primary"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => pedirExclusao(t)}
                                aria-label={`Excluir tipo de documento ${t.nome}`}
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
            <DialogTitle>
              {editandoId ? 'Editar Tipo de Documento' : 'Novo Tipo de Documento'}
            </DialogTitle>
            <DialogDescription>
              {editandoId
                ? 'Altere o nome e o emprego do tipo de documento e salve para confirmar.'
                : 'A identificação será gerada automaticamente pelo sistema.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="codigo-tipo-documento">Identificação</Label>
              <Input
                id="codigo-tipo-documento"
                value={codigoForm}
                readOnly
                disabled
                className="bg-slate-50"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nome-tipo-documento">
                Nome do Tipo de Documento <span className="text-red-500">*</span>
              </Label>
              <Input
                id="nome-tipo-documento"
                value={nomeForm}
                onChange={(e) => {
                  setNomeForm(e.target.value)
                  if (erroNome) setErroNome(validarNomeTipoDocumento(e.target.value))
                }}
                placeholder="Ex.: Certidão de Nascimento"
                maxLength={120}
                aria-invalid={!!erroNome}
                aria-describedby={erroNome ? 'erro-nome-tipo-documento' : undefined}
                autoFocus
              />
              {erroNome && (
                <p id="erro-nome-tipo-documento" className="text-xs text-red-600 font-medium">
                  {erroNome}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="emprego-tipo-documento">
                Emprego do Tipo de Documento <span className="text-red-500">*</span>
              </Label>
              <Select
                value={empregoForm}
                onValueChange={(v) => {
                  setEmpregoForm(v)
                  if (erroEmprego) setErroEmprego(null)
                }}
              >
                <SelectTrigger
                  id="emprego-tipo-documento"
                  aria-invalid={!!erroEmprego}
                  aria-describedby={erroEmprego ? 'erro-emprego-tipo-documento' : undefined}
                >
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sim">Sim</SelectItem>
                  <SelectItem value="nao">Não</SelectItem>
                </SelectContent>
              </Select>
              {erroEmprego && (
                <p id="erro-emprego-tipo-documento" className="text-xs text-red-600 font-medium">
                  {erroEmprego}
                </p>
              )}
              <p className="text-xs text-slate-500">
                Define se o tipo de documento é empregado/usado pelo sistema.
              </p>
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
            <AlertDialogTitle>Excluir tipo de documento?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Você está prestes a excluir o tipo de documento{' '}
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
                    Atenção: este tipo de documento está em uso por {referenciasExclusao}{' '}
                    registro(s). A exclusão será bloqueada enquanto houver vínculo.
                  </p>
                ) : (
                  <p className="text-slate-600">
                    Nenhum vínculo encontrado — o tipo de documento pode ser excluído com segurança.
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
