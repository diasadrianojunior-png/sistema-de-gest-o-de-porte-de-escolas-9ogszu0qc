import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileSpreadsheet, UploadCloud, ChevronLeft } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { BotaoAjudaModulo } from '@/components/BotaoAjudaModulo'
import {
  carregarLotesImportacao,
  carregarExcecoesImportacao,
  previaImportacaoProfissionais,
  gravarImportacaoProfissionais,
  reverterImportacaoProfissionais,
  type LoteImportacaoLista,
  type LinhaPreviaImportacao,
  type PreviaImportacao,
  type ResultadoImportacao,
} from '@/services/profissionais-importacao'
import {
  detectarConflitosCpf,
  type ConflitoCpf,
  type TipoConflitoCpf,
} from '@/services/profissionais-cpf-duplicado'
import { PreviaImportacaoTabela } from '@/components/PreviaImportacaoTabela'
import { BannerConflitosCpf } from '@/components/BannerConflitosCpf'
import { BannerCpfVazioInvalido } from '@/components/BannerCpfVazioInvalido'
import { BarraProgressoGravacao, type EstagioGravacao } from '@/components/BarraProgressoGravacao'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { registrarAuditoria } from '@/services/auditoria'

type Passo = 'upload' | 'previa' | 'gravado'

const ROTULO_TELA = 'Importação de Profissionais'

const CARDS_TOTAIS = [
  { chave: 'totalLinhas', rotulo: 'Linhas no arquivo', classe: 'text-slate-700' },
  { chave: 'importados', rotulo: 'Profissionais a criar', classe: 'text-emerald-600' },
  { chave: 'atualizados', rotulo: 'A atualizar', classe: 'text-sky-600' },
  { chave: 'ignorados', rotulo: 'Sem ação (ignorados)', classe: 'text-slate-500' },
  {
    chave: 'comEspecialidadeAtribuida',
    rotulo: 'Com especialidade atribuída',
    classe: 'text-violet-600',
  },
  { chave: 'foraDaEducacao', rotulo: 'Títulos fora da educação', classe: 'text-amber-600' },
  { chave: 'emExcecao', rotulo: 'Em exceção', classe: 'text-red-600' },
] as const

interface ExcecaoImportacao {
  id: string
  nome_profissional: string
  email_profissional: string
  original: string
  motivo: string
  resolvido: boolean
  especialidade_nome_corrigida: string | null
}

export default function ImportacaoProfissionais() {
  const [passo, setPasso] = useState<Passo>('upload')
  const [carregandoPrevia, setCarregandoPrevia] = useState(false)
  const [previa, setPrevia] = useState<PreviaImportacao | null>(null)
  const [arquivoNome, setArquivoNome] = useState('')
  const [arquivoSelecionado, setArquivoSelecionado] = useState<File | null>(null)
  const [conflitosCpf, setConflitosCpf] = useState<ConflitoCpf[]>([])
  const [conflitosPorLinha, setConflitosPorLinha] = useState<Map<number, Set<TipoConflitoCpf>>>(
    new Map(),
  )
  const [gravando, setGravando] = useState(false)
  const [estagioGravacao, setEstagioGravacao] = useState<EstagioGravacao | null>(null)
  const [mensagemGravacao, setMensagemGravacao] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null)
  const [lotes, setLotes] = useState<LoteImportacaoLista[]>([])
  const [excecoes, setExcecoes] = useState<ExcecaoImportacao[]>([])
  // Checkbox do usuário: com ele marcado, a RPC cria no catálogo os valores de
  // Gênero/Etnia/Estado Civil preenchidos na planilha que não casaram.
  const [criarCatalogo, setCriarCatalogo] = useState(false)
  const inputArquivoRef = useRef<HTMLInputElement>(null)

  const temConflitoRecusavel = useMemo(
    () => conflitosCpf.some((c) => c.tipo === 'NO_ARQUIVO' || c.tipo === 'JA_CADASTRADO'),
    [conflitosCpf],
  )

  const carregarListas = useCallback(async () => {
    try {
      const [ls, ex] = await Promise.all([carregarLotesImportacao(), carregarExcecoesImportacao()])
      setLotes(ls)
      setExcecoes(ex as ExcecaoImportacao[])
    } catch {
      toast({
        title: 'Falha ao carregar lotes recentes',
        description: 'Não foi possível ler o histórico de importações.',
        variant: 'destructive',
      })
    }
  }, [])

  useEffect(() => {
    carregarListas()
  }, [carregarListas])

  const gerarPrevia = async (arquivo: File) => {
    setCarregandoPrevia(true)
    setPrevia(null)
    setConflitosCpf([])
    setConflitosPorLinha(new Map())
    setMensagemGravacao(null)
    setResultado(null)
    setCriarCatalogo(false)
    setArquivoNome(arquivo.name)
    setArquivoSelecionado(arquivo)
    try {
      const p = await previaImportacaoProfissionais(arquivo)
      setPrevia(p)
      setPasso('previa')
      // Detecção de CPFs (não bloqueia a prévia se falhar).
      try {
        const deteccao = await detectarConflitosCpf(p.linhas)
        setConflitosCpf(deteccao.conflitos)
        setConflitosPorLinha(deteccao.mapaPorLinha)
      } catch {
        // A RPC recusa na gravação de qualquer forma.
      }
    } catch (e) {
      toast({
        title: 'Falha ao ler a planilha',
        description: e instanceof Error ? e.message : 'Erro desconhecido.',
        variant: 'destructive',
      })
      setArquivoSelecionado(null)
    } finally {
      setCarregandoPrevia(false)
    }
  }

  const confirmarGravacao = async () => {
    if (!previa || !arquivoSelecionado || gravando) return
    setGravando(true)
    setMensagemGravacao(null)
    setResultado(null)
    setEstagioGravacao('enviando')
    // Etapas do frontend: a RPC é uma única chamada — os estágios avançam
    // por etapas do processo no cliente e a barra fica indeterminada na espera.
    await new Promise((r) => setTimeout(r, 350))
    setEstagioGravacao('gravando')
    try {
      const res = await gravarImportacaoProfissionais(previa.linhas, arquivoNome, criarCatalogo)
      setEstagioGravacao('registrando')
      await new Promise((r) => setTimeout(r, 250))
      setEstagioGravacao('sucesso')
      setResultado(res)
      setMensagemGravacao('Importação gravada com sucesso')
      toast({
        title: 'Importação gravada com sucesso',
        description: 'Os profissionais e formações foram registrados.',
      })
      await registrarAuditoria({
        entidade: 'Importação de Profissionais',
        acao: 'CRIAR',
        descricao: `Gravação do lote do arquivo ${arquivoNome}`,
        detalhes: {
          arquivo: arquivoNome,
          importados: res.resultado?.importados ?? 0,
          atualizados: res.resultado?.atualizados ?? 0,
        },
      })
      await carregarListas()
    } catch (e) {
      setEstagioGravacao('erro')
      const msg = e instanceof Error ? e.message : 'Falha ao gravar a importação.'
      setMensagemGravacao(msg)
      toast({ title: 'Falha na gravação', description: msg, variant: 'destructive' })
    } finally {
      setGravando(false)
    }
  }

  const descartarPrevia = () => {
    setPasso('upload')
    setPrevia(null)
    setCriarCatalogo(false)
    setConflitosCpf([])
    setConflitosPorLinha(new Map())
    setMensagemGravacao(null)
    setResultado(null)
    setEstagioGravacao(null)
    setArquivoSelecionado(null)
    setArquivoNome('')
    if (inputArquivoRef.current) inputArquivoRef.current.value = ''
  }

  const reverterLote = async (loteId: string, codigo: string | null) => {
    try {
      const r = await reverterImportacaoProfissionais(loteId)
      toast({
        title: `Lote ${codigo ?? loteId} revertido`,
        description: `${r.profissionais_removidos} profissionais e ${r.formacoes_removidas} formações removidos.`,
      })
      await registrarAuditoria({
        entidade: 'Importação de Profissionais',
        acao: 'EXCLUIR',
        descricao: `Reversão do lote ${codigo ?? loteId}`,
        registro_codigo: loteId,
        detalhes: { lote: loteId, codigo: codigo ?? null },
      })
      await carregarListas()
    } catch (e) {
      toast({
        title: 'Falha ao reverter o lote',
        description: e instanceof Error ? e.message : 'Erro desconhecido.',
        variant: 'destructive',
      })
    }
  }

  if (passo === 'upload') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{ROTULO_TELA}</h1>
            <p className="text-sm text-slate-500">
              Importe a planilha da CAME com os profissionais da rede.
            </p>
          </div>
          <BotaoAjudaModulo menuKey="importacao_profissionais" />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UploadCloud className="w-5 h-5 text-primary" />
              Selecionar planilha (.xlsx)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="arquivo-importacao">Arquivo</Label>
              <Input
                id="arquivo-importacao"
                ref={inputArquivoRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) gerarPrevia(f)
                }}
                disabled={carregandoPrevia}
              />
            </div>
            {carregandoPrevia && (
              <p className="text-sm text-slate-500" role="status">
                Lendo a planilha e montando a pré-visualização…
              </p>
            )}
            <Separator />
            <div>
              <h2 className="text-sm font-semibold text-slate-700 mb-2">Lotes recentes</h2>
              {lotes.some((l) => l.status === 'GRAVADO' && !l.tem_rastreio) && (
                <div
                  className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
                  role="status"
                >
                  <span className="font-semibold">
                    Atenção: há lotes antigos sem rastreio detalhado na listagem abaixo.
                  </span>{' '}
                  Vieram do mecanismo anterior a 06/12 e não registram quais profissionais criaram.
                  Ordem recomendada: reverta os lotes antigos (do mais recente para o mais antigo,
                  ou todos) e depois reimporte a planilha uma única vez com o sistema corrigido — a
                  reversão de um lote antigo remove os profissionais criados por importação ainda
                  presentes (marcador IMP- no código SAMA), preservando quem tem vínculo de vaga ou
                  código SAMA real.
                </div>
              )}
              {lotes.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma importação gravada ainda.</p>
              ) : (
                <div className="rounded-lg border border-slate-200 overflow-x-auto">
                  <table className="w-full text-xs">
                    <caption className="sr-only">Lotes de importação recentes</caption>
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Lote
                        </th>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Arquivo
                        </th>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Linhas
                        </th>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Criados
                        </th>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Atualizados
                        </th>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Status
                        </th>
                        <th scope="col" className="px-3 py-2 text-left font-semibold">
                          Ações
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {lotes.map((l) => (
                        <tr key={l.id} className="border-t border-slate-100">
                          <td className="px-3 py-1.5 font-medium text-slate-700">
                            {l.codigo ?? l.id.slice(0, 8)}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">{l.arquivo_nome}</td>
                          <td className="px-3 py-1.5 text-slate-600">{l.total_linhas}</td>
                          <td className="px-3 py-1.5 text-emerald-700">{l.profissionais_novos}</td>
                          <td className="px-3 py-1.5 text-sky-700">
                            {l.profissionais_atualizados}
                          </td>
                          <td className="px-3 py-1.5">
                            <div className="flex flex-col items-start gap-1">
                              <Badge variant="outline" className="text-[10px]">
                                {l.status}
                              </Badge>
                              {!l.tem_rastreio && (
                                <span
                                  className="text-[10px] text-amber-800 max-w-[180px]"
                                  title="Lote do mecanismo antigo, sem rastreio em importacoes_profissionais_itens."
                                >
                                  Lote antigo, sem rastreio detalhado — a reversão remove os
                                  profissionais criados por importação ainda presentes (marcador
                                  IMP- no código SAMA).
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-1.5">
                            {l.status === 'GRAVADO' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => reverterLote(l.id, l.codigo)}
                              >
                                Reverter
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {excecoes.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-slate-700 mb-2">
                  Exceções pendentes ({excecoes.length})
                </h2>
                <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside">
                  {excecoes.slice(0, 10).map((ex) => (
                    <li key={ex.id}>
                      <span className="font-medium">{ex.nome_profissional}</span> — “{ex.original}”:{' '}
                      {ex.motivo}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={descartarPrevia}
            aria-label="Voltar para a seleção de arquivo"
            disabled={gravando}
          >
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{ROTULO_TELA}</h1>
            <p className="text-sm text-slate-500">
              Pré-visualização de <span className="font-medium">{arquivoNome}</span>
            </p>
          </div>
        </div>
        <BotaoAjudaModulo menuKey="importacao_profissionais" />
      </div>

      {mensagemGravacao && resultado && (
        <div
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          {mensagemGravacao}
        </div>
      )}
      {mensagemGravacao && estagioGravacao === 'erro' && !resultado && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {mensagemGravacao}
        </div>
      )}

      {estagioGravacao && (
        <BarraProgressoGravacao estagio={estagioGravacao} totalLinhas={previa?.importados ?? 0} />
      )}

      <BannerCpfVazioInvalido
        vazias={
          previa?.linhas
            ?.filter((l) => l.situacaoCpf === 'VAZIO')
            .map((l) => ({ linha: l.linha, nome: l.nome, email: l.email, cpf: l.cpf })) ?? []
        }
        invalidas={
          previa?.linhas
            ?.filter((l) => l.situacaoCpf === 'INVALIDO')
            .map((l) => ({ linha: l.linha, nome: l.nome, email: l.email, cpf: l.cpf })) ?? []
        }
      />

      {previa && previa.statusIlegivel > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="status"
        >
          <span className="font-medium">
            {previa.statusIlegivel} linha(s) com status ilegível — assumirá 'PS'.
          </span>{' '}
          O Status vazio ou não reconhecido da planilha é gravado como 'PS'.
        </div>
      )}

      {previa && previa.periodoForaCatalogo > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="status"
        >
          <span className="font-medium">
            {previa.periodoForaCatalogo} linha(s) com período de fixação fora do catálogo
            (Manhã/Tarde/Integral/Noite) — será gravado vazio.
          </span>
        </div>
      )}

      {previa && previa.matriculasSemData > 0 && (
        <div
          className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800"
          role="status"
        >
          <span className="font-medium">
            {previa.matriculasSemData} linha(s) com matrícula sem data de ingresso legível — a
            matrícula será gravada sem a data.
          </span>
        </div>
      )}

      {previa && previa.nascimentoIlegivel > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="status"
        >
          <span className="font-medium">
            {previa.nascimentoIlegivel} linha(s) com data de nascimento ilegível — o campo ficará
            vazio e pode ser preenchido depois no cadastro.
          </span>
        </div>
      )}

      {previa && previa.generoNaoEncontrado > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="status"
        >
          <span className="font-medium">
            {previa.generoNaoEncontrado} linha(s) com Gênero fora do catálogo
          </span>{' '}
          — valores: {previa.generosNaoEncontrados.join(', ')}. Sem marcar a opção abaixo, a linha
          grava o Gênero vazio (NULL).
        </div>
      )}
      {previa && previa.etniaNaoEncontrada > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="status"
        >
          <span className="font-medium">
            {previa.etniaNaoEncontrada} linha(s) com Etnia fora do catálogo
          </span>{' '}
          — valores: {previa.etniasNaoEncontradas.join(', ')}. Sem marcar a opção abaixo, a linha
          grava a Etnia vazia (NULL).
        </div>
      )}
      {previa && previa.estadoCivilNaoEncontrado > 0 && (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          role="status"
        >
          <span className="font-medium">
            {previa.estadoCivilNaoEncontrado} linha(s) com Estado Civil fora do catálogo
          </span>{' '}
          — valores: {previa.estadosCivisNaoEncontrados.join(', ')}. Sem marcar a opção abaixo, a
          linha grava o Estado Civil vazio (NULL).
        </div>
      )}

      {previa && previa.especializacoesNovas.length > 0 && (
        <div
          className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800"
          role="status"
        >
          <span className="font-medium">
            {previa.especializacoesNovas.length} novas especializações serão criadas no catálogo:
          </span>
          <ul className="mt-1.5 list-disc list-inside text-xs space-y-0.5">
            {previa.especializacoesNovas.map((nome) => (
              <li key={nome}>{nome}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {CARDS_TOTAIS.map((c) => (
          <Card key={c.chave}>
            <CardContent className="pt-4 pb-3 px-4">
              <p className="text-xs text-slate-500">{c.rotulo}</p>
              <p className={`text-2xl font-bold ${c.classe}`}>{previa ? previa[c.chave] : '—'}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {passo === 'previa' && previa && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="w-5 h-5 text-primary" />
              Pré-visualização (nada foi gravado ainda)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <BannerConflitosCpf conflitos={conflitosCpf} />
            <BannerCpfVazioInvalido
              vazias={previa.linhas
                .filter((l) => l.situacaoCpf === 'VAZIO')
                .map((l) => ({ linha: l.linha, nome: l.nome, email: l.email, cpf: l.cpf }))}
              invalidas={previa.linhas
                .filter((l) => l.situacaoCpf === 'INVALIDO')
                .map((l) => ({ linha: l.linha, nome: l.nome, email: l.email, cpf: l.cpf }))}
            />
            <PreviaImportacaoTabela
              linhas={previa.linhas}
              conflitosCpfPorLinha={conflitosPorLinha}
            />
            <Separator />
            {(previa.generoNaoEncontrado > 0 ||
              previa.etniaNaoEncontrada > 0 ||
              previa.estadoCivilNaoEncontrado > 0) && (
              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <Checkbox
                  id="criar-catalogo-nao-encontrado"
                  checked={criarCatalogo}
                  onCheckedChange={(v) => setCriarCatalogo(v === true)}
                  disabled={gravando}
                />
                <div className="space-y-0.5">
                  <Label
                    htmlFor="criar-catalogo-nao-encontrado"
                    className="text-sm font-medium text-slate-700 cursor-pointer"
                  >
                    Criar valores de catálogo não encontrados
                  </Label>
                  <p className="text-xs text-slate-500">
                    Marque para criar no catálogo os valores de Gênero/Etnia/Estado Civil que não
                    casaram. Desmarcado, essas linhas gravam o campo vazio (NULL).
                  </p>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={confirmarGravacao} disabled={gravando}>
                {gravando ? 'Gravando…' : 'Confirmar Gravação'}
              </Button>
              <Button variant="outline" onClick={descartarPrevia} disabled={gravando}>
                Descartar Pré-visualização
              </Button>
              {temConflitoRecusavel && !gravando && (
                <p className="text-xs text-red-700">
                  Há CPFs com conflito: a gravação será recusada pelo servidor. Corrija a planilha e
                  gere a pré-visualização novamente.
                </p>
              )}
              {previa.cpfInvalido > 0 && !gravando && (
                <p className="text-xs text-red-700">
                  Há CPF(s) com dígito verificador inválido: a gravação será recusada. Corrija a
                  planilha e gere a pré-visualização novamente.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
