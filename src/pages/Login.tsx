import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  School,
  LogIn,
  AlertCircle,
  Loader2,
  Mail,
  CheckCircle2,
  KeyRound,
  UserPlus,
  ArrowLeft,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { supabase } from '@/lib/supabase/client'
import { solicitarRedefinicaoSenha } from '@/services/recuperacao-senha'
import {
  confirmarPrimeiroAcesso,
  formatarCpfInput,
  validarCpfPrimeiroAcesso,
  validarEmailFormato,
} from '@/services/primeiro-acesso'
import { registrarAuditoria } from '@/services/auditoria'
import { calcularDestinoPosLogin } from '@/services/destino-pos-login'
import { AvisoSemModulosLiberados } from '@/components/AvisoSemModulosLiberados'

/** Tipos de link de e-mail que devem abrir o formulário "Cadastrar Nova Senha". */
const TIPOS_LINK_DEFINIR_SENHA = ['recovery', 'invite']

/** Detecta sincronamente, na montagem, se a URL atual é um link de e-mail (recovery/invite). */
function urlEhLinkDefinirSenha(): boolean {
  if (typeof window === 'undefined') return false
  const search = new URLSearchParams(window.location.search || '')
  const hash = new URLSearchParams((window.location.hash || '').replace(/^#/, ''))
  const tipo = search.get('type') || hash.get('type') || ''
  return (
    TIPOS_LINK_DEFINIR_SENHA.includes(tipo) ||
    Boolean(search.get('token_hash') || hash.get('token_hash') || search.get('code'))
  )
}

export default function Login() {
  // Os campos iniciam vazios conforme solicitação do usuário
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Um link de e-mail (recovery/invite) deve SEMPRE abrir o modal de nova senha,
  // mesmo quando o navegador já possui sessão salva. Detectado sincronamente na
  // montagem para vencer a corrida com o redirecionamento automático ao /painel.
  const [ehLinkDefinirSenha, setEhLinkDefinirSenha] = useState(() => urlEhLinkDefinirSenha())

  // Quando o usuário conclui a definição de senha pelo link do e-mail, os
  // parâmetros da URL são limpos e este flag libera o redirecionamento automático
  // (que estava bloqueado por ehLinkDefinirSenha) — ele passa a observar as
  // permissões e navega apenas quando a matriz resolver.
  const [linkSenhaConcluido, setLinkSenhaConcluido] = useState(false)

  // Estado do modal "Esqueci minha senha"
  // Estado do formulário de Primeiro Acesso (modo alternativo da tela de login)
  const [modoPrimeiroAcesso, setModoPrimeiroAcesso] = useState(false)
  const [paMatricula, setPaMatricula] = useState('')
  const [paEmail, setPaEmail] = useState('')
  const [paCpf, setPaCpf] = useState('')
  const [isPaSubmitting, setIsPaSubmitting] = useState(false)
  const [paError, setPaError] = useState<string | null>(null)
  const [paSuccess, setPaSuccess] = useState<string | null>(null)

  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [isForgotSubmitting, setIsForgotSubmitting] = useState(false)
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null)
  const [forgotContaInfo, setForgotContaInfo] = useState<{
    codigo?: string
    descricao?: string
    remetente?: string
  } | null>(null)

  // Estado do modal de Definir / Redefinir Nova Senha (via link de recuperação/convite)
  const [isResetPasswordModalOpen, setIsResetPasswordModalOpen] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [isResetSubmitting, setIsResetSubmitting] = useState(false)
  const [resetModalError, setResetModalError] = useState<string | null>(null)
  const [resetModalSuccess, setResetModalSuccess] = useState<string | null>(null)

  // Alerta de sucesso geral na página (ex: confirmação concluída)
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null)

  const { signIn, user, loading, carregandoPermissoes, isAdmin, permissoes, perfil } = useAuth()
  const navigate = useNavigate()

  /**
   * Define o destino após o login respeitando as permissões do usuário:
   * Administrador/Operador com painel liberado seguem para o Painel de Início;
   * perfis restritos vão para o primeiro módulo com pode_ver=true; usuário sem
   * nenhum módulo liberado permanece na tela de espera amigável.
   *
   * IMPORTANTE: só deve ser chamada quando carregandoPermissoes for false —
   * com a matriz ainda vazia, calcularDestinoPosLogin cairia no fallback
   * "/painel" e deixaria perfis restritos presos na Permissão de Acesso.
   */
  const navegarParaDestinoPosLogin = (replace: boolean) => {
    // Blindagem dupla: mesmo que um chamador ignore o flag carregandoPermissoes,
    // a própria função de destino devolve ok=false enquanto a matriz não
    // resolveu — a navegação com matriz vazia (e o fallback /painel) fica
    // impossível por construção.
    const destino = calcularDestinoPosLogin(user, permissoes, isAdmin ? 'Administrador' : null, {
      carregando: carregandoPermissoes,
    })
    if (destino.ok) {
      navigate(destino.caminho, { replace })
    }
    // Quando destino.ok é false (carregando ou sem módulos liberados), o usuário
    // permanece no Login, que exibe a espera — ou o AvisoSemModulosLiberados
    // (orientação amigável) quando a matriz já resolveu vazia.
  }

  // Usuário já autenticado cujo perfil ainda não tem nenhum módulo liberado:
  // enquanto as permissões carregam, o Login exibe a espera padrão; quando a
  // matriz confirma que não há pode_ver em nenhum menu, troca o formulário pelo
  // aviso amigável (AvisoSemModulosLiberados) — sem erro técnico, sem beco.
  const usuarioPendenteModulos =
    Boolean(user) && !loading && !carregandoPermissoes && perfil !== 'Administrador'
      ? !calcularDestinoPosLogin(user, permissoes, null, { carregando: carregandoPermissoes }).ok
      : false

  // Tratamento de tokens de autenticação (convite, recuperação, confirmação de e-mail)
  useEffect(() => {
    // 1. Ouvir evento PASSWORD_RECOVERY do Supabase Auth
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsResetPasswordModalOpen(true)
        setResetModalError(null)
      } else if (event === 'USER_UPDATED') {
        // Usuário atualizou dados/senha
      } else if (event === 'SIGNED_IN') {
        // Se usuário acabou de entrar via link de convite (invite), abrir modal para cadastrar a primeira senha
        const hash = window.location.hash || ''
        const search = window.location.search || ''
        if (
          hash.includes('type=invite') ||
          hash.includes('type=recovery') ||
          search.includes('type=invite') ||
          search.includes('type=recovery')
        ) {
          setIsResetPasswordModalOpen(true)
        }
      }
    })

    // 2. Verificar query params e hash da URL ao montar a tela
    const parseUrlTokens = async () => {
      try {
        const hash = window.location.hash || ''
        const search = window.location.search || ''
        const searchParams = new URLSearchParams(search)

        // Supabase pode enviar erro nos parâmetros
        const errorDesc =
          searchParams.get('error_description') ||
          new URLSearchParams(hash.replace(/^#/, '')).get('error_description')
        if (errorDesc) {
          setErrorMessage(decodeURIComponent(errorDesc).replace(/\+/g, ' '))
          return
        }

        // 1. Fluxo de token_hash direto (?token_hash=...&type=recovery|invite|signup|email)
        const tokenHash = searchParams.get('token_hash')
        const rawType = searchParams.get('type')

        if (tokenHash) {
          const validTypes = ['recovery', 'invite', 'signup', 'email_change', 'email']
          const otpType = (validTypes.includes(rawType || '') ? rawType : 'recovery') as any

          const { data: otpData, error: otpError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          })

          if (otpError) {
            console.warn('Erro ao verificar OTP com token_hash:', otpError)
            setErrorMessage(
              otpError.message ||
                'O link de verificação/redefinição é inválido ou já expirou. Solicite um novo link.',
            )
          } else {
            // Limpa os parâmetros sensíveis da barra de endereço
            window.history.replaceState({}, document.title, window.location.pathname)

            if (otpType === 'recovery' || otpType === 'invite') {
              setIsResetPasswordModalOpen(true)
              setResetModalError(null)
              if (otpType === 'invite') {
                setBannerSuccess(
                  'Conta ativada com sucesso! Cadastre sua senha abaixo para continuar.',
                )
              }
            } else if (otpType === 'signup') {
              setBannerSuccess(
                'E-mail confirmado com sucesso no sistema! Você já pode realizar seu login.',
              )
            } else {
              setBannerSuccess('Autenticação confirmada com sucesso!')
            }

            // Registrar auditoria se houver usuário
            if (otpData?.user?.email) {
              const uEmail = otpData.user.email
              import('@/services/auditoria')
                .then(({ registrarAuditoria }) => {
                  registrarAuditoria({
                    entidade: 'Autenticação',
                    acao: otpType === 'invite' ? 'Ativação de Conta' : 'Verificação de Token',
                    registro_codigo: null,
                    descricao: `Validação de link oficial (${otpType}) realizada com sucesso para o usuário ${uEmail}.`,
                    usuario_id: otpData.user?.id || null,
                    usuario_nome: otpData.user?.user_metadata?.full_name || 'Usuário',
                    usuario_email: uEmail,
                    detalhes: {
                      email: uEmail,
                      type: otpType,
                      timestamp: new Date().toISOString(),
                    },
                  }).catch((err) => console.warn('Erro ao auditar verificação OTP:', err))
                })
                .catch((err) => console.warn('Erro ao importar auditoria:', err))
            }
            return
          }
        }

        // 2. Token de PKCE / Auth Code (?code=...)
        const code = searchParams.get('code')
        if (code) {
          const { data: exchangeData, error: exchangeErr } =
            await supabase.auth.exchangeCodeForSession(code)
          if (!exchangeErr) {
            setBannerSuccess('Autenticação/confirmação via link concluída com sucesso!')
            // Limpa query params da barra de endereço para segurança
            window.history.replaceState({}, document.title, window.location.pathname)
            const type = searchParams.get('type')
            if (type === 'recovery' || type === 'invite') {
              setIsResetPasswordModalOpen(true)
            }

            // Auditoria
            if (exchangeData?.user?.email) {
              const uEmail = exchangeData.user.email
              import('@/services/auditoria')
                .then(({ registrarAuditoria }) => {
                  registrarAuditoria({
                    entidade: 'Autenticação',
                    acao: 'Código PKCE Validado',
                    registro_codigo: null,
                    descricao: `Código PKCE validado com sucesso para o usuário ${uEmail}.`,
                    usuario_id: exchangeData.user?.id || null,
                    usuario_nome: exchangeData.user?.user_metadata?.full_name || 'Usuário',
                    usuario_email: uEmail,
                    detalhes: {
                      email: uEmail,
                      timestamp: new Date().toISOString(),
                    },
                  }).catch((err) => console.warn('Erro ao auditar PKCE:', err))
                })
                .catch((err) => console.warn('Erro ao importar auditoria:', err))
            }
            return
          }
        }

        // 3. Token de hash fragment (#access_token=...&type=recovery|invite|signup)
        if (hash) {
          const hashParams = new URLSearchParams(hash.replace(/^#/, ''))
          const type = hashParams.get('type')
          const accessToken = hashParams.get('access_token')
          const refreshToken = hashParams.get('refresh_token')

          if (accessToken && refreshToken) {
            const { data: sessionData, error: setSessionErr } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            })
            if (!setSessionErr) {
              // Limpa o hash para evitar reprocessamento
              window.history.replaceState({}, document.title, window.location.pathname)
              if (type === 'recovery' || type === 'invite') {
                setIsResetPasswordModalOpen(true)
              } else if (type === 'signup') {
                setBannerSuccess(
                  'E-mail confirmado com sucesso no sistema! Você já pode realizar seu login.',
                )
              }

              // Auditoria
              if (sessionData?.user?.email) {
                const uEmail = sessionData.user.email
                import('@/services/auditoria')
                  .then(({ registrarAuditoria }) => {
                    registrarAuditoria({
                      entidade: 'Autenticação',
                      acao: 'Sessão por Fragmento Validada',
                      registro_codigo: null,
                      descricao: `Sessão por token fragmento (${type || 'autenticação'}) validada para ${uEmail}.`,
                      usuario_id: sessionData.user?.id || null,
                      usuario_nome: sessionData.user?.user_metadata?.full_name || 'Usuário',
                      usuario_email: uEmail,
                      detalhes: {
                        email: uEmail,
                        type,
                        timestamp: new Date().toISOString(),
                      },
                    }).catch((err) => console.warn('Erro ao auditar sessão:', err))
                  })
                  .catch((err) => console.warn('Erro ao importar auditoria:', err))
              }
            }
          }
        }
      } catch (err) {
        console.warn('Erro ao processar tokens da URL de login:', err)
      }
    }

    parseUrlTokens()

    return () => {
      authListener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    // Só redireciona automaticamente quando o modal de redefinição/criação de
    // senha não estiver aberto e a URL não for (ou já não for) um link de
    // recovery/invite — nesse caso o usuário precisa definir a senha antes de
    // entrar no sistema. E NUNCA enquanto as permissões ainda estão carregando:
    // com a matriz vazia o destino cairia no fallback /painel e deixaria perfis
    // restritos (ex. Profissional Candidato) presos na tela "Permissão de
    // Acesso Necessária". Este efeito também é quem conduz a navegação após o
    // submit do login: observa permissoes/carregandoPermissoes e navega quando
    // a matriz do perfil resolver.
    // Guarda principal: nunca navega enquanto as permissões ainda carregam.
    // A blindagem secundária está dentro de navegarParaDestinoPosLogin /
    // calcularDestinoPosLogin (ok=false com carregando=true).
    if (
      !loading &&
      user &&
      !carregandoPermissoes &&
      !isResetPasswordModalOpen &&
      !(ehLinkDefinirSenha && !linkSenhaConcluido)
    ) {
      navegarParaDestinoPosLogin(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    user,
    loading,
    navigate,
    isResetPasswordModalOpen,
    ehLinkDefinirSenha,
    linkSenhaConcluido,
    carregandoPermissoes,
    permissoes,
    isAdmin,
  ])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!email || !password) {
      setErrorMessage('Por favor, preencha o e-mail e a senha.')
      return
    }

    try {
      setIsSubmitting(true)
      const { error } = await signIn(email, password)
      if (error) {
        if (error.message?.includes('Invalid login credentials')) {
          setErrorMessage('Credenciais inválidas. Verifique seu e-mail e senha.')
        } else {
          setErrorMessage(error.message || 'Falha ao realizar login. Tente novamente.')
        }
      } else {
        // Gravar auditoria de login realizado com sucesso
        import('@/services/auditoria')
          .then(({ registrarAuditoria, getUsuarioAtualParaAuditoria }) => {
            getUsuarioAtualParaAuditoria().then((usr) => {
              registrarAuditoria({
                entidade: 'Autenticação',
                acao: 'Login',
                registro_codigo: null,
                descricao: `Login realizado com sucesso no sistema pelo usuário ${usr.nome} (${email.trim().toLowerCase()}).`,
                usuario_id: usr.id,
                usuario_nome: usr.nome,
                usuario_email: email.trim().toLowerCase(),
                detalhes: {
                  email: email.trim().toLowerCase(),
                  timestamp: new Date().toISOString(),
                },
              }).catch((err) => console.warn('Erro ao auditar login:', err))
            })
          })
          .catch((err) => console.warn('Falha no import do serviço de auditoria:', err))

        // NÃO navega aqui: as permissões do perfil acabaram de começar a
        // carregar e a matriz ainda está vazia — navegar agora cairia no
        // fallback /painel. O efeito de redirecionamento automático observa
        // permissoes/carregandoPermissoes e navega assim que a matriz resolver
        // (Administrador incluído: vai ao Painel quando o perfil carregar).
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro inesperado durante o login.')
    } finally {
      setIsSubmitting(false)
    }
  }

  /** Limpa o formulário de Primeiro Acesso ao sair do modo. */
  const alternarModoPrimeiroAcesso = () => {
    setModoPrimeiroAcesso((antes) => !antes)
    setPaError(null)
    setPaSuccess(null)
  }

  const handlePrimeiroAcessoSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPaError(null)
    setPaSuccess(null)

    const matricula = paMatricula.trim()
    const emailTrim = paEmail.trim()
    const erroCpf = validarCpfPrimeiroAcesso(paCpf)

    if (!matricula) {
      setPaError('Informe a Matrícula.')
      return
    }
    if (!emailTrim || !validarEmailFormato(emailTrim)) {
      setPaError('Informe um endereço de e-mail válido.')
      return
    }
    if (erroCpf) {
      setPaError(erroCpf)
      return
    }

    try {
      setIsPaSubmitting(true)
      const resp = await confirmarPrimeiroAcesso(matricula, emailTrim, paCpf)

      if (!resp.success) {
        setPaError(resp.error || 'Não foi possível confirmar o primeiro acesso.')
      } else {
        setPaSuccess(
          resp.message ||
            `Primeiro acesso confirmado! Enviamos um e-mail para ${emailTrim.toLowerCase()} com o botão para você informar e confirmar sua senha. Verifique também a caixa de spam.`,
        )
        setPaMatricula('')
        setPaEmail('')
        setPaCpf('')
      }
    } catch (err: any) {
      setPaError(err?.message || 'Falha inesperada ao confirmar o primeiro acesso.')
    } finally {
      setIsPaSubmitting(false)
    }
  }

  const handleOpenForgotModal = () => {
    // Se o usuário já digitou o e-mail no formulário, aproveita no modal
    setForgotEmail(email.trim())
    setForgotError(null)
    setForgotSuccess(null)
    setForgotContaInfo(null)
    setIsForgotModalOpen(true)
  }

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setForgotError(null)
    setForgotSuccess(null)
    setForgotContaInfo(null)

    if (!forgotEmail || !forgotEmail.includes('@')) {
      setForgotError('Por favor, informe um endereço de e-mail válido.')
      return
    }

    try {
      setIsForgotSubmitting(true)
      const resp = await solicitarRedefinicaoSenha(forgotEmail)

      if (!resp.success) {
        setForgotError(resp.error || 'Não foi possível processar a solicitação.')
      } else {
        setForgotSuccess(
          resp.message ||
            `E-mail de redefinição enviado para ${forgotEmail.trim().toLowerCase()}. Verifique sua caixa de entrada e spam.`,
        )
        if (resp.conta_smtp) {
          setForgotContaInfo(resp.conta_smtp)
        }
      }
    } catch (err: any) {
      setForgotError(err?.message || 'Falha inesperada ao enviar e-mail de recuperação.')
    } finally {
      setIsForgotSubmitting(false)
    }
  }

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setResetModalError(null)
    setResetModalSuccess(null)

    if (!newPassword || newPassword.length < 6) {
      setResetModalError('A senha deve ter no mínimo 6 caracteres.')
      return
    }

    if (newPassword !== confirmNewPassword) {
      setResetModalError('As senhas digitadas não coincidem.')
      return
    }

    try {
      setIsResetSubmitting(true)
      const { data: updateData, error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      })

      // Controla se a senha foi salva pelo contorno da Admin API (senha igual à anterior)
      let usouContornoSenhaIgual = false

      if (updateErr) {
        // O GoTrue do Supabase bloqueia por padrão a reutilização da mesma senha
        // (erro same_password / "New password should be different from the old
        // password"). O sistema deve permitir que o usuário mantenha a senha atual:
        // nesse caso, repetimos a alteração pela API Admin (contorno no servidor).
        const erroSenhaIgual =
          updateErr.code === 'same_password' ||
          updateErr.status === 422 ||
          /different from the old password|same password|mesma senha/i.test(updateErr.message || '')
        if (erroSenhaIgual) {
          usouContornoSenhaIgual = true
          const { error: fallbackErr } = await supabase.functions.invoke('reset-password-email', {
            body: { acao: 'atualizar_senha', nova_senha: newPassword },
          })
          if (fallbackErr) {
            // FunctionsHttpError traz a resposta da função em `context`: extrai a
            // mensagem amigável devolvida pela edge function (JSON { error }).
            let mensagemFuncao = ''
            try {
              const ctx = (fallbackErr as any)?.context
              if (ctx && typeof ctx.json === 'function') {
                const payload = await ctx.json()
                mensagemFuncao = payload?.error || ''
              }
            } catch (_e) {
              // mantém a mensagem padrão
            }
            throw new Error(
              mensagemFuncao ||
                'Não foi possível salvar a nova senha. Solicite um novo link de redefinição.',
            )
          }
        } else {
          throw updateErr
        }
      }

      setResetModalSuccess('Sua nova senha foi salva com sucesso!')

      // Registrar auditoria de redefinição de senha concluída.
      // No caminho do contorno (senha igual à anterior, trocada pela Admin API)
      // updateData vem sem user, então o usuário é resolvido pela sessão atual.
      try {
        const {
          data: { user: usuarioAtual },
        } = await supabase.auth.getUser()
        const userEmail = usuarioAtual?.email || updateData?.user?.email || ''
        await registrarAuditoria({
          entidade: 'Autenticação',
          acao: 'Redefinição de Senha',
          registro_codigo: null,
          descricao: `Redefinição/criação de nova senha concluída com sucesso para o usuário ${userEmail}.`,
          usuario_id: usuarioAtual?.id || null,
          usuario_nome:
            usuarioAtual?.user_metadata?.full_name ||
            usuarioAtual?.user_metadata?.name ||
            userEmail ||
            'Usuário',
          usuario_email: userEmail,
          detalhes: {
            email: userEmail,
            senha_igual_anterior: usouContornoSenhaIgual,
            timestamp: new Date().toISOString(),
          },
        })
      } catch (auditErr) {
        console.warn('Falha ao auditar redefinição de senha:', auditErr)
      }

      setTimeout(() => {
        setIsResetPasswordModalOpen(false)
        setEhLinkDefinirSenha(false)
        setLinkSenhaConcluido(true)
        // Limpa qualquer parâmetro remanescente do link de e-mail para que o
        // redirecionamento automático volte a funcionar normalmente. A
        // navegação em si é feita pelo efeito de redirecionamento, que aguarda
        // carregandoPermissoes=false para respeitar a matriz do perfil.
        window.history.replaceState({}, document.title, window.location.pathname)
      }, 1500)
    } catch (err: any) {
      setResetModalError(
        err?.message || 'Não foi possível atualizar a senha. O link pode ter expirado.',
      )
    } finally {
      setIsResetSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-12">
      {usuarioPendenteModulos && <AvisoSemModulosLiberados />}
      <div className={usuarioPendenteModulos ? 'hidden' : 'w-full max-w-md'}>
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
            <p className="text-sm text-slate-600 mt-0.5">
              Plataforma administrativa para secretarias e redes de ensino
            </p>
          </div>

          {!modoPrimeiroAcesso && (
            <Card className="shadow-lg border-slate-200">
              <CardHeader className="space-y-1 pb-4">
                <CardTitle className="text-xl">Acessar o Sistema</CardTitle>
                <CardDescription>
                  Informe seu e-mail e senha cadastrados para continuar
                </CardDescription>
              </CardHeader>

              <form onSubmit={handleSubmit}>
                <CardContent className="space-y-4">
                  {bannerSuccess && (
                    <Alert className="border-green-200 bg-green-50 text-green-800">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <AlertDescription className="text-xs leading-relaxed">
                        {bannerSuccess}
                      </AlertDescription>
                    </Alert>
                  )}

                  {errorMessage && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>{errorMessage}</AlertDescription>
                    </Alert>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="email">E-mail</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="nome@exemplo.com.br"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isSubmitting}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Senha</Label>
                      <button
                        type="button"
                        onClick={handleOpenForgotModal}
                        className="text-xs text-primary hover:text-primary/80 hover:underline font-medium cursor-pointer"
                      >
                        Esqueci minha senha
                      </button>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isSubmitting}
                      required
                    />
                  </div>
                </CardContent>

                <CardFooter className="pt-2">
                  <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Entrando no sistema...
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        Entrar
                      </>
                    )}
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}

          {modoPrimeiroAcesso && (
            <Card className="shadow-lg border-slate-200">
              <CardHeader className="space-y-1 pb-4">
                <CardTitle className="text-xl">Primeiro Acesso</CardTitle>
                <CardDescription>
                  Exclusivo para profissionais cadastrados no módulo Profissional. Informe os três
                  dados abaixo para validar o seu cadastro e receber o e-mail de ativação.
                </CardDescription>
              </CardHeader>

              <form onSubmit={handlePrimeiroAcessoSubmit}>
                <CardContent className="space-y-4">
                  {paError && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription className="text-xs leading-relaxed">
                        {paError}
                      </AlertDescription>
                    </Alert>
                  )}

                  {paSuccess && (
                    <Alert className="border-green-200 bg-green-50 text-green-800">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <AlertTitle className="text-sm font-semibold text-green-900">
                        Solicitação enviada!
                      </AlertTitle>
                      <AlertDescription className="text-xs leading-relaxed text-green-800 mt-1">
                        {paSuccess}
                      </AlertDescription>
                    </Alert>
                  )}

                  {!paSuccess && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="pa-matricula">Matrícula</Label>
                        <Input
                          id="pa-matricula"
                          type="text"
                          placeholder="Informe a matrícula cadastrada"
                          value={paMatricula}
                          onChange={(e) => setPaMatricula(e.target.value)}
                          disabled={isPaSubmitting}
                          autoComplete="off"
                          required
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pa-email">E-mail</Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                          <Input
                            id="pa-email"
                            type="email"
                            placeholder="seu.email@exemplo.com.br"
                            value={paEmail}
                            onChange={(e) => setPaEmail(e.target.value)}
                            disabled={isPaSubmitting}
                            className="pl-9"
                            autoComplete="email"
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pa-cpf">CPF</Label>
                        <Input
                          id="pa-cpf"
                          type="text"
                          inputMode="numeric"
                          placeholder="000.000.000-00"
                          value={paCpf}
                          onChange={(e) => setPaCpf(formatarCpfInput(e.target.value))}
                          disabled={isPaSubmitting}
                          maxLength={14}
                          autoComplete="off"
                          required
                        />
                      </div>

                      <p className="text-[11px] text-slate-500">
                        Os três dados devem corresponder exatamente ao cadastro do profissional. O
                        e-mail informado será o seu usuário de acesso ao sistema.
                      </p>
                    </>
                  )}
                </CardContent>

                <CardFooter className="pt-2 flex-col gap-2">
                  {!paSuccess && (
                    <Button type="submit" className="w-full gap-2" disabled={isPaSubmitting}>
                      {isPaSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Validando dados...
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4" />
                          Confirmar e enviar e-mail
                        </>
                      )}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full gap-2"
                    onClick={alternarModoPrimeiroAcesso}
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar para o login
                  </Button>
                </CardFooter>
              </form>
            </Card>
          )}

          {!modoPrimeiroAcesso && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={alternarModoPrimeiroAcesso}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary/80 hover:underline cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                Primeiro Acesso
              </button>
              <p className="text-[11px] text-slate-500 mt-1">
                Para profissionais cadastrados no módulo Profissional que ainda não possuem acesso
                ao sistema.
              </p>
            </div>
          )}
        </div>

        {/* Modal Definir / Redefinir Nova Senha */}
        <Dialog open={isResetPasswordModalOpen} onOpenChange={setIsResetPasswordModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2 text-primary">
                <div className="p-2 rounded-lg bg-primary/10">
                  <KeyRound className="w-5 h-5 text-primary" />
                </div>
                <DialogTitle className="text-lg">Cadastrar Nova Senha</DialogTitle>
              </div>
              <DialogDescription className="text-sm text-slate-600 pt-1">
                Informe sua nova senha de acesso ao sistema para concluir a ativação ou redefinição
                da conta.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleResetPasswordSubmit} className="space-y-4 pt-2">
              {resetModalError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs leading-relaxed">
                    {resetModalError}
                  </AlertDescription>
                </Alert>
              )}

              {resetModalSuccess && (
                <Alert className="border-green-200 bg-green-50 text-green-800">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertTitle className="text-sm font-semibold text-green-900">Sucesso!</AlertTitle>
                  <AlertDescription className="text-xs leading-relaxed text-green-800 mt-1">
                    {resetModalSuccess} Redirecionando para o sistema...
                  </AlertDescription>
                </Alert>
              )}

              {!resetModalSuccess && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="new-password">Nova Senha (mínimo 6 caracteres)</Label>
                    <Input
                      id="new-password"
                      type="password"
                      placeholder="••••••••"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      disabled={isResetSubmitting}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirm-new-password">Confirmar Nova Senha</Label>
                    <Input
                      id="confirm-new-password"
                      type="password"
                      placeholder="••••••••"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      disabled={isResetSubmitting}
                      required
                    />
                  </div>
                </>
              )}

              <DialogFooter className="gap-2 sm:gap-0 pt-2">
                {!resetModalSuccess && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsResetPasswordModalOpen(false)}
                    disabled={isResetSubmitting}
                  >
                    Cancelar
                  </Button>
                )}

                {!resetModalSuccess && (
                  <Button type="submit" className="gap-2" disabled={isResetSubmitting}>
                    {isResetSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Salvando nova senha...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Salvar Nova Senha
                      </>
                    )}
                  </Button>
                )}
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal Esqueci Minha Senha */}
        <Dialog open={isForgotModalOpen} onOpenChange={setIsForgotModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2 text-primary">
                <div className="p-2 rounded-lg bg-primary/10">
                  <KeyRound className="w-5 h-5 text-primary" />
                </div>
                <DialogTitle className="text-lg">Recuperar Senha</DialogTitle>
              </div>
              <DialogDescription className="text-sm text-slate-600 pt-1">
                Informe o endereço de e-mail cadastrado no sistema. Nós enviaremos um link de
                redefinição usando a conta institucional de e-mail configurada.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleForgotSubmit} className="space-y-4 pt-2">
              {forgotError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs leading-relaxed">
                    {forgotError}
                  </AlertDescription>
                </Alert>
              )}

              {forgotSuccess && (
                <Alert className="border-green-200 bg-green-50 text-green-800">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <AlertTitle className="text-sm font-semibold text-green-900">
                    Solicitação enviada!
                  </AlertTitle>
                  <AlertDescription className="text-xs leading-relaxed text-green-800 mt-1">
                    {forgotSuccess}
                    {forgotContaInfo && (
                      <span className="block mt-1 font-mono text-[11px] text-green-700">
                        Disparado via: {forgotContaInfo.descricao} ({forgotContaInfo.remetente})
                      </span>
                    )}
                  </AlertDescription>
                </Alert>
              )}

              {!forgotSuccess && (
                <div className="space-y-2">
                  <Label htmlFor="forgot-email">E-mail Cadastrado</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      id="forgot-email"
                      type="email"
                      placeholder="seu.email@exemplo.com.br"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      disabled={isForgotSubmitting}
                      className="pl-9"
                      required
                      autoFocus
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    O link de recuperação possui validade limitada e será encaminhado para sua caixa
                    postal.
                  </p>
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-0 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsForgotModalOpen(false)}
                  disabled={isForgotSubmitting}
                >
                  {forgotSuccess ? 'Fechar' : 'Cancelar'}
                </Button>

                {!forgotSuccess && (
                  <Button type="submit" className="gap-2" disabled={isForgotSubmitting}>
                    {isForgotSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Enviando...
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4" />
                        Enviar Instruções
                      </>
                    )}
                  </Button>
                )}
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
