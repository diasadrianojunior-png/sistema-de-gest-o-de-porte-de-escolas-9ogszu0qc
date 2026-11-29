import { supabase } from '@/lib/supabase/client'

/**
 * Primeiro Acesso (tela de login):
 * valida os dados no cliente (CPF com dígito verificador, e-mail) e confirma a
 * tríade matrícula + e-mail + CPF contra o cadastro de Profissionais na edge
 * function enviar-email (acao 'primeiro_acesso'), que envia o e-mail com o
 * link de definição de senha (mesmo mecanismo do fluxo de recuperação).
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
  const dv1 = (soma * 10) % 11 % 10
  if (dv1 !== Number(d[9])) return 'CPF inválido — verifique os números digitados.'

  soma = 0
  for (let i = 0; i < 10; i++) soma += Number(d[i]) * (11 - i)
  const dv2 = (soma * 10) % 11 % 10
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
  conta_smtp?: { codigo?: string; descricao?: string; remetente?: string }
}

/**
 * Confirma o primeiro acesso: dispara a validação da tríade no servidor e, se
 * encontrar o profissional, envia o e-mail com o botão/link para definir a
 * senha. Sem correspondência exata, devolve erro amigável SEM enviar e-mail.
 */
export async function confirmarPrimeiroAcesso(
  matricula: string,
  email: string,
  cpf: string,
): Promise<PrimeiroAcessoResultado> {
  const { error } = await supabase.functions.invoke('enviar-email', {
    body: {
      acao: 'primeiro_acesso',
      matricula: (matricula || '').trim(),
      email: (email || '').trim().toLowerCase(),
      cpf: apenasDigitos(cpf),
    },
  })

  if (!error) {
    return {
      success: true,
      message: `Primeiro acesso confirmado! Enviamos um e-mail para ${email} com o botão para você informar e confirmar sua senha. Verifique também a caixa de spam.`,
    }
  }

  // FunctionsHttpError traz a resposta da função em `context`: extrai a
  // mensagem amigável devolvida pela edge function (JSON { error }).
  let mensagemFuncao = ''
  try {
    const ctx = (error as any)?.context
    if (ctx && typeof ctx.json === 'function') {
      const payload = await ctx.json()
      mensagemFuncao = payload?.error || ''
    }
  } catch (_e) {
    // mantém a mensagem padrão
  }

  return {
    success: false,
    error:
      mensagemFuncao ||
      'Não foi possível concluir a confirmação do primeiro acesso. Tente novamente em instantes.',
  }
}
