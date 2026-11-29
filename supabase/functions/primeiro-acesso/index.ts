import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.16'
import { corsHeaders } from '../_shared/cors.ts'

/**
 * Primeiro Acesso — fluxo anônimo (sem sessão) da tela de login.
 *
 * Recebe a tríade { matricula, email, cpf } e:
 * 1. Valida os campos e o CPF (dígitos verificadores).
 * 2. Valida a tríade contra public.profissionais (codigo, matriculas,
 *    email_profissional, cpf, status_profissional, ativo).
 * 3. Verifica anti-duplicado (usuarios_sistema E auth.users) ANTES de qualquer
 *    envio — e-mail já cadastrado devolve 409 amigável com o código USR-XXXX.
 * 4. Cria o usuário de autenticação (sem senha) + registro em usuarios_sistema
 *    com perfil 'Profissional Candidato' (código USR-XXXX via trigger) +
 *    permissões: apenas inscricao_movimentacao pode_ver=true.
 * 5. Gera link recovery do Supabase (mesmo mecanismo do reset-password-email:
 *    cai em /login?token_hash=...&type=recovery, que abre o modal "Cadastrar
 *    Nova Senha" já existente em Login.tsx) e envia por SMTP (conta ativa do
 *    módulo Contas de E-mail, RPC obter_conta_smtp_ativa).
 * 6. Registra auditoria: acoes 'Primeiro Acesso' e 'Ativação de Usuário'
 *    (entidade "Usuários").
 *
 * Tríade inválida → erro amigável e NENHUM e-mail enviado.
 */

const DEFAULT_PROD_URL = 'https://sistema-de-gestao-de-porte-de-escolas-bf76d.goskip.app'

function getBaseAppUrl(requestOrigin?: string | null): string {
  const envUrl = Deno.env.get('SITE_URL') || Deno.env.get('PUBLIC_APP_URL')
  if (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
    return envUrl.replace(/\/+$/, '')
  }
  if (
    requestOrigin &&
    !requestOrigin.includes('localhost') &&
    !requestOrigin.includes('127.0.0.1')
  ) {
    return requestOrigin.replace(/\/+$/, '')
  }
  return DEFAULT_PROD_URL
}

function buildDirectTokenLink(
  properties: any,
  actionLink: string,
  type: string,
  baseAppUrl: string,
): string {
  let tokenHash = properties?.hashed_token || properties?.token_hash || properties?.token || ''
  if (!tokenHash && actionLink) {
    try {
      const parsed = new URL(actionLink)
      tokenHash =
        parsed.searchParams.get('token') ||
        parsed.searchParams.get('token_hash') ||
        parsed.searchParams.get('hashed_token') ||
        ''
    } catch (_e) {
      const match = actionLink.match(/[?&](?:token|token_hash|hashed_token)=([^&#]+)/)
      if (match && match[1]) tokenHash = match[1]
    }
  }
  if (tokenHash) {
    return `${baseAppUrl}/login?token_hash=${encodeURIComponent(tokenHash)}&type=${encodeURIComponent(type)}`
  }
  return `${baseAppUrl}/login`
}

function apenasDigitos(valor: string): string {
  return (valor || '').replace(/\D/g, '')
}

/** Validação de CPF (dígitos verificadores). */
function validarCpf(cpf: string): boolean {
  const digitos = apenasDigitos(cpf)
  if (digitos.length !== 11) return false
  if (/^(\d)\1{10}$/.test(digitos)) return false
  const calc = (base: string, pesoInicial: number) => {
    let soma = 0
    let peso = pesoInicial
    for (const ch of base) {
      soma += Number(ch) * peso
      peso -= 1
    }
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }
  const dv1 = calc(digitos.slice(0, 9), 10)
  const dv2 = calc(digitos.slice(0, 10), 11)
  return dv1 === Number(digitos[9]) && dv2 === Number(digitos[10])
}

/** Menus do sistema (espelho de MENUS_SISTEMA_PADRAO em src/services/permissoes.ts). */
const MENUS_SISTEMA: Array<{ key: string; label: string; suporta_edicao: boolean; ordem: number }> =
  [
    { key: 'painel', label: 'Painel de Início', suporta_edicao: false, ordem: 1 },
    { key: 'cargos', label: 'Cargos', suporta_edicao: true, ordem: 2 },
    { key: 'funcoes', label: 'Funções', suporta_edicao: true, ordem: 3 },
    { key: 'etapas', label: 'Etapas', suporta_edicao: true, ordem: 4 },
    { key: 'anos_series', label: 'Ano/Série', suporta_edicao: true, ordem: 5 },
    { key: 'unidades_escolares', label: 'Unidades escolares', suporta_edicao: true, ordem: 6 },
    { key: 'turmas', label: 'Turmas', suporta_edicao: true, ordem: 7 },
    { key: 'profissionais', label: 'Profissionais', suporta_edicao: true, ordem: 8 },
    {
      key: 'porte_escola',
      label: 'Porte da Escola por Ano Letivo',
      suporta_edicao: true,
      ordem: 9,
    },
    {
      key: 'configuracao_rh',
      label: 'Configuração de Vagas por Nível',
      suporta_edicao: true,
      ordem: 10,
    },
    { key: 'vagas', label: 'Cadastro de Vagas', suporta_edicao: true, ordem: 11 },
    {
      key: 'gera_lista_vagas_abertas',
      label: 'Gera Lista de Vagas Abertas',
      suporta_edicao: true,
      ordem: 11,
    },
    {
      key: 'excedentes_distribuicao',
      label: 'Excedentes da Distribuição',
      suporta_edicao: true,
      ordem: 11,
    },
    { key: 'distribuicao', label: 'Distribuição', suporta_edicao: true, ordem: 11 },
    {
      key: 'editais_movimentacao',
      label: 'Editais de Movimentação',
      suporta_edicao: true,
      ordem: 11,
    },
    {
      key: 'inscricao_movimentacao',
      label: 'Inscrição para Processo de Movimentação',
      suporta_edicao: true,
      ordem: 13,
    },
    { key: 'usuarios', label: 'Usuários', suporta_edicao: true, ordem: 12 },
    { key: 'contas_email', label: 'Contas de Email', suporta_edicao: true, ordem: 13 },
    { key: 'auditoria', label: 'Auditoria', suporta_edicao: false, ordem: 14 },
    {
      key: 'limpeza_banco',
      label: 'Rotina de Limpeza do Banco de Dados',
      suporta_edicao: true,
      ordem: 15,
    },
    {
      key: 'vinculo_usuario_unidade',
      label: 'Vincula Usuário a Unidade Escolar',
      suporta_edicao: true,
      ordem: 15,
    },
    { key: 'central_ajuda', label: 'Central de Ajuda', suporta_edicao: false, ordem: 16 },
  ]

function resposta(status: number, payload: Record<string, unknown>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!supabaseUrl || !serviceRoleKey) {
      return resposta(500, {
        success: false,
        error: 'Configuração do servidor Supabase incompleta (chaves ausentes).',
      })
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // O corpo é lido UMA única vez (reler falha em Deno e devolve 400).
    const body = await req.json().catch(() => ({}) as any)

    const matricula = (body?.matricula || '').toString().trim()
    const email = (body?.email || '').toString().trim().toLowerCase()
    const cpf = apenasDigitos((body?.cpf || '').toString())

    // 1. Validação de campos obrigatórios.
    if (!matricula || !email || !cpf) {
      return resposta(400, {
        success: false,
        error: 'Preencha Matrícula, E-mail e CPF para solicitar o primeiro acesso.',
      })
    }
    if (!email.includes('@')) {
      return resposta(400, { success: false, error: 'Informe um endereço de e-mail válido.' })
    }
    if (!validarCpf(cpf)) {
      return resposta(400, {
        success: false,
        error: 'CPF inválido. Verifique os números digitados.',
      })
    }

    // 2. Validação da tríade contra public.profissionais.
    const { data: candidatos, error: profErr } = await adminClient
      .from('profissionais')
      .select('codigo, nome, email_profissional, cpf, matriculas, status_profissional, ativo')
      .ilike('email_profissional', email)

    if (profErr) {
      return resposta(500, {
        success: false,
        error: 'Falha ao consultar a base de profissionais. Tente novamente.',
      })
    }

    const profissional = (candidatos || []).find((p: any) => {
      const cpfOk = apenasDigitos(p.cpf || '') === cpf
      const listaMatriculas: string[] = Array.isArray(p.matriculas)
        ? p.matriculas.map((m: any) => String(m).trim())
        : String(p.matriculas || '')
            .split(/[,;|\s]+/)
            .filter(Boolean)
      const matriculaOk = listaMatriculas.some((m) => m.toLowerCase() === matricula.toLowerCase())
      return cpfOk && matriculaOk
    })

    if (!profissional) {
      return resposta(404, {
        success: false,
        error:
          'Os dados informados (Matrícula, E-mail e CPF) não correspondem a um profissional cadastrado no módulo Profissional. Verifique os dados e tente novamente.',
      })
    }

    if (profissional.ativo === false) {
      return resposta(404, {
        success: false,
        error: 'Este profissional está inativo no cadastro. Procure a administração do sistema.',
      })
    }

    // 3. Anti-duplicado: checar usuarios_sistema E auth.users ANTES de qualquer envio.
    const { data: usuarioExistente } = await adminClient
      .from('usuarios_sistema')
      .select('id, codigo, perfil, estado')
      .ilike('email', email)
      .maybeSingle()

    if (usuarioExistente) {
      return resposta(409, {
        success: false,
        error:
          `Já existe um usuário cadastrado com este e-mail (${usuarioExistente.codigo}, perfil ${usuarioExistente.perfil}). ` +
          'Utilize a opção "Esqueci minha senha" para recuperar o acesso.',
        codigo_usuario: usuarioExistente.codigo,
      })
    }

    const { data: usersList, error: listUserErr } = await adminClient.auth.admin.listUsers()
    if (listUserErr) {
      return resposta(500, {
        success: false,
        error: 'Falha ao consultar a base de usuários. Tente novamente.',
      })
    }
    const authExistente = (usersList.users || []).find(
      (u: any) => (u.email || '').trim().toLowerCase() === email,
    )
    if (authExistente) {
      return resposta(409, {
        success: false,
        error:
          'Já existe um usuário de acesso com este e-mail. Utilize a opção "Esqueci minha senha" para recuperar o acesso.',
      })
    }

    // 4. Cria o usuário de autenticação (sem senha — definida pelo link recovery).
    const { data: novoAuthUser, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        full_name: profissional.nome || profissional.nome_completo || email,
        origem: 'primeiro_acesso',
      },
    })

    if (createErr || !novoAuthUser?.user?.id) {
      return resposta(500, {
        success: false,
        error: `Não foi possível criar o usuário de acesso: ${createErr?.message || 'erro desconhecido'}`,
      })
    }

    // 5. Registro em usuarios_sistema (perfil Profissional Candidato, código USR-XXXX via trigger).
    const { data: usuarioSistema, error: usrErr } = await adminClient
      .from('usuarios_sistema')
      .insert({
        user_id: novoAuthUser.user.id,
        nome_completo: profissional.nome || profissional.nome_completo || email,
        email,
        perfil: 'Profissional Candidato',
        estado: 'Ativo',
      })
      .select('id, codigo')
      .single()

    if (usrErr || !usuarioSistema?.id) {
      // Rollback do usuário de autenticação para não deixar órfão sem registro.
      try {
        await adminClient.auth.admin.deleteUser(novoAuthUser.user.id)
      } catch (delErr) {
        console.warn('Falha ao reverter usuário de auth após erro em usuarios_sistema:', delErr)
      }
      return resposta(500, {
        success: false,
        error: `Não foi possível registrar o usuário no sistema: ${usrErr?.message || 'erro desconhecido'}`,
      })
    }

    // 6. Permissões: apenas Inscrição para Processo de Movimentação liberada (pode_ver).
    const permissoesRows = MENUS_SISTEMA.map((m) => ({
      usuario_id: usuarioSistema.id,
      menu_key: m.key,
      menu_label: m.label,
      pode_ver: m.key === 'inscricao_movimentacao',
      pode_editar: false,
      suporta_edicao: m.suporta_edicao,
      ordem: m.ordem,
    }))
    const { error: permErr } = await adminClient
      .from('permissoes_usuario')
      .upsert(permissoesRows, { onConflict: 'usuario_id,menu_key' })
    if (permErr) {
      console.warn('Falha ao gravar permissões do Profissional Candidato:', permErr)
    }

    // 7. Link recovery (mesmo mecanismo do reset-password-email).
    const baseAppUrl = getBaseAppUrl(req.headers.get('origin'))
    const { data: linkData, error: linkError } = await adminClient.auth.admin.generateLink({
      type: 'recovery',
      email,
      options: { redirectTo: `${baseAppUrl}/login` },
    })
    if (linkError || !linkData?.properties) {
      return resposta(500, {
        success: false,
        error: `Usuário criado (${usuarioSistema.codigo}), mas houve falha ao gerar o link de definição de senha: ${linkError?.message || 'erro desconhecido'}`,
        codigo_usuario: usuarioSistema.codigo,
      })
    }
    const linkDefinirSenha = buildDirectTokenLink(
      linkData.properties,
      linkData.properties.action_link || '',
      'recovery',
      baseAppUrl,
    )

    // 8. Conta SMTP ativa e envio do e-mail institucional.
    const { data: contasSmtp, error: smtpDbError } = await adminClient.rpc('obter_conta_smtp_ativa')
    if (smtpDbError || !contasSmtp || contasSmtp.length === 0) {
      return resposta(400, {
        success: false,
        error:
          'Usuário criado, mas nenhuma conta de e-mail SMTP ativa foi encontrada. Verifique a conta ativa no módulo Contas de E-mail.',
        codigo_usuario: usuarioSistema.codigo,
      })
    }
    const contaAtiva = Array.isArray(contasSmtp) ? contasSmtp[0] : contasSmtp

    const senderName = contaAtiva.nome_from || 'Sistema de Gestão de Porte de Escolas'
    const fromAddress = `"${senderName}" <${contaAtiva.email_from}>`
    const isSsl = Number(contaAtiva.porta) === 465 || contaAtiva.criptografia === 'SSL'

    const nomeProfissional = profissional.nome || 'profissional'
    const emailSubject = 'Primeiro Acesso - Sistema de Gestão de Porte de Escolas'
    const emailText = [
      'Olá,',
      '',
      `Seu primeiro acesso ao Sistema de Gestão de Porte de Escolas foi liberado.`,
      '',
      `Usuário: ${usuarioSistema.codigo}`,
      `E-mail: ${email}`,
      '',
      'Para cadastrar a sua senha de acesso, clique no botão abaixo:',
      linkDefinirSenha,
      '',
      'Após definir a senha, você poderá acessar o sistema com o seu e-mail e a senha cadastrada.',
      '',
      'Por motivos de segurança, este link possui validade limitada.',
      '',
      'Atenciosamente,',
      senderName,
    ].join('\n')

    const emailHtml = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Primeiro Acesso</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; color: #1e293b;">
        <table width="100%" cellpadding="0" cellspacing="0" style="padding: 32px 16px;">
          <tr>
            <td align="center">
              <table width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; overflow: hidden;" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background-color: #0B2545; padding: 24px 32px; text-align: left;">
                    <h1 style="margin: 0; color: #ffffff; font-size: 18px; font-weight: 700;">
                      Sistema de Gestão de Porte de Escolas
                    </h1>
                    <p style="margin: 4px 0 0 0; color: #94a3b8; font-size: 13px;">
                      Plataforma Administrativa de Gestão Educacional
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 32px;">
                    <h2 style="margin: 0 0 16px 0; color: #0f172a; font-size: 17px; font-weight: 600;">
                      Primeiro Acesso liberado
                    </h2>
                    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                      Olá, <strong>${nomeProfissional}</strong>,
                    </p>
                    <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                      Seu acesso ao sistema foi liberado com o usuário <strong>${usuarioSistema.codigo}</strong>
                      (e-mail <strong>${email}</strong>).
                    </p>
                    <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                      Clique no botão abaixo para <strong>informar a sua senha e a confirmação da senha</strong>
                      e concluir a ativação do seu acesso:
                    </p>
                    <div style="text-align: center; margin: 28px 0;">
                      <a href="${linkDefinirSenha}" style="display: inline-block; background-color: #0B2545; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 28px; border-radius: 6px; box-shadow: 0 2px 4px rgba(11, 37, 69, 0.2);">
                        Definir Minha Senha
                      </a>
                    </div>
                    <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.5; color: #64748b;">
                      Caso o botão acima não funcione, copie e cole o seguinte link em seu navegador:
                    </p>
                    <p style="margin: 0 0 24px 0; font-size: 12px; line-height: 1.4; color: #2563eb; word-break: break-all;">
                      ${linkDefinirSenha}
                    </p>
                    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
                    <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #94a3b8;">
                      Se você não solicitou este acesso, por favor ignore esta mensagem. Por motivos de segurança, este link possui validade limitada.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="background-color: #f1f5f9; padding: 16px 32px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
                    Mensagem automática enviada via <strong>${contaAtiva.descricao}</strong>. Não responda a este e-mail.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `

    let smtpEnviado = false
    let smtpErro = ''
    try {
      const transporter = nodemailer.createTransport({
        host: contaAtiva.host,
        port: Number(contaAtiva.porta) || 587,
        secure: isSsl,
        auth: { user: contaAtiva.usuario_smtp, pass: contaAtiva.senha_smtp },
        tls: { rejectUnauthorized: false },
        connectionTimeout: 10000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      })
      const mailOptions: any = {
        from: fromAddress,
        to: email,
        subject: emailSubject,
        text: emailText,
        html: emailHtml,
      }
      if (contaAtiva.reply_to) mailOptions.replyTo = contaAtiva.reply_to
      await transporter.sendMail(mailOptions)
      smtpEnviado = true
    } catch (smtpErr: any) {
      console.warn('Erro ao enviar e-mail de primeiro acesso via SMTP:', smtpErr)
      smtpErro = smtpErr?.message || String(smtpErr)
    }

    // 9. Auditoria: 'Primeiro Acesso' (validação/envio) e 'Ativação de Usuário'.
    try {
      await adminClient.from('auditoria').insert({
        entidade: 'Usuários',
        acao: 'Primeiro Acesso',
        registro_codigo: usuarioSistema.codigo,
        descricao: smtpEnviado
          ? `Primeiro Acesso solicitado e validado para o profissional ${profissional.codigo} (${nomeProfissional}). Usuário ${usuarioSistema.codigo} criado com perfil Profissional Candidato e e-mail de definição de senha enviado para ${email} via conta ${contaAtiva.codigo} (${contaAtiva.descricao}).`
          : `Primeiro Acesso solicitado e validado para o profissional ${profissional.codigo} (${nomeProfissional}). Usuário ${usuarioSistema.codigo} criado com perfil Profissional Candidato, mas o envio do e-mail para ${email} falhou: ${smtpErro || 'erro desconhecido'}.`,
        usuario_id: novoAuthUser.user.id,
        usuario_nome: nomeProfissional,
        usuario_email: email,
        detalhes: {
          tipo_evento: 'primeiro_acesso',
          profissional_codigo: profissional.codigo,
          matricula_informada: matricula,
          email_destinatario: email,
          codigo_usuario: usuarioSistema.codigo,
          perfil: 'Profissional Candidato',
          conta_smtp: {
            codigo: contaAtiva.codigo,
            descricao: contaAtiva.descricao,
            host: contaAtiva.host,
            porta: contaAtiva.porta,
            email_from: contaAtiva.email_from,
          },
          smtp_enviado: smtpEnviado,
          smtp_erro: smtpEnviado ? null : smtpErro || null,
          timestamp: new Date().toISOString(),
        },
      })

      if (smtpEnviado) {
        await adminClient.from('auditoria').insert({
          entidade: 'Usuários',
          acao: 'Ativação de Usuário',
          registro_codigo: usuarioSistema.codigo,
          descricao: `Usuário ${usuarioSistema.codigo} (${nomeProfissional}, ${email}) criado e ativado com perfil Profissional Candidato via Primeiro Acesso. Definição de senha pendente pelo link de e-mail.`,
          usuario_id: novoAuthUser.user.id,
          usuario_nome: nomeProfissional,
          usuario_email: email,
          detalhes: {
            tipo_evento: 'ativacao_usuario_primeiro_acesso',
            codigo_usuario: usuarioSistema.codigo,
            profissional_codigo: profissional.codigo,
            perfil: 'Profissional Candidato',
            estado: 'Ativo',
            timestamp: new Date().toISOString(),
          },
        })
      }
    } catch (auditErr) {
      console.warn('Falha ao gravar auditoria do primeiro acesso:', auditErr)
    }

    if (!smtpEnviado) {
      return resposta(502, {
        success: false,
        error: `O usuário ${usuarioSistema.codigo} foi criado, mas falhou o envio do e-mail via SMTP (${contaAtiva.host}:${contaAtiva.porta}): ${smtpErro || 'Servidor SMTP não respondeu'}.`,
        codigo_usuario: usuarioSistema.codigo,
      })
    }

    return resposta(200, {
      success: true,
      message: `E-mail de primeiro acesso enviado com sucesso para ${email} através da conta de e-mail ativa (${contaAtiva.descricao}).`,
      codigo_usuario: usuarioSistema.codigo,
      email,
    })
  } catch (err: any) {
    return resposta(500, {
      success: false,
      error: err?.message || 'Erro inesperado ao processar o primeiro acesso.',
    })
  }
})
