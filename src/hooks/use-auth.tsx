import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'
import { PerfilUsuario, SistemaMenuKey, PermissaoUsuario } from '@/types/gestao-escolar'

export interface UserPermissions {
  isAdmin: boolean
  isOperador: boolean
  perfil: PerfilUsuario | null
  canView: (menu: SistemaMenuKey) => boolean
  canEdit: (menu: SistemaMenuKey) => boolean
  permissoes: PermissaoUsuario[]
  /** true enquanto o perfil/permissões do usuário logado ainda não foram resolvidos no banco */
  carregandoPermissoes: boolean
  refreshPermissoes: () => Promise<void>
}

interface AuthContextType {
  user: User | null
  session: Session | null
  signUp: (email: string, password: string) => Promise<{ error: any }>
  signIn: (email: string, password: string) => Promise<{ error: any }>
  signOut: () => Promise<{ error: any }>
  loading: boolean
  // Controle de perfil e permissões
  perfil: PerfilUsuario | null
  isAdmin: boolean
  isOperador: boolean
  canView: (menu: SistemaMenuKey) => boolean
  canEdit: (menu: SistemaMenuKey) => boolean
  permissoes: PermissaoUsuario[]
  carregandoPermissoes: boolean
  refreshPermissoes: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null)
  const [permissoes, setPermissoes] = useState<PermissaoUsuario[]>([])
  const [carregandoPermissoes, setCarregandoPermissoes] = useState(true)
  // id do usuário para o qual a matriz de permissões atual já foi resolvida.
  // Serve para o flag derivado (mais abaixo) cobrir a corrida entre o user ser
  // setado (onAuthStateChange) e o carregamento assíncrono começar/terminar:
  // enquanto a matriz carregada não pertencer ao usuário logado, considera-se
  // "carregando" — evita que telas naveguem com a matriz vazia do usuário
  // anterior e caiam no fallback /painel (bug do Profissional Candidato).
  const [permissoesResolvidasPara, setPermissoesResolvidasPara] = useState<string | null>(null)

  // Limite de tempo para o carregamento do perfil/permissões: se a consulta
  // ficar pendente sem erro (travar), o flag carregandoPermissoes precisa
  // resolver de qualquer forma — senão a RouteGuard fica eternamente em
  // "Carregando permissões…" e o usuário vê tela branca.
  const TIMEOUT_CARREGAMENTO_PERFIL_MS = 8000

  const carregarPerfilEPermissoes = useCallback(async (targetUser: User | null) => {
    if (!targetUser) {
      setPerfil(null)
      setPermissoes([])
      setPermissoesResolvidasPara(null)
      setCarregandoPermissoes(false)
      return
    }

    setCarregandoPermissoes(true)
    try {
      const email = targetUser.email || ''
      const db = supabase as any

      // Corrida entre a consulta real e um timer de segurança: o que resolver
      // primeiro vence. Se a consulta travar sem erro, o timer devolve null
      // e o fluxo segue (o perfil cai no default Operador/seed).
      const comTimeout = (
        promessa: PromiseLike<{ data: any; error: any }>,
      ): Promise<{ data: any; error: any } | null> =>
        Promise.race([
          promessa.then(
            (valor) => valor,
            () => null,
          ),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), TIMEOUT_CARREGAMENTO_PERFIL_MS),
          ),
        ])

      // 1. Obter registro do usuário logado na tabela usuarios_sistema.
      // Uma falha transitória (rede/replicação) não pode derrubar o Administrador
      // para Operador: tenta novamente uma vez antes de aceitar o resultado.
      const consultarRegistro = () =>
        db
          .from('usuarios_sistema')
          .select('id, perfil, estado')
          .or(`user_id.eq.${targetUser.id},email.eq.${email}`)
          .maybeSingle()

      const primeiraTentativa = await comTimeout(consultarRegistro())
      let usuarioData = primeiraTentativa?.data ?? null
      let usrErr = primeiraTentativa?.error ?? null
      if (usrErr || !usuarioData) {
        await new Promise((resolve) => setTimeout(resolve, 400))
        const segundaTentativa = await comTimeout(consultarRegistro())
        usuarioData = segundaTentativa?.data ?? null
        usrErr = segundaTentativa?.error ?? null
      }

      if (usrErr) {
        console.warn('Erro ao carregar perfil do usuário:', usrErr)
      }

      // Default se não cadastrado: Administrador caso seja o email seed, senão Operador
      let perfilResolvido: PerfilUsuario = 'Operador'
      if (usuarioData?.perfil) {
        perfilResolvido = usuarioData.perfil as PerfilUsuario
      } else if (email === 'renato.guenther@ajrd.com.br') {
        perfilResolvido = 'Administrador'
      }
      setPerfil(perfilResolvido)

      // 2. Carregar permissões individuais quando o usuário tem id cadastrado.
      // Vale para Operador E para Profissional Candidato (matriz restrita) —
      // Administrador não precisa (acesso global).
      if (usuarioData?.id && perfilResolvido !== 'Administrador') {
        const permsResultado = await comTimeout(
          db
            .from('permissoes_usuario')
            .select('*')
            .eq('usuario_id', usuarioData.id)
            .order('ordem', { ascending: true }),
        )
        const permsData = permsResultado?.data ?? null
        const permErr = permsResultado?.error ?? null

        if (!permErr && permsData && permsData.length > 0) {
          setPermissoes(permsData as PermissaoUsuario[])
        } else {
          // Fallback transitório: se o usuário ainda não tiver registros em permissoes_usuario,
          // herda as regras globais de permissoes_perfil do próprio perfil
          const legacyResultado = await comTimeout(
            db
              .from('permissoes_perfil')
              .select('*')
              .eq('perfil', perfilResolvido)
              .order('ordem', { ascending: true }),
          )
          const legacyPerms = legacyResultado?.data ?? null

          if (legacyPerms && legacyPerms.length > 0) {
            setPermissoes(
              legacyPerms.map((lp: any) => ({
                id: lp.id,
                codigo: lp.codigo,
                usuario_id: usuarioData.id,
                menu_key: lp.menu_key,
                menu_label: lp.menu_label,
                pode_ver: lp.pode_ver,
                pode_editar: lp.pode_editar,
                suporta_edicao: lp.suporta_edicao,
                ordem: lp.ordem,
                created_at: lp.created_at,
                updated_at: lp.updated_at,
              })),
            )
          } else {
            setPermissoes([])
          }
        }
      } else {
        setPermissoes([])
      }
    } catch (err) {
      console.warn('Exceção ao resolver permissões do usuário:', err)
    } finally {
      setCarregandoPermissoes(false)
      // Marca que a matriz atual já pertence a este usuário (inclusive no caso
      // do timer de segurança de 8s ter vencido com resultado null — o fluxo
      // segue com a matriz vazia e o destino pós-login resolve normalmente).
      setPermissoesResolvidasPara(targetUser.id)
    }
  }, [])

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // FORBIDDEN: no async/await inside this callback — sync only
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  // Atualiza perfil e permissões quando o usuário muda
  useEffect(() => {
    if (user) {
      // A matriz antiga (do usuário anterior) NUNCA pode ser reaproveitada: até
      // o carregamento do usuário atual terminar, o flag derivado
      // (permissoesResolvidasPara !== user.id) mantém carregandoPermissoes=true.
      // Zeramos a matriz aqui para que nenhum consumidor leia dados obsoletos.
      setPermissoes([])
      carregarPerfilEPermissoes(user)
    } else {
      setPerfil(null)
      setPermissoes([])
      // Sem sessão ativa o estado de carregamento precisa resolver AGORA:
      // se permanecer true, a RouteGuard nunca sai de "Carregando permissões…"
      // e o usuário fica em tela branca em vez de ser levado ao login.
      setCarregandoPermissoes(false)
      // CRÍTICO: marca que NENHUM usuário tem a matriz resolvida. Sem isto, ao
      // logar de novo nesta aba o flag derivado (permissoesResolvidasPara !==
      // user.id) já nasce false para o usuário novo enquanto a matriz dele ainda
      // não começou a carregar — a corrida volta ao login normal e o efeito do
      // Login navega com a matriz vazia para o fallback /painel (bug intermitente
      // do Profissional Candidato).
      setPermissoesResolvidasPara(null)
    }
  }, [user, carregarPerfilEPermissoes])

  const refreshPermissoes = useCallback(async () => {
    if (user) {
      await carregarPerfilEPermissoes(user)
    }
  }, [user, carregarPerfilEPermissoes])

  const isAdmin = perfil === 'Administrador'
  const isOperador = perfil === 'Operador'

  // Flag EFETIVO de carregamento: além do carregamento assíncrono em si,
  // considera "carregando" o intervalo entre o user mudar (login/ logout) e a
  // matriz resolvida pertencer a ele. Sem isso, o efeito de redirecionamento do
  // Login roda (efeitos do filho antes do pai) antes de carregarPerfilEPermissoes
  // setar o flag interno, e navegaria com a matriz vazia para o fallback /painel.
  const carregandoPermissoesEfetivo =
    carregandoPermissoes || (Boolean(user) && permissoesResolvidasPara !== user.id)

  // Administrador pode ver e fazer tudo no sistema
  const canView = useCallback(
    (menu: SistemaMenuKey): boolean => {
      if (isAdmin) return true
      const perm = permissoes.find((p) => p.menu_key === menu)
      // Se não encontrou permissão para o menu, default para menus básicos
      if (!perm) {
        return menu === 'painel'
      }
      return Boolean(perm.pode_ver)
    },
    [isAdmin, permissoes],
  )

  const canEdit = useCallback(
    (menu: SistemaMenuKey): boolean => {
      if (isAdmin) return true
      // Painel e Auditoria são sempre somente leitura em qualquer perfil
      if (menu === 'painel' || menu === 'auditoria') return false

      const perm = permissoes.find((p) => p.menu_key === menu)
      if (!perm) return false
      return Boolean(perm.pode_ver && perm.pode_editar && perm.suporta_edicao)
    },
    [isAdmin, permissoes],
  )

  const signUp = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/` },
    })
    return { error }
  }

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error }
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    return { error }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        signUp,
        signIn,
        signOut,
        loading,
        perfil,
        isAdmin,
        isOperador,
        canView,
        canEdit,
        permissoes,
        carregandoPermissoes: carregandoPermissoesEfetivo,
        refreshPermissoes,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
