/**
 * Painel de exceções da Importação de Vagas — componente de decisão do usuário.
 *
 * Exibe, para cada exceção: o VALOR BRUTO da planilha, o motivo, os candidatos
 * do catálogo com score de semelhança e o vínculo sugerido (pré-seleção quando
 * score ≥ 0,92 — resolução em 1 clique em "Aceitar sugestão").
 *
 * Regra de escopo da decisão:
 *   - POR VALOR (CARGO, FUNCAO, ESCOLA): uma decisão vale para todas as linhas
 *     que trazem o mesmo valor — o grupo lista as linhas afetadas;
 *   - POR LINHA (TITULAR, OCUPANTE): cada linha decide o seu.
 *
 * Nunca grava nada: devolve as decisões via onDecidir(chave, valor) e expõe os
 * helpers puros usados pela página (aplicar/contar).
 */
import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react'
import { formatarScore } from '@/utils/similaridade'
import type { CampoExcecaoVaga, LinhaPreviaVagas, OpcaoExcecao } from '@/services/vagas-importacao'

/** Decisão "Criar nova função" (opção com id null da exceção de FUNCAO). */
export const VALOR_NOVA_FUNCAO = '__nova__'
/** Decisão de deixar TITULAR/OCUPANTE sem vínculo (vaga fica ABERTA). */
export const VALOR_SEM_VINCULO = '__vazio__'

/** Campos com decisão POR VALOR: uma escolha cobre todas as linhas iguais. */
const CAMPOS_POR_VALOR = new Set<CampoExcecaoVaga>(['CARGO', 'FUNCAO', 'ESCOLA'])

/** Chave de uma decisão: por valor (campo:original) ou por linha (L{linha}:campo). */
export const chaveDecisao = (campo: CampoExcecaoVaga, linha: number, original: string): string =>
  CAMPOS_POR_VALOR.has(campo) ? `${campo}:${original}` : `L${linha}:${campo}`

/**
 * Aplica em uma linha as decisões do painel: substitui os ids/nomes resolvidos
 * conforme a escolha do usuário para cada exceção dela.
 */
export const aplicarDecisoesEmLinha = (
  linha: LinhaPreviaVagas,
  decisoes: Record<string, string>,
): LinhaPreviaVagas => {
  if (linha.excecoes.length === 0) return linha
  let atual = { ...linha }
  for (const ex of linha.excecoes) {
    const valor = decisoes[chaveDecisao(ex.campo, linha.linha, ex.original)]
    if (valor === undefined) continue
    if (valor === VALOR_SEM_VINCULO) {
      atual =
        ex.campo === 'TITULAR'
          ? { ...atual, titularId: null, titularResolvido: undefined }
          : { ...atual, ocupanteId: null, ocupanteResolvido: undefined, statusResultante: 'ABERTA' }
      continue
    }
    if (valor === VALOR_NOVA_FUNCAO) {
      atual = { ...atual, funcaoId: null, funcaoResolvida: ex.original }
      continue
    }
    const op = (ex.opcoes ?? [])[Number(valor)]
    if (!op || op.id === null) continue
    switch (ex.campo) {
      case 'CARGO':
        atual = { ...atual, cargoId: op.id, cargoResolvido: op.rotulo }
        break
      case 'FUNCAO':
        atual = { ...atual, funcaoId: op.id, funcaoResolvida: op.rotulo }
        break
      case 'ESCOLA':
        atual = { ...atual, unidadeId: op.id, unidadeResolvidaNome: op.rotulo } as LinhaPreviaVagas
        break
      case 'TITULAR':
        atual = { ...atual, titularId: op.id, titularResolvido: op.rotulo }
        break
      case 'OCUPANTE':
        atual = {
          ...atual,
          ocupanteId: op.id,
          ocupanteResolvido: op.rotulo,
          statusResultante: 'OCUPADA',
        }
        break
    }
  }
  return atual
}

/** Nº de linhas com exceção SEM resolução possível (sem candidato e sem decisão). */
export const contarSemResolucaoPossivel = (
  linhas: LinhaPreviaVagas[],
  decisoes: Record<string, string>,
): number =>
  linhas.filter((l) =>
    l.excecoes.some(
      (ex) =>
        (ex.opcoes ?? []).length === 0 &&
        decisoes[chaveDecisao(ex.campo, l.linha, ex.original)] === undefined,
    ),
  ).length

export type AvaliacaoGravacaoLinha = {
  /** A linha é gravada neste lote (escola e cargo resolvidos — função não é obrigatória). */
  gravavel: boolean
  /** Gravada ABERTA (ocupante não resolvido). */
  aberta: boolean
  /** Gravada SEM FUNÇÃO (função sem resolução — preencher depois no cadastro da vaga). */
  semFuncao: boolean
}

/**
 * Avalia uma linha (já com as decisões do painel aplicadas) para a gravação
 * PARCIAL do lote:
 *   - ESCOLA é obrigatória: sem unidade resolvida a linha não é gravada;
 *   - CARGO é obrigatório: com exceção de CARGO sem decisão a linha não é
 *     gravada; "Cargo Comissionado" (sem exceção de cargo) se resolve pela
 *     FUNÇÃO decidida;
 *   - FUNÇÃO não é obrigatória: sem resolução a linha grava com função vazia;
 *   - OCUPANTE: sem resolução a vaga grava ABERTA (nome da planilha fica como
 *     referência).
 */
export const avaliarGravacaoLinha = (
  linha: LinhaPreviaVagas,
  decisoes: Record<string, string>,
): AvaliacaoGravacaoLinha => {
  const cargoPendente = linha.excecoes.some(
    (ex) =>
      ex.campo === 'CARGO' &&
      decisoes[chaveDecisao(ex.campo, linha.linha, ex.original)] === undefined,
  )
  const comFuncaoResolvida = linha.funcaoId !== null || !!linha.funcaoResolvida
  const gravavel =
    !!linha.unidadeResolvidaNome &&
    !cargoPendente &&
    (linha.cargoId !== null || comFuncaoResolvida)
  return {
    gravavel,
    aberta: gravavel && linha.statusResultante === 'ABERTA',
    semFuncao: gravavel && linha.funcaoId === null && !linha.funcaoResolvida,
  }
}

type GrupoExcecao = {
  chave: string
  campo: CampoExcecaoVaga
  porValor: boolean
  original: string
  motivo: string
  opcoes: OpcaoExcecao[]
  indiceSugerido?: number
  sugerido?: boolean
  linhas: number[]
}

type PainelExcecoesVagasProps = {
  linhas: LinhaPreviaVagas[]
  decisoes: Record<string, string>
  onDecidir: (chave: string, valor: string | undefined) => void
}

const PainelExcecoesVagas = ({ linhas, decisoes, onDecidir }: PainelExcecoesVagasProps) => {
  const grupos = useMemo<GrupoExcecao[]>(() => {
    const mapa = new Map<string, GrupoExcecao>()
    for (const l of linhas) {
      for (const ex of l.excecoes) {
        const chave = chaveDecisao(ex.campo, l.linha, ex.original)
        const existente = mapa.get(chave)
        if (existente) {
          existente.linhas.push(l.linha)
          continue
        }
        mapa.set(chave, {
          chave,
          campo: ex.campo,
          porValor: CAMPOS_POR_VALOR.has(ex.campo),
          original: ex.original,
          motivo: ex.motivo,
          opcoes: ex.opcoes ?? [],
          indiceSugerido: ex.indiceSugerido,
          sugerido: ex.sugerido,
          linhas: [l.linha],
        })
      }
    }
    return [...mapa.values()]
  }, [linhas])

  const semCandidato = grupos.filter((g) => g.opcoes.length === 0).length
  const comSugestao = grupos.filter((g) => g.sugerido).length

  if (grupos.length === 0) return null

  return (
    <Card className="border-amber-300 dark:border-amber-700">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
          <AlertTriangle className="h-5 w-5" /> Exceções ({grupos.length})
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {comSugestao} com sugestão pronta · {semCandidato} sem candidato · decida cada grupo
          abaixo — a gravação pode prosseguir com pendências (o aviso de confirmação mostra o
          efeito)
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {grupos.map((g) => {
          const resolvido = decisoes[g.chave] !== undefined
          const rotuloResolvido = rotuloDecisao(g, decisoes[g.chave])
          return (
            <div
              key={g.chave}
              className={`space-y-3 rounded-md border p-3 text-sm ${
                resolvido
                  ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-700 dark:bg-emerald-950/30'
                  : 'border-amber-200 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/40'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{g.campo}</Badge>
                <p className="font-medium">
                  Valor da planilha: <span className="font-mono">"{g.original}"</span>
                </p>
                {g.porValor && g.linhas.length > 1 && (
                  <Badge variant="secondary">{g.linhas.length} linhas</Badge>
                )}
                {resolvido && (
                  <Badge className="gap-1" variant="default">
                    <CheckCircle2 className="h-3 w-3" /> Resolvido: {rotuloResolvido}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {g.motivo} · Linha(s) {g.linhas.join(', ')}
              </p>

              {g.sugerido && !resolvido && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-sky-300 bg-sky-50 p-2 dark:border-sky-700 dark:bg-sky-950/40">
                  <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <p className="text-xs">
                    Sugestão:{' '}
                    <span className="font-medium">{rotuloOpcao(g, g.indiceSugerido)}</span>
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onDecidir(g.chave, String(g.indiceSugerido ?? 0))}
                  >
                    Aceitar sugestão
                  </Button>
                </div>
              )}

              {g.opcoes.length > 0 ? (
                <RadioGroup
                  value={decisoes[g.chave] ?? ''}
                  onValueChange={(v) => onDecidir(g.chave, v)}
                  className="gap-2"
                  aria-label={`Decisão para ${g.campo} "${g.original}"`}
                >
                  {g.opcoes.map((op, idx) => {
                    const valor = op.id === null ? VALOR_NOVA_FUNCAO : String(idx)
                    const sugerida = g.sugerido && g.indiceSugerido === idx
                    return (
                      <div key={`${g.chave}-${idx}`} className="flex items-center gap-2">
                        <RadioGroupItem id={`opt-${g.chave}-${idx}`} value={valor} />
                        <Label
                          htmlFor={`opt-${g.chave}-${idx}`}
                          className="flex flex-1 cursor-pointer flex-wrap items-center gap-2 font-normal"
                        >
                          <span className={sugerida ? 'font-medium' : undefined}>{op.rotulo}</span>
                          {op.score !== null && (
                            <Badge variant="secondary">{formatarScore(op.score)}</Badge>
                          )}
                          {sugerida && !resolvido && (
                            <Badge className="gap-1" variant="outline">
                              <Sparkles className="h-3 w-3" /> Sugerido
                            </Badge>
                          )}
                        </Label>
                      </div>
                    )
                  })}
                  {(g.campo === 'TITULAR' || g.campo === 'OCUPANTE') && (
                    <div className="flex items-center gap-2">
                      <RadioGroupItem id={`opt-${g.chave}-vazio`} value={VALOR_SEM_VINCULO} />
                      <Label
                        htmlFor={`opt-${g.chave}-vazio`}
                        className="cursor-pointer font-normal text-muted-foreground"
                      >
                        {g.campo === 'TITULAR'
                          ? 'Gravar sem titular (titular é só referência)'
                          : 'Gravar sem ocupante — vaga fica ABERTA'}
                      </Label>
                    </div>
                  )}
                </RadioGroup>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Sem candidatos no cadastro — corrija o valor na planilha, cadastre o registro
                  correspondente e gere a pré-visualização novamente.
                </p>
              )}
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}

const rotuloOpcao = (g: GrupoExcecao, indice?: number): string => {
  if (indice === undefined) return ''
  const op = g.opcoes[indice]
  if (!op) return ''
  return op.score !== null ? `${op.rotulo} (${formatarScore(op.score)})` : op.rotulo
}

const rotuloDecisao = (g: GrupoExcecao, valor: string | undefined): string => {
  if (valor === undefined) return ''
  if (valor === VALOR_NOVA_FUNCAO) return 'criar nova função'
  if (valor === VALOR_SEM_VINCULO)
    return g.campo === 'OCUPANTE' ? 'sem ocupante (ABERTA)' : 'sem titular'
  return rotuloOpcao(g, Number(valor))
}

export default PainelExcecoesVagas
