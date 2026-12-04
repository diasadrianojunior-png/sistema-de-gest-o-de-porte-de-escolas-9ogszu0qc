/**
 * Banner da pré-visualização: lista as linhas com CPF VAZIO ou com DÍGITO
 * VERIFICADOR INVÁLIDO, acima dos cards de totais (mesmo padrão do banner de
 * conflitos de CPF duplicado). Só visualização — não altera o parser nem o
 * payload; a recusa real é a RPC.
 */

import { TriangleAlert, ShieldAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { formatarCpf } from '@/services/profissionais'
import type { LinhaPreviaImportacao } from '@/services/profissionais-importacao'

interface LinhaCpfItem {
  linha: number
  nome: string
  email: string
  cpf: string
}

interface BannerCpfVazioInvalidoProps {
  /** Linhas sem CPF — gravam, mas ficam sinalizadas. */
  vazias: LinhaCpfItem[]
  /** Linhas com CPF preenchido e dígito verificador inválido — recusam o lote. */
  invalidas: LinhaCpfItem[]
}

const LIMITE_LISTA = 10

function listaLinhas(itens: LinhaCpfItem[]): string {
  const visiveis = itens
    .slice(0, LIMITE_LISTA)
    .map(
      (l) =>
        `${l.cpf ? formatarCpf(l.cpf) : '(sem CPF)'} — linha ${l.linha}, candidato ${
          l.nome || '(sem nome)'
        }`,
    )
  const resto = itens.length > LIMITE_LISTA ? ` e mais ${itens.length - LIMITE_LISTA} linha(s)` : ''
  return visiveis.join('; ') + resto
}

export function BannerCpfVazioInvalido({ vazias, invalidas }: BannerCpfVazioInvalidoProps) {
  if (vazias.length === 0 && invalidas.length === 0) return null

  return (
    <div className="space-y-3">
      {vazias.length > 0 && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-900" role="status">
          <TriangleAlert className="w-4 h-4 text-amber-600" />
          <AlertTitle>
            {vazias.length} linha(s) sem CPF — serão gravadas sem o documento (podem ser corrigidas
            depois no cadastro)
          </AlertTitle>
          <AlertDescription>
            <p className="mt-2 text-xs leading-relaxed">{listaLinhas(vazias)}</p>
          </AlertDescription>
        </Alert>
      )}
      {invalidas.length > 0 && (
        <Alert className="border-red-300 bg-red-50 text-red-900" role="alert">
          <ShieldAlert className="w-4 h-4 text-red-600" />
          <AlertTitle>
            {invalidas.length} CPF(s) com dígito verificador inválido — a gravação será recusada até
            a correção
          </AlertTitle>
          <AlertDescription>
            <ul className="mt-2 space-y-2">
              {invalidas.slice(0, LIMITE_LISTA).map((l) => (
                <li key={`inv-${l.linha}-${l.cpf}`} className="text-xs leading-relaxed">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-red-100 text-red-800 border-red-300"
                    >
                      CPF inválido (dígito verificador não confere)
                    </Badge>
                    <span className="font-semibold">{formatarCpf(l.cpf)}</span>
                  </div>
                  <div className="text-red-800">
                    linha {l.linha} da planilha, candidato {l.nome || '(sem nome)'}
                    {l.email ? ` (${l.email})` : ''}
                  </div>
                </li>
              ))}
              {invalidas.length > LIMITE_LISTA && (
                <li className="text-xs text-red-800">
                  e mais {invalidas.length - LIMITE_LISTA} linha(s) com CPF inválido.
                </li>
              )}
            </ul>
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}

export default BannerCpfVazioInvalido
