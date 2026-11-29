import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldAlert, LogOut } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { MENUS_SISTEMA_PADRAO } from '@/services/permissoes'
import { calcularDestinoPosLogin } from '@/services/destino-pos-login'

/**
 * Estado exibido quando o usuário entra no sistema mas o perfil dele não tem
 * pode_ver=true em NENHUM módulo. Mostra uma orientação amigável (sem erro
 * técnico) e mantém as opções de sair ou recarregar as permissões — nunca deixa
 * o usuário preso em uma tela sem saída.
 */
export function AvisoSemModulosLiberados() {
  const { signOut, refreshPermissoes } = useAuth()
  const navigate = useNavigate()

  // Com a matriz vazia, o cálculo do destino não encontra módulo liberado —
  // usamos isso apenas para confirmar o estado antes de renderizar o aviso.
  const destino = useMemo(() => calcularDestinoPosLogin(null, [], null), [])

  if (destino.ok) return null

  const handleSair = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-white mb-4 shadow-sm border border-slate-200">
            <img
              src="/logo-cambe.png"
              alt="Brasão Oficial de Cambé"
              className="w-16 h-16 object-contain"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sistema de Gestão de Porte de Escolas
          </h1>
          <p className="text-xs font-semibold text-primary uppercase tracking-wider mt-1">
            Município de Cambé · Paraná
          </p>
        </div>

        <div className="text-center bg-white rounded-xl border border-slate-200 shadow-sm p-8">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">Bem-vindo ao sistema!</h2>
          <p className="text-sm text-slate-600 mb-2">
            O seu acesso foi confirmado, porém o seu perfil ainda não possui nenhum módulo liberado
            para visualização.
          </p>
          <p className="text-xs text-slate-400 mb-6">
            Solicite ao Administrador do sistema a liberação dos módulos nas configurações de
            permissões do seu usuário. Depois de liberados, basta entrar novamente para acessá-los.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button variant="outline" onClick={handleSair} className="gap-2">
              <LogOut className="w-4 h-4" />
              Sair do sistema
            </Button>
            <Button
              onClick={() => refreshPermissoes()}
              className="gap-2 bg-[#0B2545] hover:bg-[#133A68] text-white"
            >
              Verificar novamente
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
