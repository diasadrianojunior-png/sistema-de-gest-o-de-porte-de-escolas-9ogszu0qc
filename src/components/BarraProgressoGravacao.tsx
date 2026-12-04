/**
 * Barra de acompanhamento da gravação do lote de importação.
 *
 * Como a RPC é uma única chamada, os estágios avançam por etapas do processo
 * no frontend; durante a espera do servidor a barra fica indeterminada
 * (animação CSS). Estado final: sucesso (completa) ou erro (interrompida).
 */

import { Loader2, XCircle, CheckCircle2 } from 'lucide-react'

export type EstagioGravacao = 'enviando' | 'gravando' | 'registrando' | 'sucesso' | 'erro'

const ROTULOS: Record<EstagioGravacao, string> = {
  enviando: 'Enviando linhas…',
  gravando: 'Gravando profissionais no servidor…',
  registrando: 'Registrando lote…',
  sucesso: 'Importação gravada com sucesso',
  erro: 'Gravação interrompida',
}

interface BarraProgressoGravacaoProps {
  estagio: EstagioGravacao
  totalLinhas: number
}

const ORDEM: EstagioGravacao[] = ['enviando', 'gravando', 'registrando']

export function BarraProgressoGravacao({ estagio, totalLinhas }: BarraProgressoGravacaoProps) {
  const idxEstagio = ORDEM.indexOf(estagio)
  const emAndamento = idxEstagio >= 0
  const sucesso = estagio === 'sucesso'
  const erro = estagio === 'erro'
  // Sucesso marca os três estágios como concluídos; erro mantém os anteriores.
  const concluidos = sucesso ? ORDEM.length : Math.max(0, idxEstagio)
  const rotulo = estagio === 'enviando' ? `Enviando ${totalLinhas} linhas…` : ROTULOS[estagio]

  return (
    <div
      className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
        {emAndamento && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
        {sucesso && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
        {erro && <XCircle className="w-4 h-4 text-red-600" />}
        <span>{rotulo}</span>
      </div>
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 motion-reduce:animate-none"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={sucesso ? 100 : erro ? concluidos * 33 : undefined}
        aria-label="Progresso da gravação da importação"
      >
        {sucesso ? (
          <div className="h-full w-full rounded-full bg-emerald-500" />
        ) : erro ? (
          <div
            className="h-full rounded-full bg-red-500"
            style={{ width: `${Math.min(100, concluidos * 33)}%` }}
          />
        ) : (
          <div className="h-full w-1/3 rounded-full bg-primary animacao-indeterminada" />
        )}
      </div>
      <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {ORDEM.map((est, i) => (
          <li
            key={est}
            className={
              sucesso || (emAndamento && i < concluidos)
                ? 'text-emerald-700 font-medium'
                : emAndamento && i === concluidos
                  ? 'text-slate-900 font-semibold'
                  : erro && i < concluidos
                    ? 'text-emerald-700'
                    : 'text-slate-500'
            }
          >
            {sucesso || (emAndamento && i < concluidos) ? '✓ ' : erro && i < concluidos ? '✓ ' : ''}
            {ROTULOS[est]}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default BarraProgressoGravacao
