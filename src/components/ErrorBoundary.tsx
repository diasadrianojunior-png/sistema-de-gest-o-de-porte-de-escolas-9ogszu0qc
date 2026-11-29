import { Component, ErrorInfo, ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  temErro: boolean
  mensagemErro: string | null
}

/**
 * Barreira global de erro de execução: se qualquer componente dentro das
 * rotas quebrar (exceção não tratada na renderização), exibe uma mensagem
 * amigável com botão para recarregar — em vez de uma tela totalmente branca,
 * que não dá ao usuário nenhuma pista do que aconteceu.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { temErro: false, mensagemErro: null }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { temErro: true, mensagemErro: error?.message || String(error) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Registra no console para diagnóstico (o stack aponta o componente).
    console.error('Erro não tratado na aplicação:', error, info.componentStack)
  }

  render() {
    if (this.state.temErro) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-slate-50" role="alert">
          <div className="max-w-xl w-full text-center bg-white rounded-xl border border-slate-200 shadow-xs p-8">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Ocorreu um erro inesperado</h2>
            <p className="text-sm text-slate-600 mb-6">
              Algo deu errado ao abrir esta tela. Tente recarregar a página — se o problema
              persistir, volte ao Painel ou contate o Administrador do sistema.
            </p>
            {/* Bloco de diagnóstico: a mensagem técnica fica visível na própria
                tela de erro, sem depender do console do navegador (F12). */}
            {this.state.mensagemErro && (
              <details className="text-left mb-6 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                <summary className="cursor-pointer select-none px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                  Detalhes técnicos
                </summary>
                <pre className="px-4 pb-3 pt-1 text-xs text-slate-700 whitespace-pre-wrap break-words font-mono">
                  {this.state.mensagemErro}
                </pre>
              </details>
            )}
            <div className="flex items-center justify-center gap-3">
              <Button
                onClick={() => window.location.reload()}
                className="gap-2 bg-[#0B2545] hover:bg-[#133A68] text-white"
              >
                <RefreshCw className="w-4 h-4" />
                Recarregar página
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  this.setState({ temErro: false })
                  window.location.href = '/painel'
                }}
              >
                Ir para o Painel
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
