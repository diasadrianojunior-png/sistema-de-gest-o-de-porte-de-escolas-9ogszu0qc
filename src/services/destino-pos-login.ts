import { User } from '@supabase/supabase-js'
import { PermissaoUsuario } from '@/types/gestao-escolar'
import { MENUS_SISTEMA_PADRAO } from './permissoes'

const ROTA_PAINEL = '/painel'

export interface DestinoPosLogin {
  /** Rota para navegar após o login. */
  caminho: string
  /** true quando existe módulo liberado (ou painel do Administrador). */
  ok: boolean
}

/**
 * Resolve o destino pós-login de acordo com as permissões do usuário.
 *
 * Regra: Administrador vai sempre para o Painel de Início (comportamento
 * preservado). Para os demais perfis (Operador e Profissional Candidato), o
 * destino é o PRIMEIRO módulo com pode_ver=true na ordem dos menus do sistema.
 *
 * Retorna ok=false quando o usuário não tem permissão de visualização em nenhum
 * módulo — nesse caso a tela de login exibe a orientação amigável em vez de
 * deixá-lo preso na mensagem "Permissão de Acesso Necessária".
 */
export function calcularDestinoPosLogin(
  _user: User | null,
  permissoes: PermissaoUsuario[],
  perfil: 'Administrador' | null,
  opcoes?: {
    /** true quando a matriz de permissões ainda está carregando — força a espera */ carregando?: boolean
  },
): DestinoPosLogin {
  // Blindagem: enquanto a matriz de permissões do usuário logado não tiver sido
  // resolvida no banco, NUNCA há destino seguro — nem o fallback /painel. O
  // chamador em Login.tsx não navega quando ok=false, então devolvemos ok=false
  // para que a tela de login permaneça em espera até a matriz resolver.
  if (opcoes?.carregando) {
    return { caminho: ROTA_PAINEL, ok: false }
  }

  if (perfil === 'Administrador') {
    return { caminho: ROTA_PAINEL, ok: true }
  }

  const porMenuKey = new Map(permissoes.map((p) => [p.menu_key, p]))

  // A ordem de MENUS_SISTEMA_PADRAO é a ordem dos menus do sistema (Painel
  // primeiro, Central de Ajuda por último) — é ela que define a prioridade.
  for (const menu of MENUS_SISTEMA_PADRAO) {
    const permissao = porMenuKey.get(menu.key)
    if (permissao?.pode_ver) {
      return { caminho: menu.path, ok: true }
    }
  }

  // Fallback de compatibilidade: Operador (ou usuário ainda não cadastrado em
  // usuarios_sistema) sem nenhuma permissão registrada continua indo ao Painel,
  // pois o canView padrão do sistema libera o painel para esse caso.
  // ATENÇÃO: este fallback SÓ é seguro quando o carregamento da matriz já
  // terminou (carregandoPermissoes=false) — os chamadores em Login.tsx nunca
  // invocam esta função com a matriz vazia durante o loading; com o flag
  // efetivo do use-auth, "matriz vazia" aqui significa carregamento concluído.
  if (permissoes.length === 0) {
    return { caminho: ROTA_PAINEL, ok: true }
  }

  return { caminho: ROTA_PAINEL, ok: false }
}
