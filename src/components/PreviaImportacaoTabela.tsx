import { useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { PaginacaoTabela, ITENS_POR_PAGINA_PADRAO } from '@/components/PaginacaoTabela'
import type { LinhaPreviaImportacao, SituacaoCpfLinha } from '@/services/profissionais-importacao'
import {
  ROTULO_TIPO_CONFLITO_CPF,
  type TipoConflitoCpf,
} from '@/services/profissionais-cpf-duplicado'
import { ROTULOS_CLASSIFICACAO } from '@/services/profissionais-importacao-parser'

type FiltroCategoria =
  | 'todos'
  | 'excecoes'
  | 'fora_educacao'
  | 'cpf_vazio_invalido'
  | 'status_ilegivel'
  | 'periodo_fora'
  | 'nascimento_ilegivel'
  | 'esp_novas'
  | 'catalogo_nao_encontrado'

const CLASSE_SINALIZACAO = 'text-[10px] bg-amber-50 text-amber-700 border-amber-200'

const ROTULO_SITUACAO_CPF: Record<SituacaoCpfLinha, string | null> = {
  OK: null,
  VAZIO: 'CPF não informado',
  INVALIDO: 'CPF inválido (dígito verificador não confere)',
}

const COR_SITUACAO_CPF: Record<Exclude<SituacaoCpfLinha, 'OK'>, string> = {
  VAZIO: 'text-[10px] bg-amber-50 text-amber-700 border-amber-200',
  INVALIDO: 'text-[10px] bg-red-100 text-red-800 border-red-300',
}

const OPCOES_ITENS_POR_PAGINA = [10, 50, 100] as const

/** 'AAAA-MM-DD' → 'dd/mm/aaaa' (mantém null/vazio como está). */
const formatarDataBr = (iso: string | null): string | null => {
  if (!iso) return null
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return iso
  return `${m[3]}/${m[2]}/${m[1]}`
}

const corClassificacao: Record<string, string> = {
  INVALIDO_EXCECAO: 'bg-red-50 text-red-700 border-red-200',
  FORA_DA_EDUCACAO: 'bg-amber-50 text-amber-700 border-amber-200',
  EDUCACAO_SEM_ESPECIALIDADE: 'bg-sky-50 text-sky-700 border-sky-200',
  EDUCACAO_COM_ESPECIALIDADE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
}

/** Linha com pelo menos uma formação classificada como fora da educação. */
const temForaDaEducacao = (l: LinhaPreviaImportacao) =>
  l.formacoes.some((f) => f.classificacao === 'FORA_DA_EDUCACAO')

interface PreviaImportacaoTabelaProps {
  linhas: LinhaPreviaImportacao[]
  /** Mapa linha do arquivo → conflitos de CPF detectados na prévia. */
  conflitosCpfPorLinha?: Map<number, Set<TipoConflitoCpf>>
}

/**
 * Tabela da pré-visualização da importação de profissionais, com filtro por
 * categoria e paginação. É só visualização: não altera a prévia nem a gravação.
 */
export function PreviaImportacaoTabela({
  linhas,
  conflitosCpfPorLinha,
}: PreviaImportacaoTabelaProps) {
  const [filtro, setFiltro] = useState<FiltroCategoria>('todos')
  const [pagina, setPagina] = useState(1)
  const [itensPorPagina, setItensPorPagina] = useState<number>(ITENS_POR_PAGINA_PADRAO)

  // Nova prévia: volta para a primeira página.
  useEffect(() => {
    setPagina(1)
  }, [linhas])

  const totalExcecoes = useMemo(() => linhas.filter((l) => l.temExcecao).length, [linhas])
  const totalForaEducacao = useMemo(() => linhas.filter(temForaDaEducacao).length, [linhas])
  const totalCpfVazioInvalido = useMemo(
    () => linhas.filter((l) => l.situacaoCpf === 'VAZIO' || l.situacaoCpf === 'INVALIDO').length,
    [linhas],
  )
  const totalStatusIlegivel = useMemo(() => linhas.filter((l) => !l.status).length, [linhas])
  const totalPeriodoFora = useMemo(
    () => linhas.filter((l) => l.periodo_fixacao_original && !l.periodo_fixacao).length,
    [linhas],
  )
  const totalNascimentoIlegivel = useMemo(
    () => linhas.filter((l) => l.nascimentoIlegivel).length,
    [linhas],
  )
  const totalEspNovas = useMemo(
    () =>
      linhas.filter((l) =>
        l.formacoes.some((f) => f.classificacao === 'EDUCACAO_SEM_ESPECIALIDADE'),
      ).length,
    [linhas],
  )
  const totalCatalogoNaoEncontrado = useMemo(
    () =>
      linhas.filter(
        (l) => l.generoNaoEncontrado || l.etniaNaoEncontrada || l.estadoCivilNaoEncontrado,
      ).length,
    [linhas],
  )
  // Colunas de Informações Complementares presentes na planilha (para esconder
  // colunas que a planilha sequer tem).
  const temColunaComplementar = useMemo(
    () => ({
      genero: linhas.some((l) => l.tem_coluna_genero),
      etnia: linhas.some((l) => l.tem_coluna_etnia),
      estadoCivil: linhas.some((l) => l.tem_coluna_estado_civil),
      foneResidencial: linhas.some((l) => l.tem_coluna_fone_residencial),
      foneCelular: linhas.some((l) => l.tem_coluna_fone_celular),
      foneRecado: linhas.some((l) => l.tem_coluna_fone_recado),
    }),
    [linhas],
  )
  const totalColunasComplementares = Object.values(temColunaComplementar).filter(Boolean).length

  const linhasFiltradas = useMemo(() => {
    if (filtro === 'excecoes') return linhas.filter((l) => l.temExcecao)
    if (filtro === 'cpf_vazio_invalido')
      return linhas.filter((l) => l.situacaoCpf === 'VAZIO' || l.situacaoCpf === 'INVALIDO')
    if (filtro === 'fora_educacao') return linhas.filter(temForaDaEducacao)
    if (filtro === 'status_ilegivel') return linhas.filter((l) => !l.status)
    if (filtro === 'periodo_fora')
      return linhas.filter((l) => l.periodo_fixacao_original && !l.periodo_fixacao)
    if (filtro === 'nascimento_ilegivel') return linhas.filter((l) => l.nascimentoIlegivel)
    if (filtro === 'esp_novas')
      return linhas.filter((l) =>
        l.formacoes.some((f) => f.classificacao === 'EDUCACAO_SEM_ESPECIALIDADE'),
      )
    if (filtro === 'catalogo_nao_encontrado')
      return linhas.filter(
        (l) => l.generoNaoEncontrado || l.etniaNaoEncontrada || l.estadoCivilNaoEncontrado,
      )
    return linhas
  }, [linhas, filtro])

  const totalPaginas = Math.max(1, Math.ceil(linhasFiltradas.length / itensPorPagina))
  const paginaValida = Math.min(Math.max(1, pagina), totalPaginas)
  const inicio = (paginaValida - 1) * itensPorPagina
  const linhasPagina = linhasFiltradas.slice(inicio, inicio + itensPorPagina)

  const mudarFiltro = (valor: FiltroCategoria) => {
    setFiltro(valor)
    setPagina(1)
  }

  const mudarItensPorPagina = (valor: number) => {
    setItensPorPagina(valor)
    setPagina(1)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="previa-filtro-categoria">Categoria</Label>
          <select
            id="previa-filtro-categoria"
            value={filtro}
            onChange={(e) => mudarFiltro(e.target.value as FiltroCategoria)}
            className="flex h-9 min-w-[220px] rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="todos">Todos ({linhas.length})</option>
            <option value="excecoes">Só exceções ({totalExcecoes})</option>
            <option value="fora_educacao">Só fora da educação ({totalForaEducacao})</option>
            <option value="cpf_vazio_invalido">
              Só CPF vazio/inválido ({totalCpfVazioInvalido})
            </option>
            <option value="status_ilegivel">Só status ilegível ({totalStatusIlegivel})</option>
            <option value="periodo_fora">Só período fora do catálogo ({totalPeriodoFora})</option>
            <option value="nascimento_ilegivel">
              Só nascimento ilegível ({totalNascimentoIlegivel})
            </option>
            <option value="esp_novas">Só especializações novas ({totalEspNovas})</option>
            <option value="catalogo_nao_encontrado">
              Só catálogo não encontrado ({totalCatalogoNaoEncontrado})
            </option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="previa-itens-por-pagina">Linhas por página</Label>
          <select
            id="previa-itens-por-pagina"
            value={itensPorPagina}
            onChange={(e) => mudarItensPorPagina(Number(e.target.value))}
            className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {OPCOES_ITENS_POR_PAGINA.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <caption className="sr-only">Linhas da pré-visualização da importação</caption>
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Linha
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Nome
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                E-mail
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Unidade
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Formações / Especialidade
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Status
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                SAMA
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Período
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Matrículas
              </th>
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Nascimento
              </th>
              {temColunaComplementar.genero && (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Gênero
                </th>
              )}
              {temColunaComplementar.etnia && (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Etnia
                </th>
              )}
              {temColunaComplementar.estadoCivil && (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Estado Civil
                </th>
              )}
              {temColunaComplementar.foneResidencial && (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Fone Residencial
                </th>
              )}
              {temColunaComplementar.foneCelular && (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Fone Celular
                </th>
              )}
              {temColunaComplementar.foneRecado && (
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  Fone de Recados
                </th>
              )}
              <th scope="col" className="px-3 py-2 text-left font-semibold">
                Exceção
              </th>
            </tr>
          </thead>
          <tbody>
            {linhasPagina.length === 0 && (
              <tr className="border-t border-slate-100">
                <td
                  colSpan={11 + totalColunasComplementares}
                  className="px-3 py-4 text-center text-slate-500"
                >
                  Nenhuma linha nesta categoria.
                </td>
              </tr>
            )}
            {linhasPagina.map((l) => {
              const conflitos = conflitosCpfPorLinha?.get(l.linha)
              const temConflitoCpf = !!conflitos && conflitos.size > 0
              const rotuloCpf = ROTULO_SITUACAO_CPF[l.situacaoCpf]
              const cpfInvalido = l.situacaoCpf === 'INVALIDO'
              const linhaVermelha = cpfInvalido || temConflitoCpf
              const classeLinha = linhaVermelha
                ? 'border-t border-red-200 align-top bg-red-50/60'
                : l.situacaoCpf === 'VAZIO'
                  ? 'border-t border-amber-200 align-top bg-amber-50/40'
                  : 'border-t border-slate-100 align-top'
              return (
                <tr key={l._chave} className={classeLinha}>
                  <td className="px-3 py-1.5 text-slate-500">{l.linha}</td>
                  <td className="px-3 py-1.5 text-slate-800">
                    {l.nome || '—'}
                    {rotuloCpf && (
                      <div className="mt-0.5">
                        <Badge
                          variant="outline"
                          className={COR_SITUACAO_CPF[l.situacaoCpf as 'VAZIO' | 'INVALIDO']}
                        >
                          {rotuloCpf}
                        </Badge>
                      </div>
                    )}
                    {temConflitoCpf && (
                      <div className="mt-0.5 flex flex-col items-start gap-0.5">
                        {[...conflitos].map((tipo) => (
                          <Badge
                            key={tipo}
                            variant="outline"
                            className="text-[10px] bg-red-100 text-red-800 border-red-300"
                          >
                            {ROTULO_TIPO_CONFLITO_CPF[tipo]}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">{l.email || '—'}</td>
                  <td className="px-3 py-1.5 text-slate-600">{l.unidade_nome || '—'}</td>
                  <td className="px-3 py-1.5 space-y-1">
                    {l.formacoes.length === 0 && <span className="text-slate-400">—</span>}
                    {l.formacoes.map((f, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${corClassificacao[f.classificacao] ?? ''}`}
                        >
                          {ROTULOS_CLASSIFICACAO[f.classificacao]}
                        </Badge>
                        <span className="text-slate-700">{f.titulo}</span>
                        {f.especialidade && (
                          <Badge variant="outline" className="text-[10px] bg-primary/5">
                            → {f.especialidade}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className="px-3 py-1.5">
                    {!l.status && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-50 text-amber-700 border-amber-200"
                      >
                        Status ilegível (assumirá PS)
                      </Badge>
                    )}
                    {l.status === 'Fixado' && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-sky-50 text-sky-700 border-sky-200"
                      >
                        Fixado
                      </Badge>
                    )}
                    {l.status === 'PS' && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                      >
                        PS
                      </Badge>
                    )}
                    {l.status === 'PSS' && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-violet-50 text-violet-700 border-violet-200"
                      >
                        PSS
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600 font-mono text-[11px]">
                    {l.codigos_sama.length > 0 ? l.codigos_sama.join(', ') : '—'}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    {l.periodo_fixacao ? (
                      l.periodo_fixacao
                    ) : l.periodo_fixacao_original ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-50 text-amber-700 border-amber-200"
                      >
                        Fora do catálogo
                      </Badge>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    {l.matriculas.length === 0 && <span className="text-slate-400">—</span>}
                    {l.matriculas.map((m, idx) => (
                      <div key={`${m.matricula}-${idx}`} className="whitespace-nowrap">
                        <span className="font-mono text-[11px] text-slate-700">{m.matricula}</span>
                        {m.data && (
                          <span className="text-slate-500"> · {formatarDataBr(m.data)}</span>
                        )}
                        {!m.data && m.matricula && (
                          <span className="ml-1 text-[10px] text-amber-600">
                            {l.matriculaSemData ? '(sem data legível)' : ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                    {l.data_nascimento ? (
                      formatarDataBr(l.data_nascimento)
                    ) : l.nascimentoIlegivel ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-amber-50 text-amber-700 border-amber-200"
                      >
                        Ilegível
                      </Badge>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  {temColunaComplementar.genero && (
                    <td className="px-3 py-1.5">
                      {l.genero_nome ? (
                        <span className="text-slate-700">{l.genero_nome}</span>
                      ) : null}
                      {l.generoNaoEncontrado && (
                        <Badge variant="outline" className={`ml-1 ${CLASSE_SINALIZACAO}`}>
                          Fora do catálogo
                        </Badge>
                      )}
                      {!l.genero_nome && !l.generoNaoEncontrado && (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                  {temColunaComplementar.etnia && (
                    <td className="px-3 py-1.5">
                      {l.etnia_nome ? <span className="text-slate-700">{l.etnia_nome}</span> : null}
                      {l.etniaNaoEncontrada && (
                        <Badge variant="outline" className={`ml-1 ${CLASSE_SINALIZACAO}`}>
                          Fora do catálogo
                        </Badge>
                      )}
                      {!l.etnia_nome && !l.etniaNaoEncontrada && (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                  {temColunaComplementar.estadoCivil && (
                    <td className="px-3 py-1.5">
                      {l.estado_civil_nome ? (
                        <span className="text-slate-700">{l.estado_civil_nome}</span>
                      ) : null}
                      {l.estadoCivilNaoEncontrado && (
                        <Badge variant="outline" className={`ml-1 ${CLASSE_SINALIZACAO}`}>
                          Fora do catálogo
                        </Badge>
                      )}
                      {!l.estado_civil_nome && !l.estadoCivilNaoEncontrado && (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                  {temColunaComplementar.foneResidencial && (
                    <td className="px-3 py-1.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {l.fone_residencial || <span className="text-slate-400">—</span>}
                    </td>
                  )}
                  {temColunaComplementar.foneCelular && (
                    <td className="px-3 py-1.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {l.fone_celular || <span className="text-slate-400">—</span>}
                    </td>
                  )}
                  {temColunaComplementar.foneRecado && (
                    <td className="px-3 py-1.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {l.fone_recado || <span className="text-slate-400">—</span>}
                    </td>
                  )}
                  <td className="px-3 py-1.5">
                    {l.temExcecao ? (
                      <Badge variant="outline" className="text-[10px] bg-red-50 text-red-700">
                        Sim
                      </Badge>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <PaginacaoTabela
        paginaAtual={paginaValida}
        totalRegistros={linhasFiltradas.length}
        itensPorPagina={itensPorPagina}
        onMudarPagina={setPagina}
        rotuloItens="linhas"
      />
    </div>
  )
}

export default PreviaImportacaoTabela
