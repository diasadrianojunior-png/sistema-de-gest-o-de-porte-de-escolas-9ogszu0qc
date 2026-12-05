/**
 * Página do módulo "Editais de Ocupação de Funções" (administração).
 * Modelo de src/pages/EditaisMovimentacao.tsx: cadastro com número automático
 * (EDT-0001 via trigger), datas, situação derivada e vínculo edital ↔ função.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  deleteEditalOcupacao,
  derivarSituacaoEditalOcupacao,
  getEditaisOcupacaoFuncoes,
  salvarEditalOcupacao,
  type EditalOcupacaoCarregado,
} from '@/services/editais-ocupacao-funcoes'
import { getCargos, getFuncoes } from '@/services/apoio'
import type { Funcao } from '@/types/gestao-escolar'
import { rotuloProcessoOcupacao } from '@/types/gestao-escolar'
import { ANOS_LETIVOS } from '@/pages/Etapas'

/** Rótulo da função com o processo entre parênteses quando o atributo está preenchido. */
const rotuloComProcesso = (f: Funcao): string => {
  const processo = rotuloProcessoOcupacao(f.processo_ocupacao)
  return processo ? `${f.nome} (${processo})` : f.nome
}

const ROTULO_SITUACAO = {
  AGENDADO: { texto: 'Agendado', classe: 'bg-blue-100 text-blue-800' },
  ABERTO: { texto: 'Inscrições Abertas', classe: 'bg-green-100 text-green-800' },
  ENCERRADO: { texto: 'Encerrado', classe: 'bg-gray-100 text-gray-800' },
} as const

const ANO_CORRENTE = new Date().getFullYear()

interface FormEdital {
  id?: string
  titulo: string
  ano_letivo: string
  data_inicio_inscricao: string
  data_termino_inscricao: string
  funcao_ids: string[]
}

const FORM_VAZIO: FormEdital = {
  titulo: '',
  ano_letivo: String(ANO_CORRENTE),
  data_inicio_inscricao: '',
  data_termino_inscricao: '',
  funcao_ids: [],
}

export const EditalOcupacaoFuncoesPage = () => {
  const { toast } = useToast()
  const { isAdmin, canEdit, carregandoPermissoes } = useAuth()
  const podeEditar = isAdmin || canEdit('editais_ocupacao_funcoes')

  const [editais, setEditais] = useState<EditalOcupacaoCarregado[]>([])
  const [funcoes, setFuncoes] = useState<Funcao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [form, setForm] = useState<FormEdital>(FORM_VAZIO)
  const [dialogAberto, setDialogAberto] = useState(false)
  const [excluirAlvo, setExcluirAlvo] = useState<EditalOcupacaoCarregado | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      // Carrega o catálogo COMPLETO (dependência dinâmica): a lista de opções
      // do formulário é derivada dele a cada carregamento, nunca fixa em código.
      const [lista, funcoesTodas] = await Promise.all([getEditaisOcupacaoFuncoes(), getFuncoes()])
      setEditais(lista)
      setFuncoes(funcoesTodas)
    } catch (e) {
      toast({
        title: 'Erro ao carregar',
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

  const abrirNovo = () => {
    setForm(FORM_VAZIO)
    setDialogAberto(true)
  }
  const abrirEdicao = (e: EditalOcupacaoCarregado) => {
    setForm({
      id: e.id,
      titulo: e.titulo,
      ano_letivo: String(e.ano_letivo),
      data_inicio_inscricao: e.data_inicio_inscricao.slice(0, 10),
      data_termino_inscricao: e.data_termino_inscricao.slice(0, 10),
      funcao_ids: e.funcoes.map((f) => f.id),
    })
    setDialogAberto(true)
  }

  const toggleFuncao = (id: string) => {
    setForm((f) => ({
      ...f,
      funcao_ids: f.funcao_ids.includes(id)
        ? f.funcao_ids.filter((x) => x !== id)
        : [...f.funcao_ids, id],
    }))
  }

  const salvar = async () => {
    setSalvando(true)
    try {
      if (!form.ano_letivo) {
        toast({
          title: 'Campo obrigatório',
          description: 'Informe o Ano Letivo do edital.',
          variant: 'destructive',
        })
        setSalvando(false)
        return
      }
      await salvarEditalOcupacao({
        id: form.id,
        titulo: form.titulo,
        ano_letivo: parseInt(form.ano_letivo, 10),
        data_inicio_inscricao: form.data_inicio_inscricao,
        data_termino_inscricao: form.data_termino_inscricao,
        funcao_ids: form.funcao_ids,
      })
      toast({
        title: form.id ? 'Edital atualizado' : 'Edital criado',
        description: 'Os vínculos com funções foram gravados.',
      })
      setDialogAberto(false)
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

  const excluir = async () => {
    if (!excluirAlvo) return
    try {
      await deleteEditalOcupacao(excluirAlvo)
      toast({ title: 'Edital excluído' })
      setExcluirAlvo(null)
      await carregar()
    } catch (e) {
      toast({
        title: 'Erro ao excluir',
        description: e instanceof Error ? e.message : String(e),
        variant: 'destructive',
      })
    }
  }

  const funcoesPorId = useMemo(() => new Map(funcoes.map((f) => [f.id, f])), [funcoes])

  // Opções do campo "Funções vinculadas ao edital": SOMENTE funções do catálogo
  // com o atributo "Processo de Ocupação de Funções" preenchido (não nulo).
  // Dependência dinâmica: derivada do catálogo a cada carregamento — função que
  // receber o atributo depois passa a constar aqui no próximo carregamento.
  const funcoesParticipantes = useMemo(
    () => funcoes.filter((f) => !!f.processo_ocupacao),
    [funcoes],
  )
  // Funções já vinculadas ao edital em edição que deixaram de participar
  // (processo_ocupacao nulo): permanecem no vínculo salvo, só não são
  // oferecidas como nova opção — e são sinalizadas como "fora do processo".
  const funcoesForaDoProcessoVinculadas = useMemo(
    () => funcoes.filter((f) => !f.processo_ocupacao && form.funcao_ids.includes(f.id)),
    [funcoes, form.funcao_ids],
  )
  // Catálogo não traz mais nenhuma função participante (todas nulas ou vazio):
  // estado vazio orientativo no lugar da lista silenciosa.
  const semFuncoesParticipantes =
    funcoesParticipantes.length === 0 && funcoesForaDoProcessoVinculadas.length === 0

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Editais de Ocupação de Funções</h1>
          <p className="text-sm text-muted-foreground">
            Cadastro de editais de inscrição para ocupação de função, com funções vinculadas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BotaoAjudaModulo menuKey="editais_ocupacao_funcoes" />
          {podeEditar && !carregandoPermissoes && <Button onClick={abrirNovo}>Novo Edital</Button>}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Editais cadastrados</CardTitle>
          <CardDescription>
            Número automático (EDT-0001), datas de inscrição e funções vinculadas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {carregando ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : editais.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum edital cadastrado.</p>
          ) : (
            <div className="space-y-3">
              {editais.map((e) => {
                const situacao = derivarSituacaoEditalOcupacao(
                  e.data_inicio_inscricao.slice(0, 10),
                  e.data_termino_inscricao.slice(0, 10),
                )
                const s = ROTULO_SITUACAO[situacao]
                return (
                  <div key={e.id} className="rounded-md border p-3">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold">{e.identificador}</span>
                          <Badge className={s.classe}>{s.texto}</Badge>
                        </div>
                        <p className="font-medium">{e.titulo}</p>
                        <p className="text-sm text-muted-foreground">Ano Letivo: {e.ano_letivo}</p>
                        <p className="text-sm text-muted-foreground">
                          Inscrições:{' '}
                          {e.data_inicio_inscricao.slice(0, 10).split('-').reverse().join('/')} a{' '}
                          {e.data_termino_inscricao.slice(0, 10).split('-').reverse().join('/')}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Funções vinculadas:{' '}
                          {e.funcoes.length === 0
                            ? 'nenhuma'
                            : e.funcoes.map((f) => f.nome).join(', ')}
                        </p>
                      </div>
                      {podeEditar && !carregandoPermissoes && (
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" onClick={() => abrirEdicao(e)}>
                            Editar
                          </Button>
                          <Button variant="destructive" size="sm" onClick={() => setExcluirAlvo(e)}>
                            Excluir
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {form.id ? 'Editar Edital' : 'Novo Edital de Ocupação de Funções'}
            </DialogTitle>
            <DialogDescription>
              {form.id
                ? 'Alterações gravadas com auditoria.'
                : 'O número do edital (EDT-0001) é gerado automaticamente.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="titulo-edital-ocupacao">Título do edital *</Label>
              <Input
                id="titulo-edital-ocupacao"
                value={form.titulo}
                onChange={(ev) => setForm((f) => ({ ...f, titulo: ev.target.value }))}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ano-letivo-edital-ocupacao">Relativo a qual Ano Letivo *</Label>
              <Select
                value={form.ano_letivo}
                onValueChange={(v) => setForm((f) => ({ ...f, ano_letivo: v }))}
              >
                <SelectTrigger id="ano-letivo-edital-ocupacao" className="w-full">
                  <SelectValue placeholder="Selecione o Ano Letivo" />
                </SelectTrigger>
                <SelectContent>
                  {ANOS_LETIVOS.map((a) => (
                    <SelectItem key={a} value={String(a)}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="inicio-inscricao-ocupacao">Início das inscrições *</Label>
                <Input
                  id="inicio-inscricao-ocupacao"
                  type="date"
                  value={form.data_inicio_inscricao}
                  onChange={(ev) =>
                    setForm((f) => ({ ...f, data_inicio_inscricao: ev.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="termino-inscricao-ocupacao">Término das inscrições *</Label>
                <Input
                  id="termino-inscricao-ocupacao"
                  type="date"
                  value={form.data_termino_inscricao}
                  onChange={(ev) =>
                    setForm((f) => ({ ...f, data_termino_inscricao: ev.target.value }))
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Funções vinculadas ao edital *</Label>
              <p className="text-xs text-muted-foreground">
                Marque as funções do catálogo que poderão ser escolhidas na inscrição. A lista
                mostra somente funções com o atributo "Processo de Ocupação de Funções" preenchido
                no cadastro de Funções.
              </p>
              <div className="max-h-60 space-y-2 overflow-y-auto rounded-md border p-3">
                {semFuncoesParticipantes ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma função participa do Processo de Ocupação — preencha o atributo no
                    cadastro de Funções.
                  </p>
                ) : (
                  <>
                    {funcoesParticipantes.map((f) => (
                      <label
                        key={f.id}
                        htmlFor={`fn-ocup-${f.id}`}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          id={`fn-ocup-${f.id}`}
                          checked={form.funcao_ids.includes(f.id)}
                          onCheckedChange={() => toggleFuncao(f.id)}
                        />
                        <span>{rotuloComProcesso(f)}</span>
                      </label>
                    ))}
                    {funcoesForaDoProcessoVinculadas.map((f) => (
                      <label
                        key={f.id}
                        htmlFor={`fn-ocup-${f.id}`}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          id={`fn-ocup-${f.id}`}
                          checked
                          onCheckedChange={() => toggleFuncao(f.id)}
                        />
                        <span className="italic text-muted-foreground">
                          {rotuloComProcesso(f)} — fora do processo
                        </span>
                      </label>
                    ))}
                  </>
                )}
              </div>
              {form.funcao_ids.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {form.funcao_ids.length} função(ões) selecionada(s):{' '}
                  {form.funcao_ids.map((id) => funcoesPorId.get(id)?.nome ?? '?').join(', ')}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogAberto(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Gravando…' : 'Gravar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!excluirAlvo} onOpenChange={(o) => !o && setExcluirAlvo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir edital</DialogTitle>
            <DialogDescription>
              Excluir o edital {excluirAlvo?.identificador} — {excluirAlvo?.titulo}? Esta ação não
              pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExcluirAlvo(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={excluir}>
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default EditalOcupacaoFuncoesPage
