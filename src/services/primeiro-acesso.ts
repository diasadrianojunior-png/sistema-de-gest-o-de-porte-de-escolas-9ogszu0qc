import { supabase } from '@/lib/supabase/client'

/**
 * Primeiro Acesso (tela de login):
 * valida os dados no cliente (CPF com dígito verificador, e-mail) e confirma a
 * tríade matrícula + e-mail + CPF contra o cadastro de Profissionais na edge
 * function primeiro-acesso (chamável sem sessão, com service role no servidor).
 * A função valida a tríade, cria o usuário (perfil Profissional Candidato,
 * código USR-XXXX), grava as permissões (apenas inscricao_movimentacao
 * pode_ver) e envia o e-mail com o link de definição de senha (mesmo mecanismo
 * recovery do fluxo de redefinição, que abre o modal "Cadastrar Nova Senha"
 * já existente na tela de login).
 */

export function apenasDigitos(valor: string): string {
  return (valor || '').replace(/\D/g, '')
}

/** Formata o CPF enquanto o usuário digita: 000.000.000-00 */
export function formatarCpfInput(valor: string): string {
  const d = apenasDigitos(valor).slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/**
 * Validação real de CPF: 11 dígitos, não pode ser sequência repetida e os dois
 * dígitos verificadores precisam conferir. Devolve null quando válido ou a
 * mensagem de erro amigável.
 */
export function validarCpfPrimeiroAcesso(cpf: string): string | null {
  const d = apenasDigitos(cpf)
  if (!d) return 'Informe o CPF.'
  if (d.length !== 11) return 'O CPF deve ter exatamente 11 dígitos.'
  if (/^(\d)\1{10}$/.test(d)) return 'CPF inválido — verifique os números digitados.'

  let soma = 0
  for (let i = 0; i < 9; i++) soma += Number(d[i]) * (10 - i)
  const dv1 = ((soma * 10) % 11) % 10
  if (dv1 !== Number(d[9])) return 'CPF inválido — verifique os números digitados.'

  soma = 0
  for (let i = 0; i < 10; i++) soma += Number(d[i]) * (11 - i)
  const dv2 = ((soma * 10) % 11) % 10
  if (dv2 !== Number(d[10])) return 'CPF inválido — verifique os números digitados.'

  return null
}

/** Validação simples de formato de e-mail. */
export function validarEmailFormato(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim())
}

export interface PrimeiroAcessoResultado {
  success: boolean
  error?: string
  message?: string
  codigo_usuario?: string
}

/**
 * Confirma o primeiro acesso: dispara a validação da tríade no servidor e, se
 * encontrar o profissional, cria o usuário e envia o e-mail com o botão/link
 * para definir a senha. Sem correspondência exata, devolve erro amigável SEM
 * enviar e-mail. E-mail já cadastrado → 409 com mensagem amigável.
 */
export async function confirmarPrimeiroAcesso(
  matricula: string,
  email: string,
  cpf: string,
): Promise<PrimeiroAcessoResultado> {
  // A edge function é chamada SEM sessão (função anônima, sem verify_jwt):
  // usar fetch direto no endpoint /functions/v1/primeiro-acesso em vez de
  // functions.invoke, que exige Authorization de usuário logado.
  const supabaseUrl = (supabase as any)?.supabaseUrl || ''
  const anonKey = (supabase as any)?.supabaseKey || ''
  if (!supabaseUrl || !anonKey) {
    return { success: false, error: 'Configuração do cliente Supabase indisponível.' }
  }

  try {
    const resp = await fetch(`${supabaseUrl}/functions/v1/primeiro-acesso`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${anonKey}`,
        apikey: anonKey,
      },
      body: JSON.stringify({
        matricula: (matricula || '').trim(),
        email: (email || '').trim().toLowerCase(),
        cpf: apenasDigitos(cpf),
      }),
    })

    let payload: any = {}
    try {
      payload = await resp.json()
    } catch (_e) {
      // resposta sem corpo JSON
    }

    if (resp.ok && payload?.success) {
      return {
        success: true,
        message:
          payload?.message ||
          `Primeiro acesso confirmado! Enviamos um e-mail para ${email} com o botão para você informar e confirmar sua senha. Verifique também a caixa de spam.`,
        codigo_usuario: payload?.codigo_usuario,
      }
    }

    return {
      success: false,
      error:
        payload?.error ||
        'Não foi possível concluir a confirmação do primeiro acesso. Tente novamente em instantes.',
      codigo_usuario: payload?.codigo_usuario,
    }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Falha de comunicação com o servidor. Tente novamente em instantes.',
    }
  }
}
