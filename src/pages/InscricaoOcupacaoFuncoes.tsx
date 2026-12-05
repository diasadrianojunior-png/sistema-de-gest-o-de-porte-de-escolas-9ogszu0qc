/**
 * Página do módulo "Inscrição e Manifestação de Interesse na Ocupação de Funções"
 * (perfil Profissional Candidato e demais perfis conforme matriz).
 * Modelo de src/pages/InscricaoMovimentacao.tsx: dependência dinâmica
 * edital → funções e blocos com anexos obrigatórios.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Badge } from '@/components/ui/badge'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import {
  cancelarInscricaoOcupacao,
  documentosObrigatorios,
  getMinhasInscricoesOcupacao,
  gravarInscricaoOcupacao,
  MINIMO_CARGA_HORARIA_POS_EJA,
  PROCESSOS_SELETIVOS,
  ROTULO_ANEXO,
  ROTULO_PROCESSO,
  type DocumentoAnexoInput,
  type InscricaoOcupacaoCarregada,
  type ProcessoSeletivo,
  type TipoAnexoOcupacao,
} from '@/services/inscricao-ocupacao-funcoes'
import {
  getEditaisAbertosOcupacao,
  type EditalOcupacaoCarregado,
} from '@/services/editais-ocupacao-funcoes'
import { Etapa1MeusDados } from '@/components/Etapa1MeusDados'
import type { Funcao } from '@/types/gestao-escolar'

interface DocSelecionado {
  tipo: TipoAnexoOcupacao
  nome: string
  arquivo: File
}

export const InscricaoOcupacaoFuncoesPage = () => {
  const { toast } = useToast()
  const { user, isAdmin, canEdit, carregandoPermissoes } = useAuth()
  const podeEditar = isAdmin || canEdit('inscricao_ocupacao_funcoes')

  const [editais, setEditais] = useState<EditalOcupacaoCarregado[]>([])
  const [inscricoes, setInscricoes] = useState<InscricaoOcupacaoCarregada[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const [editalId, setEditalId] = useState('')
  const [funcaoIds, setFuncaoIds] = useState<string[]>([])
  const [processos, setProcessos] = useState<ProcessoSeletivo[]>([])
  const [nota, setNota] = useState('')
  const [faltas, setFaltas] = useState('')
  const [posEja, setPosEja] = useState<'sim' | 'nao'>('nao')
  const [cargaHoraria, setCargaHoraria] = useState('')
  const [instituicao, setInstituicao] = useState('')
  const [regimeAdaptacao, setRegimeAdaptacao] = useState(false)
  const [documentos, setDocumentos] = useState<DocSelecionado[]>([])

  // Etapa 1 — Atualização dos Meus Dados: avanço bloqueado até gravar
  const [etapa1Gravada, setEtapa1Gravada] = useState(false)

  const recarregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [listaEditais, minhas] = await Promise.all([
        getEditaisAbertosOcupacao(),
        getMinhasInscricoesOcupacao(),
      ])
      setEditais(listaEditais)
      setInscricoes(minhas)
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
    void recarregar()
  }, [recarregar])

  // Dependência dinâmica: ao trocar de edital, funções inválidas são removidas
  const editalSelecionado = useMemo(
    () => editais.find((e) => e.id === editalId) ?? null,
    [editais, editalId],
  )
  const funcoesDoEdital: Funcao[] = editalSelecionado?.funcoes ?? []

  // Ano letivo alvo da Etapa 1: anterior ao do edital selecionado (edital manda)
  const anoLetivoAlvo = editalSelecionado ? editalSelecionado.ano_letivo - 1 : null

  useEffect(() => {
    if (!editalId) return
    const idsValidos = new Set(funcoesDoEdital.map((f) => f.id))
    setFuncaoIds((atual) => atual.filter((id) => idsValidos.has(id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editalId])

  // Trocar de edital muda o ano alvo da Etapa 1: exige nova gravação
  useEffect(() => {
    setEtapa1Gravada(false)
  }, [editalId])

  const toggleFuncao = (id: string) =>
    setFuncaoIds((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]))

  const toggleProcesso = (p: ProcessoSeletivo) =>
    setProcessos((atual) => (atual.includes(p) ? atual.filter((x) => x !== p) : [...atual, p]))

  const tiposObrigatorios = useMemo(
    () => documentosObrigatorios(processos, regimeAdaptacao),
    [processos, regimeAdaptacao],
  )

  const setDoc = (tipo: TipoAnexoOcupacao, file: File | null) => {
    setDocumentos((atual) => {
      const semTipo = atual.filter((d) => d.tipo !== tipo)
      if (!file) return semTipo
      return [...semTipo, { tipo, nome: file.name, arquivo: file }]
    })
  }

  const docDe = (tipo: TipoAnexoOcupacao) => documentos.find((d) => d.tipo === tipo)

  const gravar = async () => {
    const documentosInput: DocumentoAnexoInput[] = documentos.map((d) => ({
      tipo: d.tipo,
      nome: d.nome,
      arquivo: d.arquivo,
    }))
    const payload = {
      edital_id: editalId,
      funcao_ids: funcaoIds,
      processos,
      nota_ficha_avaliacao: nota.trim() === '' ? null : Number(nota.replace(',', '.')),
      faltas_injustificadas_ano: faltas.trim() === '' ? null : parseInt(faltas, 10),
      pos_graduacao_eja: posEja === 'sim',
      carga_horaria_pos_eja:
        posEja === 'sim' && cargaHoraria.trim() !== '' ? parseInt(cargaHoraria, 10) : null,
      instituicao_credenciada_mec: posEja === 'sim' ? instituicao : null,
      regime_adaptacao: regimeAdaptacao,
      documentos: documentosInput,
      status: 'ATIVA',
    }

    setSalvando(true)
    try {
      await gravarInscricaoOcupacao(payload, funcoesDoEdital)
      toast({
        title: 'Inscrição gravada',
        description: 'Sua inscrição foi registrada com os anexos informados.',
      })
      setEditalId('')
      setFuncaoIds([])
      setProcessos([])
      setNota('')
      setFaltas('')
      setPosEja('nao')
      setCargaHoraria('')
      setInstituicao('')
      setRegimeAdaptacao(false)
      setDocumentos([])
      await recarregar()
    } catch (e) {
      // Mensagem clara dizendo quais documentos/anexos faltam
      toast({
        title: 'Não foi possível gravar',
        description: e instanceof Error ? e.message : String(e),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const cancelar = async (inscricao: InscricaoOcupacaoCarregada) => {
    try {
      await cancelarInscricaoOcupacao(inscricao)
      toast({ title: 'Inscrição cancelada' })
      await recarregar()
    } catch (e) {
      toast({
        title: 'Erro ao cancelar',
        description: e instanceof Error ? e.message : String(e),
        variant: 'destructive',
      })
    }
  }

  const handleEtapa1Gravada = useCallback(
    (resultado: { profissional_codigo: string | null; vaga_codigo: string | null }) => {
      setEtapa1Gravada(true)
      toast({
        title: 'Etapa 1 concluída',
        description: `Dados gravados (Profissional ${resultado.profissional_codigo ?? '—'}, Vaga ${resultado.vaga_codigo ?? '—'}). Você já pode continuar a inscrição.`,
      })
    },
    [toast],
  )

  const campoAnexo = (tipo: TipoAnexoOcupacao, obrigatorio: boolean) => {
    const selecionado = docDe(tipo)
    const id = `anexo-ocup-${tipo}`
    return (
      <div key={tipo} className="space-y-1">
        <Label htmlFor={id}>
          {ROTULO_ANEXO[tipo]} {obrigatorio && <span className="text-destructive">*</span>}
        </Label>
        <Input
          id={id}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={(ev) => setDoc(tipo, ev.target.files?.[0] ?? null)}
          aria-required={obrigatorio}
        />
        {selecionado && (
          <p className="text-xs text-muted-foreground">Selecionado: {selecionado.nome}</p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Inscrição e Manifestação de Interesse na Ocupação de Funções
          </h1>
          <p className="text-sm text-muted-foreground">
            Inscreva-se nos editais abertos, escolha as funções e anexe os documentos exigidos.
          </p>
        </div>
        <BotaoAjudaModulo menuKey="inscricao_ocupacao_funcoes" />
      </div>

      {carregandoPermissoes || carregando ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : (
        <>
          {!podeEditar && !carregandoPermissoes && (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                Você não tem permissão para registrar inscrições neste módulo.
              </CardContent>
            </Card>
          )}

          {podeEditar && (
            <Card>
              <CardHeader>
                <CardTitle>Edital de inscrição *</CardTitle>
                <CardDescription>
                  Selecione o edital para definir o ano letivo dos seus dados (Etapa 1 — ano do
                  edital − 1) e as funções vinculadas (Etapa 2). Obrigatório antes de começar.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Label htmlFor="edital-ocupacao">Edital de inscrição *</Label>
                  <select
                    id="edital-ocupacao"
                    value={editalId}
                    onChange={(ev) => setEditalId(ev.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">Selecione o edital…</option>
                    {editais.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.identificador} — {e.titulo} (inscrições até{' '}
                        {e.data_termino_inscricao.slice(0, 10).split('-').reverse().join('/')})
                      </option>
                    ))}
                  </select>
                  {editais.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Nenhum edital com inscrição aberta no momento.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {podeEditar && (
            <Card>
              <CardHeader>
                <CardTitle>
                  Etapa 1 — Atualização dos Meus Dados{' '}
                  {etapa1Gravada && (
                    <Badge variant="default" className="ml-2 align-middle">
                      Gravada
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  Antes de manifestar interesse, atualize os seus dados (Profissional e a vaga por
                  você ocupada no ano letivo {anoLetivoAlvo ?? '—'}, anterior ao ano do edital). É
                  obrigatório gravar esta etapa antes de avançar.
                  {!anoLetivoAlvo &&
                    ' Selecione o edital acima para definir o ano letivo de referência.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Etapa1MeusDados anoLetivoAlvo={anoLetivoAlvo} onGravado={handleEtapa1Gravada} />
              </CardContent>
            </Card>
          )}

          {podeEditar && (
            <Card className={!etapa1Gravada ? 'opacity-60' : undefined}>
              <CardHeader>
                <CardTitle>
                  Etapa 2 — Nova inscrição{' '}
                  {!etapa1Gravada && (
                    <Badge variant="secondary" className="ml-2 align-middle">
                      Bloqueada até gravar a Etapa 1
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  Somente editais com inscrição aberta são listados (seleção no topo da página); as
                  funções mostradas são as vinculadas ao edital selecionado.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label>Funções (entre as vinculadas ao edital) *</Label>
                  {!editalId ? (
                    <p className="text-xs text-muted-foreground">
                      Selecione primeiro o edital no topo da página.
                    </p>
                  ) : funcoesDoEdital.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Este edital não tem funções vinculadas.
                    </p>
                  ) : (
                    <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-3">
                      {funcoesDoEdital.map((f) => (
                        <label
                          key={f.id}
                          htmlFor={`esc-ocup-${f.id}`}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            id={`esc-ocup-${f.id}`}
                            checked={funcaoIds.includes(f.id)}
                            onCheckedChange={() => toggleFuncao(f.id)}
                          />
                          <span>{f.nome}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-4 rounded-md border p-4">
                  <div>
                    <h3 className="font-semibold">Programas da Educação Especial</h3>
                    <p className="text-xs text-muted-foreground">
                      Dados e processos seletivos da educação especial.
                    </p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="nota-ocupacao">
                        Nota da Ficha de Avaliação de Desempenho
                      </Label>
                      <Input
                        id="nota-ocupacao"
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={nota}
                        onChange={(ev) => setNota(ev.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="faltas-ocupacao">
                        Número de Faltas Injustificadas no Ano em Curso
                      </Label>
                      <Input
                        id="faltas-ocupacao"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={faltas}
                        onChange={(ev) => setFaltas(ev.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Tem, ou não, Pós-Graduação em EJA</Label>
                    <RadioGroup
                      value={posEja}
                      onValueChange={(v) => setPosEja(v as 'sim' | 'nao')}
                      className="flex gap-6"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem id="pos-eja-sim" value="sim" />
                        <Label htmlFor="pos-eja-sim" className="font-normal">
                          Sim
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem id="pos-eja-nao" value="nao" />
                        <Label htmlFor="pos-eja-nao" className="font-normal">
                          Não
                        </Label>
                      </div>
                    </RadioGroup>
                  </div>
                  {posEja === 'sim' && (
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="carga-horaria-ocupacao">
                          Carga horária da Pós em EJA (mínimo {MINIMO_CARGA_HORARIA_POS_EJA} h){' '}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="carga-horaria-ocupacao"
                          type="number"
                          min={MINIMO_CARGA_HORARIA_POS_EJA}
                          inputMode="numeric"
                          value={cargaHoraria}
                          onChange={(ev) => setCargaHoraria(ev.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="instituicao-ocupacao">
                          Instituição credenciada no MEC <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="instituicao-ocupacao"
                          value={instituicao}
                          onChange={(ev) => setInstituicao(ev.target.value)}
                          autoComplete="off"
                        />
                      </div>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Processo Seletivo (multi-seleção)</Label>
                    <div className="grid gap-2 md:grid-cols-2">
                      {PROCESSOS_SELETIVOS.map((p) => (
                        <label
                          key={p}
                          htmlFor={`proc-ocup-${p}`}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            id={`proc-ocup-${p}`}
                            checked={processos.includes(p)}
                            onCheckedChange={() => toggleProcesso(p)}
                          />
                          <span>{ROTULO_PROCESSO[p]}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  {tiposObrigatorios.filter((t) => t !== 'LAUDO_MEDICO' && t !== 'INSPECAO_MEDICA')
                    .length > 0 && (
                    <div className="space-y-3 rounded-md border bg-muted/40 p-3">
                      <p className="text-sm font-medium">
                        Documentos exigidos pelos processos selecionados
                      </p>
                      {tiposObrigatorios
                        .filter((t) => t !== 'LAUDO_MEDICO' && t !== 'INSPECAO_MEDICA')
                        .map((t) => campoAnexo(t, true))}
                    </div>
                  )}
                </div>

                <div className="space-y-4 rounded-md border p-4">
                  <div>
                    <h3 className="font-semibold">
                      Processo de Ocupação de Vagas (regime de adaptação)
                    </h3>
                    <label htmlFor="regime-adaptacao" className="flex items-center gap-2 text-sm">
                      <Checkbox
                        id="regime-adaptacao"
                        checked={regimeAdaptacao}
                        onCheckedChange={(c) => setRegimeAdaptacao(c === true)}
                      />
                      <span>Participo pelo regime de adaptação</span>
                    </label>
                  </div>
                  {regimeAdaptacao && (
                    <div className="space-y-3 rounded-md border bg-muted/40 p-3">
                      <p className="text-sm font-medium">
                        Anexos obrigatórios do regime de adaptação
                      </p>
                      {(['LAUDO_MEDICO', 'INSPECAO_MEDICA'] as TipoAnexoOcupacao[]).map((t) =>
                        campoAnexo(t, true),
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2">
                  {!etapa1Gravada && (
                    <p className="text-xs text-muted-foreground">
                      Grave a Etapa 1 (Atualização dos Meus Dados) para liberar a gravação da
                      inscrição.
                    </p>
                  )}
                  <Button onClick={gravar} disabled={salvando || !editalId || !etapa1Gravada}>
                    {salvando ? 'Gravando…' : 'Gravar Inscrição'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Minhas inscrições</CardTitle>
              <CardDescription>Inscrições registradas neste módulo.</CardDescription>
            </CardHeader>
            <CardContent>
              {inscricoes.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma inscrição registrada.</p>
              ) : (
                <div className="space-y-3">
                  {inscricoes.map((i) => (
                    <div key={i.id} className="rounded-md border p-3">
                      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold">
                              {i.identificador}
                            </span>
                            <Badge variant={i.status === 'ATIVA' ? 'default' : 'secondary'}>
                              {i.status}
                            </Badge>
                          </div>
                          <p className="text-sm">
                            Edital: {i.edital_identificador} — {i.edital_titulo}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Funções: {i.funcoes.map((f) => f.nome).join(', ') || '—'}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Processos:{' '}
                            {i.processos.map((p) => ROTULO_PROCESSO[p]).join(', ') || '—'}
                          </p>
                          <p className="text-sm text-muted-foreground">Anexos: {i.anexos.length}</p>
                        </div>
                        {i.status === 'ATIVA' && user && i.user_id === user.id && (
                          <Button variant="destructive" size="sm" onClick={() => cancelar(i)}>
                            Cancelar
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

export default InscricaoOcupacaoFuncoesPage
