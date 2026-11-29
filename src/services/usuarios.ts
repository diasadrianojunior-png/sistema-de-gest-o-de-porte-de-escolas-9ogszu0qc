import { supabase } from '@/lib/supabase/client'
import { UsuarioSistema, PerfilUsuario, EstadoUsuario } from '@/types/gestao-escolar'
import { registrarAuditoria } from './auditoria'

const db = supabase as any

import { PermissaoItemForm, salvarPermissoesUsuario } from './permissoes'

export interface CreateUsuarioInput {
  nome_completo: string
  email: string
  perfil: PerfilUsuario
  estado: EstadoUsuario
  permissoes?: PermissaoItemForm[]
}

export const ERRO_EMAIL_DUPLICADO = 'email_duplicado'

/** Pré-checagem no cliente: e-mail já existe em usuarios_sistema? (trim + lower) */
export const verificarEmailJaCadastrado = async (email: string): Promise<UsuarioSistema | null> => {
  const emailNormalizado = email.trim().toLowerCase()
  if (!emailNormalizado) return null
  const { data, error } = await db
    .from('usuarios_sistema')
    .select('*')
    .ilike('email', emailNormalizado)
    .maybeSingle()
  if (error) {
    console.error('Erro ao verificar e-mail duplicado:', error)
    return null
  }
  return (data as UsuarioSistema) || null
}

/** Mensagem amigável para e-mail duplicado, com o código real do registro existente. */
export const mensagemEmailDuplicado = (codigo?: string | null): string =>
  `Já existe um usuário cadastrado com este e-mail (${codigo || 'USR-????'}). Use a edição para alterá-lo ou a opção Reenviar Confirmação para reenviar o e-mail de ativação.`

export interface UpdateUsuarioInput {
  nome_completo: string
  perfil: PerfilUsuario
  estado: EstadoUsuario
  permissoes?: PermissaoItemForm[]
}

export const getUsuarios = async (): Promise<UsuarioSistema[]> => {
  const { data, error } = await db
    .from('usuarios_sistema')
    .select('*')
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Erro ao buscar usuários do sistema:', error)
    throw error
  }
  return (data as UsuarioSistema[]) || []
}

/**
 * Cria usuário no sistema. Tenta disparar convite via Edge Function 'admin-users'
 * (que usa service role / inviteUserByEmail). Se a function falhar ou não estiver disponível,
 * faz o fallback de criação direta na tabela usuarios_sistema para não travar a operação.
 */
export const createUsuario = async (
  input: CreateUsuarioInput,
): Promise<{
  usuario: UsuarioSistema
  inviteSent: boolean
  message?: string
  action_link?: string
}> => {
  let inviteSent = false
  let userId: string | null = null
  let inviteMessage = ''
  let actionLink = ''

  // 1. Tentar Edge Function 'admin-users' com envio via SMTP institucional configurado
  try {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://sistema-de-gestao-de-porte-de-escolas-bf76d.goskip.app'
    const redirectUrl = `${origin}/login`

    const { data: fnData, error: fnError } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'invite',
        email: input.email.trim().toLowerCase(),
        nome_completo: input.nome_completo.trim(),
        perfil: input.perfil,
        estado: input.estado,
        redirect_to: redirectUrl,
      },
    })

    if (!fnError && fnData) {
      if (fnData.error) {
        if (fnData.codigo === ERRO_EMAIL_DUPLICADO || fnData.codigo_existente) {
          // E-mail duplicado detectado pela edge function (409): preservar mensagem amigável e código
          const erro: any = new Error(fnData.error)
          erro.code = ERRO_EMAIL_DUPLICADO
          erro.codigo_existente = fnData.codigo_existente || null
          throw erro
        }
        throw new Error(fnData.error)
      }
      inviteSent = Boolean(fnData.inviteSent)
      userId = fnData.user_id || null
      inviteMessage = fnData.message || ''
      actionLink = fnData.action_link || ''

      if (fnData.usuario) {
        const usrCriado = fnData.usuario as UsuarioSistema

        // Salvar permissões personalizadas se for perfil Operador ou Profissional Candidato
        if (
          (input.perfil === 'Operador' || input.perfil === 'Profissional Candidato') &&
          input.permissoes &&
          input.permissoes.length > 0
        ) {
          try {
            await salvarPermissoesUsuario(
              usrCriado.id,
              usrCriado.nome_completo,
              usrCriado.email,
              input.permissoes,
              undefined,
              usrCriado.codigo,
              input.perfil,
            )
          } catch (pErr) {
            console.error('Erro ao salvar permissões do novo usuário operador:', pErr)
          }
        }

        await registrarAuditoria({
          entidade: 'Usuários',
          acao: 'Criação',
          registro_codigo: usrCriado.codigo || null,
          descricao: `Cadastro do usuário "${usrCriado.nome_completo}" (${usrCriado.email}, perfil ${usrCriado.perfil}, estado ${usrCriado.estado}). Link de confirmação gerado${inviteSent ? ' e enviado via SMTP' : ''}.`,
          detalhes: { usuario: usrCriado, inviteSent, action_link: actionLink },
        })

        return {
          usuario: usrCriado,
          inviteSent,
          message: inviteMessage,
          action_link: actionLink,
        }
      }
    }
  } catch (err: any) {
    if (err?.code === ERRO_EMAIL_DUPLICADO || err?.codigo_existente) {
      // E-mail duplicado detectado pela edge function: bloquear aqui, SEM fallback de inserção
      // (o fallback geraria erro bruto de chave duplicada no banco).
      console.warn('Cadastro bloqueado: e-mail já cadastrado.', err?.codigo_existente || '')
      throw err
    }
    console.warn('Edge function admin-users falhou ou indisponível:', err?.message || err)
    // Prossegue com fallback direto na tabela usuarios_sistema
  }

  // 2. Fallback: inserir diretamente na tabela usuarios_sistema
  // Pré-checagem de duplicidade também no fallback (caso a edge function esteja indisponível):
  const jaCadastrado = await verificarEmailJaCadastrado(input.email)
  if (jaCadastrado) {
    const erro: any = new Error(mensagemEmailDuplicado(jaCadastrado.codigo))
    erro.code = ERRO_EMAIL_DUPLICADO
    erro.codigo_existente = jaCadastrado.codigo
    throw erro
  }

  const { data, error } = await db
    .from('usuarios_sistema')
    .insert([
      {
        user_id: userId,
        nome_completo: input.nome_completo.trim(),
        email: input.email.trim().toLowerCase(),
        perfil: input.perfil,
        estado: input.estado,
      },
    ])
    .select()
    .single()

  if (error) {
    console.error('Erro ao inserir usuário do sistema:', error)
    throw error
  }

  const usuarioCriado = data as UsuarioSistema

  // Salvar permissões personalizadas se for perfil Operador ou Profissional Candidato; se Administrador, limpar registros para consistência
  if (
    (input.perfil === 'Operador' || input.perfil === 'Profissional Candidato') &&
    input.permissoes &&
    input.permissoes.length > 0
  ) {
    try {
      await salvarPermissoesUsuario(
        usuarioCriado.id,
        usuarioCriado.nome_completo,
        usuarioCriado.email,
        input.permissoes,
        undefined,
        usuarioCriado.codigo,
        input.perfil,
      )
    } catch (pErr) {
      console.error('Erro ao salvar permissões do novo usuário operador:', pErr)
    }
  } else if (input.perfil === 'Administrador') {
    // Administrador tem acesso global: remove vínculos individuais caso existam
    await db.from('permissoes_usuario').delete().eq('usuario_id', usuarioCriado.id)
  }

  await registrarAuditoria({
    entidade: 'Usuários',
    acao: 'Criação',
    registro_codigo: usuarioCriado.codigo || null,
    descricao: `Cadastro do usuário "${usuarioCriado.nome_completo}" (${usuarioCriado.email}, perfil ${usuarioCriado.perfil}, estado ${usuarioCriado.estado}).`,
    detalhes: { usuario: usuarioCriado, inviteSent },
  })

  return {
    usuario: usuarioCriado,
    inviteSent,
    message: inviteMessage,
    action_link: actionLink,
  }
}

/**
 * Reenvia o e-mail de confirmação/ativação para um usuário existente via SMTP configurado.
 */
export const reenviarConfirmacaoUsuario = async (
  usuario: UsuarioSistema,
): Promise<{ success: boolean; inviteSent: boolean; message: string; action_link?: string }> => {
  try {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://sistema-de-gestao-de-porte-de-escolas-bf76d.goskip.app'
    const redirectUrl = `${origin}/login`

    const { data: fnData, error: fnError } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'resend_invite',
        email: usuario.email.trim().toLowerCase(),
        nome_completo: usuario.nome_completo.trim(),
        codigo: usuario.codigo,
        redirect_to: redirectUrl,
      },
    })

    if (fnError) {
      throw new Error(fnError.message || 'Falha ao acionar serviço de reenvio.')
    }

    if (fnData?.error) {
      throw new Error(fnData.error)
    }

    await registrarAuditoria({
      entidade: 'Usuários',
      acao: 'Reenvio de Confirmação',
      registro_codigo: usuario.codigo || null,
      descricao: `Reenvio manual de e-mail de confirmação para o usuário "${usuario.nome_completo}" (${usuario.email}).`,
      detalhes: {
        usuario_id: usuario.id,
        email: usuario.email,
        inviteSent: fnData?.inviteSent,
        action_link: fnData?.action_link,
      },
    })

    return {
      success: true,
      inviteSent: Boolean(fnData?.inviteSent),
      message: fnData?.message || `E-mail de confirmação reenviado para ${usuario.email}.`,
      action_link: fnData?.action_link,
    }
  } catch (err: any) {
    console.error('Erro ao reenviar confirmação:', err)
    return {
      success: false,
      inviteSent: false,
      message: err?.message || 'Falha ao reenviar e-mail de confirmação.',
    }
  }
}

export const updateUsuario = async (
  id: string,
  input: UpdateUsuarioInput,
  currentUserEmail?: string,
): Promise<UsuarioSistema> => {
  // Verificação de segurança: não deixar o sistema sem Administrador ativo
  const { data: todosUsuarios, error: fetchError } = await db
    .from('usuarios_sistema')
    .select('id, email, perfil, estado')

  if (!fetchError && todosUsuarios) {
    const usuarioAlvo = todosUsuarios.find((u: any) => u.id === id)
    if (usuarioAlvo && usuarioAlvo.perfil === 'Administrador') {
      const outrosAdminsAtivos = todosUsuarios.filter(
        (u: any) => u.id !== id && u.perfil === 'Administrador' && u.estado === 'Ativo',
      )

      // Se está tentando rebaixar para Operador ou inativar o admin
      const deixandoDeSerAdminAtivo = input.perfil !== 'Administrador' || input.estado !== 'Ativo'
      if (deixandoDeSerAdminAtivo && outrosAdminsAtivos.length === 0) {
        throw new Error(
          'Operação não permitida: O sistema deve possuir pelo menos um Administrador ativo.',
        )
      }

      // Se o próprio administrador logado está tentando rebaixar a si mesmo e não há outro
      if (
        currentUserEmail &&
        usuarioAlvo.email.toLowerCase() === currentUserEmail.toLowerCase() &&
        input.perfil !== 'Administrador'
      ) {
        if (outrosAdminsAtivos.length === 0) {
          throw new Error('Você não pode remover seu próprio perfil de Administrador.')
        }
      }
    }
  }

  const { data, error } = await db
    .from('usuarios_sistema')
    .update({
      nome_completo: input.nome_completo.trim(),
      perfil: input.perfil,
      estado: input.estado,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Erro ao atualizar usuário do sistema:', error)
    throw error
  }

  const updated = data as UsuarioSistema

  // Se o perfil for Operador ou Profissional Candidato e foram passadas permissões, atualizá-las; se alterado para Administrador, limpa vínculos
  if (
    (input.perfil === 'Operador' || input.perfil === 'Profissional Candidato') &&
    input.permissoes &&
    input.permissoes.length > 0
  ) {
    try {
      // Buscar permissões atuais para registrar delta preciso na auditoria
      const { data: permsAtuais } = await db
        .from('permissoes_usuario')
        .select('*')
        .eq('usuario_id', id)

      await salvarPermissoesUsuario(
        updated.id,
        updated.nome_completo,
        updated.email,
        input.permissoes,
        permsAtuais || [],
        updated.codigo,
        input.perfil,
      )
    } catch (pErr) {
      console.error('Erro ao salvar permissões atualizadas do operador:', pErr)
    }
  } else if (input.perfil === 'Administrador') {
    // Ao alternar para Administrador, remove vínculos de operador para não deixar regras fantasmas
    await db.from('permissoes_usuario').delete().eq('usuario_id', id)
  }

  await registrarAuditoria({
    entidade: 'Usuários',
    acao: 'Edição',
    registro_codigo: updated.codigo || null,
    descricao: `Edição do usuário "${updated.nome_completo}" (${updated.email}, perfil ${updated.perfil}, estado ${updated.estado}).`,
    detalhes: { id, alteracoes: input },
  })

  return updated
}

export const deleteUsuario = async (
  usuario: UsuarioSistema,
  currentUserEmail?: string,
): Promise<void> => {
  // Verificação de segurança: não permitir excluir a si mesmo caso seja o único admin
  if (currentUserEmail && usuario.email.toLowerCase() === currentUserEmail.toLowerCase()) {
    throw new Error('Operação não permitida: Você não pode excluir a sua própria conta logada.')
  }

  if (usuario.perfil === 'Administrador') {
    const { data: todosUsuarios } = await db.from('usuarios_sistema').select('id, perfil, estado')
    const outrosAdminsAtivos = (todosUsuarios || []).filter(
      (u: any) => u.id !== usuario.id && u.perfil === 'Administrador' && u.estado === 'Ativo',
    )
    if (outrosAdminsAtivos.length === 0) {
      throw new Error(
        'Operação não permitida: O sistema deve possuir pelo menos um Administrador ativo.',
      )
    }
  }

  // 1. Limpar preventivamente vínculos de permissões na tabela permissoes_usuario
  await db.from('permissoes_usuario').delete().eq('usuario_id', usuario.id)

  // 2. Tentar excluir do auth através da edge function se tiver user_id ou email
  try {
    await supabase.functions.invoke('admin-users', {
      body: {
        action: 'delete',
        user_id: usuario.user_id,
        email: usuario.email,
        usuario_id: usuario.id,
      },
    })
  } catch (err) {
    console.warn('Erro ao chamar edge function para excluir auth user:', err)
  }

  // 3. Excluir da tabela usuarios_sistema
  const { error } = await db.from('usuarios_sistema').delete().eq('id', usuario.id)

  if (error) {
    console.error('Erro ao excluir usuário do sistema:', error)
    throw error
  }

  await registrarAuditoria({
    entidade: 'Usuários',
    acao: 'Exclusão',
    registro_codigo: usuario.codigo || null,
    descricao: `Exclusão do usuário "${usuario.nome_completo}" (${usuario.email}).`,
    detalhes: { usuario },
  })
}
