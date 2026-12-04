/**
 * Banner da pré-visualização: lista os conflitos de CPF detectados
 * (duplicado no arquivo / já cadastrado para outro profissional).
 * Só visualização — não altera a classificação do parser nem o payload.
 */

import { TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { type ConflitoCpf, ROTULO_TIPO_CONFLITO_CPF } from '@/services/profissionais-cpf-duplicado'

interface BannerConflitosCpfProps {
  conflitos: ConflitoCpf[]
}

function resumoConflito(c: ConflitoCpf): string {
  const quem = c.linhas.map((l) => `${l.nome || '(sem nome)'} (linha ${l.linha})`).join(', ')
  if (c.tipo === 'NO_ARQUIVO') {
    return `${quem} — mesmo CPF duas vezes no arquivo`
  }
  const dono = c.cadastrado
    ? ` já cadastrado para ${c.cadastrado.nome || '(sem nome)'}${
        c.cadastrado.email ? ` (${c.cadastrado.email})` : ''
      }`
    : ' já cadastrado'
  return `${quem} — CPF${dono}`
}

export function BannerConflitosCpf({ conflitos }: BannerConflitosCpfProps) {
  if (conflitos.length === 0) return null
  const totalLinhas = conflitos.reduce((acc, c) => acc + c.linhas.length, 0)
  const recusa = conflitos.some((c) => c.tipo !== 'ATUALIZACAO_PROPRIO')

  return (
    <Alert className="border-red-300 bg-red-50 text-red-900" role="alert">
      <TriangleAlert className="w-4 h-4 text-red-600" />
      <AlertTitle>
        {conflitos.length} CPF(s) com problema detectado(s) —{' '}
        {recusa
          ? 'a gravação será recusada até a correção'
          : 'confira antes de gravar (caminho de atualização)'}
      </AlertTitle>
      <AlertDescription>
        <ul className="mt-2 space-y-2">
          {conflitos.map((c) => (
            <li key={`${c.tipo}-${c.cpfFormatado}`} className="text-xs leading-relaxed">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge
                  variant="outline"
                  className={
                    c.tipo === 'NO_ARQUIVO'
                      ? 'text-[10px] bg-red-100 text-red-800 border-red-300'
                      : c.tipo === 'JA_CADASTRADO'
                        ? 'text-[10px] bg-red-50 text-red-700 border-red-200'
                        : 'text-[10px] bg-sky-50 text-sky-700 border-sky-200'
                  }
                >
                  {ROTULO_TIPO_CONFLITO_CPF[c.tipo]}
                </Badge>
                <span className="font-semibold">{c.cpfFormatado}</span>
              </div>
              <div className="text-red-800">{resumoConflito(c)}</div>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

export default BannerConflitosCpf
