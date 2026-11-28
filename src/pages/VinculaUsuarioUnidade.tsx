import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import { Plus, Edit2, Trash2, Loader2, Search } from 'lucide-react'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/use-auth'
import { getUnidadesEscolares } from '@/services/unidades-escolares'
import {
  getUsuariosOperadores,
  getVinculosUsuarioUnidade,
  salvarVinculosUsuario,
  excluirVinculosUsuario,
  VinculoUsuarioUnidade,
  UsuarioOperador,
} from '@/services/usuario-unidade'
import { PaginacaoTabela, ITENS_POR_PAGINA_PADRAO } from '@/components/PaginacaoTabela'

interface UnidadeEscolarSimples {
  id: string
  nome: string
}

interface LinhaListagem {
  usuario_id: string
  usuario_nome: string
  usuario_email: string
  unidades: VinculoUsuarioUnidade[]
}

export default function VinculaUsuarioUnidade() {
  const { isAdmin, canEdit } = useAuth()
  const canEditModulo = isAdmin || canEdit('vinculo_usuario_unidade')
  const [linhas, setLinhas] = useState<LinhaListagem[]>([])
  const [operadores, setOperadores] = useState<UsuarioOperador[]>([])
  const [unidades, setUnidades] = useState<UnidadeEscolarSimples[]>([])
  const [search, setSearch] = useState('')
  const [paginaAtual, setPaginaAtual] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [openDialog, setOpenDialog] = useState(false)
  const [editingUsuarioId, setEditingUsuarioId] = useState<string | null>(null)
  const [formUsuarioId, setFormUsuarioId] = useState('')
  const [formUnidadesIds, setFormUnidadesIds] = useState<string[]>([])
  const [deletingLinha, setDeletingLinha] = useState<LinhaListagem | null>(null)

  const fetchDados = async () => {
    try {
      setLoading(true)
      const [vinculos, ops, uns] = await Promise.all([
        getVinculosUsuarioUnidade(),
        getUsuariosOperadores(),
        getUnidadesEscolares(),
      ])
      setOperadores(ops)
      setUnidades(uns.map((u) => ({ id: u.id, nome: u.nome })))

      const porUsuario = new Map<string, LinhaListagem>()
      for (const v of vinculos) {
        let linha = porUsuario.get(v.usuario_id)
        if (!linha) {
          linha = {
            usuario_id: v.usuario_id,
            usuario_nome: v.usuarios_sistema?.nome_completo || 'Usuário removido',
            usuario_email: v.usuarios_sistema?.email || '',
            unidades: [],
          }
          porUsuario.set(v.usuario_id, linha)
        }
        linha.unidades.push(v)
      }
      setLinhas(
        Array.from(porUsuario.values()).sort((a, b) =>
          a.usuario_nome.localeCompare(b.usuario_nome),
        ),
      )
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar vínculos',
        description: err.message || 'Falha ao buscar dados no banco.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDados()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filteredLinhas = useMemo(
    () =>
      linhas.filter((l) => {
        const t = search.toLowerCase()
        if (!t) return true
        return (
          l.usuario_nome.toLowerCase().includes(t) ||
          l.usuario_email.toLowerCase().includes(t) ||
          l.unidades.some((v) => (v.unidades_escolares?.nome || '').toLowerCase().includes(t))
        )
      }),
    [linhas, search],
  )

  const linhasPaginadas = filteredLinhas.slice(
    (paginaAtual - 1) * ITENS_POR_PAGINA_PADRAO,
    paginaAtual * ITENS_POR_PAGINA_PADRAO,
  )

  const primeiroIdentificador = (l: LinhaListagem) =>
    l.unidades
      .map((v) => v.identificador)
      .filter(Boolean)
      .sort()[0] || 'VUU-0000'

  const handleOpenCreate = () => {
    setEditingUsuarioId(null)
    setFormUsuarioId('')
    setFormUnidadesIds([])
    setOpenDialog(true)
  }

  const handleOpenEdit = (l: LinhaListagem) => {
    setEditingUsuarioId(l.usuario_id)
    setFormUsuarioId(l.usuario_id)
    setFormUnidadesIds(l.unidades.map((v) => v.unidade_escolar_id))
    setOpenDialog(true)
  }

  const toggleUnidade = (id: string) => {
    setFormUnidadesIds((prev) => (prev.includes(id) ? prev.filter((u) => u !== id) : [...prev, id]))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formUsuarioId) {
      toast({
        title: 'Atenção',
        description: 'Selecione o Usuário (somente Operadores são listados).',
        variant: 'destructive',
      })
      return
    }
    if (formUnidadesIds.length === 0) {
      toast({
        title: 'Atenção',
        description: 'Selecione pelo menos uma Unidade Escolar.',
        variant: 'destructive',
      })
      return
    }
    try {
      setSaving(true)
      await salvarVinculosUsuario({
        usuario_id: formUsuarioId,
        unidades_escolares_ids: formUnidadesIds,
      })
      toast({ title: 'Sucesso', description: 'Vínculos salvos com sucesso!' })
      setOpenDialog(false)
      await fetchDados()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar',
        description: err.message || 'Não foi possível salvar os vínculos.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deletingLinha) return
    try {
      setSaving(true)
      await excluirVinculosUsuario(deletingLinha.usuario_id)
      toast({ title: 'Removido', description: 'Vínculos excluídos com sucesso.' })
      setDeletingLinha(null)
      await fetchDados()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Não foi possível excluir os vínculos.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700 mb-1">
            <span>Administração do Sistema</span>
            <span>&rsaquo;</span>
            <span>Vincula Usuário a Unidade Escolar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Vincula Usuário a Unidade Escolar
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Define a quais unidades escolares cada operador tem acesso aos dados
          </p>
        </div>
        <BotaoAjudaModulo menuKey="vinculo_usuario_unidade" />
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4">
          <div>
            <CardTitle className="text-lg">Vínculos Cadastrados</CardTitle>
            <CardDescription>
              {linhas.length} usuário(s) com vínculo(s) de unidade escolar
            </CardDescription>
          </div>
          {canEditModulo && (
            <Button
              onClick={handleOpenCreate}
              className="gap-2 bg-[#0B2545] hover:bg-[#133A68] text-white"
            >
              <Plus className="w-4 h-4" />
              Novo Vínculo
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Pesquisar por usuário, e-mail ou unidade..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPaginaAtual(1)
              }}
              className="pl-9 text-sm"
            />
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center text-sm text-slate-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-primary" /> Carregando vínculos...
            </div>
          ) : filteredLinhas.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 bg-slate-50 rounded-lg border border-dashed">
              Nenhum vínculo encontrado.{' '}
              {search
                ? 'Tente outro termo na pesquisa.'
                : 'Clique em "Novo Vínculo" para cadastrar.'}
            </div>
          ) : (
            <div className="overflow-x-auto border rounded-lg">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 border-b">
                  <tr>
                    <th className="py-3 px-4 font-medium w-32">Identificador</th>
                    <th className="py-3 px-4 font-medium">Usuário</th>
                    <th className="py-3 px-4 font-medium">Unidades Escolares</th>
                    <th className="py-3 px-4 font-medium text-right w-28">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {linhasPaginadas.map((l) => (
                    <tr key={l.usuario_id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                          {primeiroIdentificador(l)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{l.usuario_nome}</p>
                        <p className="text-xs text-slate-500">{l.usuario_email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {l.unidades.map((v) => (
                            <Badge
                              key={v.id}
                              variant="outline"
                              className="bg-emerald-50 text-emerald-700 border-emerald-200 font-normal"
                            >
                              {v.unidades_escolares?.nome || 'Unidade removida'}
                            </Badge>
                          ))}
                          <Badge variant="secondary" className="font-normal">
                            {l.unidades.length} unidade{l.unidades.length > 1 ? 's' : ''}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1">
                        {canEditModulo ? (
                          <>
                            <Button
                              size="icon"
                              className="h-8 w-8 bg-[#0B2545] hover:bg-[#133A68] text-white"
                              onClick={() => handleOpenEdit(l)}
                              title="Editar"
                              aria-label={`Editar vínculos de ${l.usuario_nome}`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button
                              size="icon"
                              className="h-8 w-8 bg-[#0B2545] hover:bg-[#133A68] text-white"
                              onClick={() => setDeletingLinha(l)}
                              title="Excluir"
                              aria-label={`Excluir vínculos de ${l.usuario_nome}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Somente leitura</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <PaginacaoTabela
                paginaAtual={paginaAtual}
                totalRegistros={filteredLinhas.length}
                itensPorPagina={ITENS_POR_PAGINA_PADRAO}
                onMudarPagina={setPaginaAtual}
                rotuloItens="vínculos"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* DIÁLOGO: VÍNCULO (CRIAR/EDITAR) */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>{editingUsuarioId ? 'Editar Vínculo' : 'Novo Vínculo'}</DialogTitle>
            <DialogDescription>
              Vincule o Usuário (somente Operadores) a uma ou mais Unidades Escolares.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label
                htmlFor="vuu-codigo"
                className="text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Identificador (Automático)
              </Label>
              <Input
                id="vuu-codigo"
                value={
                  editingUsuarioId
                    ? primeiroIdentificador(
                        linhas.find((l) => l.usuario_id === editingUsuarioId) ||
                          ({
                            unidades: [],
                          } as LinhaListagem),
                      )
                    : 'Gerado automaticamente ao salvar (ex: VUU-0001)'
                }
                disabled
                className="bg-slate-100 font-mono text-xs text-slate-600 cursor-not-allowed"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vuu-usuario">Usuário (Operador) *</Label>
              <select
                id="vuu-usuario"
                value={formUsuarioId}
                onChange={(e) => setFormUsuarioId(e.target.value)}
                disabled={!!editingUsuarioId}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-70"
              >
                <option value="">Selecione o usuário operador...</option>
                {operadores.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome_completo} ({o.email})
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500">
                Apenas usuários com perfil de Operador são listados.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Unidades Escolares * (marque pelo menos uma)</Label>
              <ScrollArea className="h-48 w-full rounded-md border">
                <div className="p-3 space-y-2">
                  {unidades.length === 0 ? (
                    <p className="text-xs text-slate-500">Nenhuma unidade escolar cadastrada.</p>
                  ) : (
                    unidades.map((u) => (
                      <div key={u.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`vuu-unidade-${u.id}`}
                          checked={formUnidadesIds.includes(u.id)}
                          onCheckedChange={() => toggleUnidade(u.id)}
                        />
                        <Label
                          htmlFor={`vuu-unidade-${u.id}`}
                          className="font-normal text-sm cursor-pointer"
                        >
                          {u.nome}
                        </Label>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
              <p className="text-xs text-slate-500">
                {formUnidadesIds.length} unidade(s) selecionada(s). É obrigatório vincular pelo
                menos uma.
              </p>
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                onClick={() => setOpenDialog(false)}
                disabled={saving}
                className="bg-[#0B2545] hover:bg-[#133A68] text-white"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#0B2545] hover:bg-[#133A68] text-white"
              >
                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editingUsuarioId ? 'Atualizar' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIÁLOGO: EXCLUSÃO DO VÍNCULO */}
      <AlertDialog open={!!deletingLinha} onOpenChange={(open) => !open && setDeletingLinha(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Vínculos do Usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação removerá todos os vínculos do usuário{' '}
              <strong className="text-slate-900">{deletingLinha?.usuario_nome}</strong> com as
              Unidades Escolares:{' '}
              <strong className="text-slate-900">
                {deletingLinha?.unidades.map((v) => v.unidades_escolares?.nome).join(', ')}
              </strong>
              . Sem vínculos, o operador volta a enxergar os dados de todas as unidades.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={saving}
              className="bg-[#0B2545] hover:bg-[#133A68] text-white hover:text-white border-transparent"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-[#0B2545] hover:bg-[#133A68] text-white"
              disabled={saving}
            >
              {saving ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
