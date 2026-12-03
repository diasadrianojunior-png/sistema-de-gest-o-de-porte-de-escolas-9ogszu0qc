import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.16'
import { corsHeaders } from '../_shared/cors.ts'

/**
 * Envia o e-mail da inscrição no Processo de Movimentação — de confirmação
 * (inclusão) OU de cancelamento, conforme o campo `acao` do payload.
 *
 * Regras de segurança:
 * - O JWT do usuário logado é OBRIGATÓRIO (Authorization: Bearer <token>) e é
 *   validado pela própria API do Supabase (auth.getUser com o JWT do chamador).
 * - O e-mail é enviado SOMENTE para o endereço do próprio usuário autenticado
 *   (nunca para um e-mail vindo do corpo da requisição).
 * - A conta SMTP é a ativa do módulo Contas de E-mail (public.contas_email,
 *   via RPC obter_conta_smtp_ativa, que decripta a senha com pgcrypto).
 *
 * Além disso, trata a ação `manifestacao` do módulo Manifestação de Interesse
 * na Movimentação:
 * recebe a lista de vagas escolhidas com as respectivas prioridades e monta um
 * e-mail próprio (assunto/corpo distintos).
 *
 * Payload esperado (apenas dados de conteúdo do e-mail, nunca destinatário):
 * { acao: 'confirmacao' | 'cancelamento' | 'manifestacao', identificador,
 *   edital_identificador, numero_edital, ano_letivo, fase,
 *   vagas: [{ vaga_codigo, prioridade }] }  // vagas somente na acao manifestacao
 */

interface VagaManifestacaoEmail {
  vaga_codigo?: string
  unidade_nome?: string | null
  prioridade?: number
}

interface PayloadInscricao {
  acao?: 'confirmacao' | 'cancelamento' | 'manifestacao'
  identificador?: string
  edital_identificador?: string
  numero_edital?: string
  ano_letivo?: string | number
  fase?: string
  vagas?: VagaManifestacaoEmail[]
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const anonKey =
      Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Configuração do servidor Supabase incompleta (chaves ausentes).',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // 1. Autenticação OBRIGATÓRIA: valida o JWT do chamador e identifica o usuário.
    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Sessão não encontrada. Faça login novamente.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser()

    if (userError || !user?.id) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Sessão inválida ou expirada. Faça login novamente.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const destinatario = (user.email || '').trim().toLowerCase()
    if (!destinatario || !destinatario.includes('@')) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'O usuário autenticado não possui e-mail cadastrado.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const body: PayloadInscricao = await req.json().catch(() => ({}))
    const acao: 'confirmacao' | 'cancelamento' | 'manifestacao' =
      body.acao === 'cancelamento'
        ? 'cancelamento'
        : body.acao === 'manifestacao'
          ? 'manifestacao'
          : 'confirmacao'

    // 2. Conta SMTP ativa (senha decriptada pelo RPC, SECURITY DEFINER, só service_role).
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: contasSmtp, error: smtpDbError } = await adminClient.rpc('obter_conta_smtp_ativa')

    if (smtpDbError || !contasSmtp || contasSmtp.length === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error:
            'Nenhuma conta de e-mail SMTP ativa foi encontrada. Verifique a conta de e-mail ativa no módulo Contas de E-mail.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const contaAtiva = Array.isArray(contasSmtp) ? contasSmtp[0] : contasSmtp

    // 3. Monta o e-mail institucional de confirmação.
    const senderName = contaAtiva.nome_from || 'Sistema de Gestão de Porte de Escolas'
    const fromAddress = `"${senderName}" <${contaAtiva.email_from}>`
    const isSsl = Number(contaAtiva.porta) === 465 || contaAtiva.criptografia === 'SSL'

    const inscricaoId = body.identificador || '—'
    const editalIdent = body.edital_identificador || '—'
    const editalNum = body.numero_edital || '—'
    const anoLetivo = body.ano_letivo ? String(body.ano_letivo) : '—'
    const fase = body.fase || '—'

    const ehCancelamento = acao === 'cancelamento'
    const ehManifestacao = acao === 'manifestacao'

    // Vagas escolhidas (somente na ação 'manifestacao'), ordenadas por prioridade.
    const vagasEscolhidas = (body.vagas ?? [])
      .filter((v) => v && (v.vaga_codigo || v.prioridade))
      .sort((a, b) => (a.prioridade ?? 99) - (b.prioridade ?? 99))
      .map((v) => ({
        codigo: v.vaga_codigo || '—',
        unidade: v.unidade_nome || null,
        prioridade: v.prioridade ?? null,
      }))

    const listaVagasText = vagasEscolhidas
      .map(
        (v) => `  ${v.prioridade ?? '?'}º - Vaga ${v.codigo}${v.unidade ? ` (${v.unidade})` : ''}`,
      )
      .join('\n')

    const emailSubject = ehManifestacao
      ? 'Manifestação de Interesse na Movimentação - Processo de Movimentação - Sistema de Gestão de Porte de Escolas'
      : ehCancelamento
        ? 'Cancelamento de Inscrição - Processo de Movimentação - Sistema de Gestão de Porte de Escolas'
        : 'Confirmação de Inscrição - Processo de Movimentação - Sistema de Gestão de Porte de Escolas'

    const emailText = ehManifestacao
      ? [
          'Olá,',
          '',
          'Sua Manifestação de Interesse na Movimentação foi REGISTRADA com sucesso.',
          '',
          `Manifestação: ${inscricaoId}`,
          `Edital: ${editalIdent} (Edital nº ${editalNum}, Ano Letivo ${anoLetivo})`,
          '',
          'Vagas escolhidas (por prioridade):',
          listaVagasText || '  (nenhuma vaga informada)',
          '',
          'Enquanto o período de inscrição deste edital estiver aberto, você poderá',
          'acessar o sistema e ALTERAR suas escolhas ou LIMPÁ-LAS, se quiser.',
          '',
          'Atenciosamente,',
          senderName,
        ].join('\n')
      : ehCancelamento
        ? [
            'Olá,',
            '',
            'Sua inscrição no Processo de Movimentação foi CANCELADA a seu pedido.',
            '',
            `Inscrição cancelada: ${inscricaoId}`,
            `Edital: ${editalIdent} (Edital nº ${editalNum}, Ano Letivo ${anoLetivo})`,
            `Fase: ${fase}`,
            '',
            'Enquanto o período de inscrição deste edital estiver aberto, você poderá',
            'acessar o sistema e se inscrever novamente no mesmo edital, se quiser.',
            '',
            'Atenciosamente,',
            senderName,
          ].join('\n')
        : [
            'Olá,',
            '',
            `Sua inscrição no Processo de Movimentação foi ACEITA E REGISTRADA com sucesso.`,
            '',
            `Inscrição: ${inscricaoId}`,
            `Edital: ${editalIdent} (Edital nº ${editalNum}, Ano Letivo ${anoLetivo})`,
            `Fase: ${fase}`,
            '',
            'Fique atento(a): você pode receber próximos e-mails do sistema com informações',
            'e etapas do processo de movimentação.',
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
        <title>Confirmação de Inscrição</title>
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
                    ${
                      ehManifestacao
                        ? 'Manifestação de interesse na movimentação registrada'
                        : ehCancelamento
                          ? 'Inscrição cancelada'
                          : 'Inscrição aceita e registrada'
                    }
                  </h2>
                   <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                     Olá,
                   </p>
                   <p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                    ${
                      ehManifestacao
                        ? 'Sua <strong>Manifestação de Interesse na Movimentação</strong> no <strong>Processo de Movimentação</strong> foi ' +
                          '<strong>registrada</strong> com sucesso. O número da manifestação é:'
                        : ehCancelamento
                          ? 'Sua inscrição no <strong>Processo de Movimentação</strong> foi ' +
                            '<strong>CANCELADA a seu pedido</strong>. O número da inscrição cancelada é:'
                          : 'Sua inscrição no <strong>Processo de Movimentação</strong> foi ' +
                            '<strong>aceita e registrada</strong> com sucesso. Guarde o número da inscrição:'
                    }
                   </p>
                   <p style="margin: 0 0 20px 0; font-size: 20px; font-weight: 700; color: #0B2545;">
                     ${inscricaoId}
                   </p>
                   <table width="100%" cellpadding="6" cellspacing="0" style="border: 1px solid #e2e8f0; border-radius: 6px; font-size: 13px; color: #334155; margin-bottom: 20px;">
                     <tr><td style="font-weight: 600;">Edital</td><td>${editalIdent} (Edital nº ${editalNum})</td></tr>
                     <tr><td style="font-weight: 600;">Ano Letivo</td><td>${anoLetivo}</td></tr>
                     ${ehManifestacao ? '' : `<tr><td style="font-weight: 600;">Fase</td><td>${fase}</td></tr>`}
                   </table>
                   ${
                     ehManifestacao
                       ? `<p style="margin: 0 0 8px 0; font-size: 14px; font-weight: 600; color: #334155;">Vagas escolhidas (por prioridade):</p>
                   <table width="100%" cellpadding="6" cellspacing="0" style="border: 1px solid #e2e8f0; border-radius: 6px; font-size: 13px; color: #334155; margin-bottom: 20px;">
                     <tr style="background-color: #f1f5f9;"><td style="font-weight: 600;">Prioridade</td><td style="font-weight: 600;">Vaga</td><td style="font-weight: 600;">Unidade</td></tr>
                     ${vagasEscolhidas
                       .map(
                         (v) =>
                           `<tr><td>${v.prioridade ?? '?'}º</td><td>${v.codigo}</td><td>${v.unidade ?? '—'}</td></tr>`,
                       )
                       .join('')}
                   </table>
                   <p style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                    <strong>Enquanto o período de inscrição deste edital estiver aberto</strong>, você poderá
                    acessar o sistema e <strong>alterar</strong> suas escolhas ou <strong>limpá-las</strong>, se quiser.
                   </p>`
                       : `<p style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.6; color: #334155;">
                    ${
                      ehCancelamento
                        ? '<strong>Enquanto o período de inscrição deste edital estiver aberto</strong>, ' +
                          'você poderá acessar o sistema e se inscrever novamente no mesmo edital, se quiser.'
                        : '<strong>Fique atento(a) aos próximos e-mails</strong> que você pode receber do ' +
                          'sistema com informações e etapas do processo de movimentação.'
                    }
                   </p>`
                   }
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

    // 4. Envio via SMTP (nodemailer).
    let smtpEnviado = false
    let smtpErro = ''
    try {
      const transporter = nodemailer.createTransport({
        host: contaAtiva.host,
        port: Number(contaAtiva.porta) || 587,
        secure: isSsl,
        auth: {
          user: contaAtiva.usuario_smtp,
          pass: contaAtiva.senha_smtp,
        },
        tls: {
          rejectUnauthorized: false,
        },
        connectionTimeout: 10000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
      })

      const mailOptions: any = {
        from: fromAddress,
        to: destinatario,
        subject: emailSubject,
        text: emailText,
        html: emailHtml,
      }
      if (contaAtiva.reply_to) {
        mailOptions.replyTo = contaAtiva.reply_to
      }

      await transporter.sendMail(mailOptions)
      smtpEnviado = true
    } catch (smtpErr: any) {
      console.warn('Erro ao enviar e-mail de confirmação via SMTP:', smtpErr)
      smtpErro = smtpErr?.message || String(smtpErr)
    }

    // 5. Auditoria: registra o envio (ou a falha) com o status do SMTP.
    const entidadeAuditoria = ehManifestacao
      ? 'Manifestação de Interesse'
      : 'Inscrição para Processo de Movimentação'
    const acaoAuditoria = ehManifestacao
      ? 'Envio de E-mail de Manifestação'
      : ehCancelamento
        ? 'Envio de E-mail de Cancelamento'
        : 'Envio de E-mail de Confirmação'
    const sujeitoEmail = ehManifestacao ? 'da manifestação' : 'da inscrição'
    try {
      await adminClient.from('auditoria').insert({
        entidade: entidadeAuditoria,
        acao: acaoAuditoria,
        registro_codigo: inscricaoId,
        descricao: smtpEnviado
          ? `E-mail de confirmação ${sujeitoEmail} ${inscricaoId} (edital ${editalIdent}) enviado para ${destinatario} via conta ${contaAtiva.codigo} (${contaAtiva.descricao}).`
          : `Falha ao enviar o e-mail de confirmação ${sujeitoEmail} ${inscricaoId} (edital ${editalIdent}) para ${destinatario} via conta ${contaAtiva.codigo} (${contaAtiva.descricao}): ${smtpErro || 'erro desconhecido'}.`,
        usuario_id: user.id,
        usuario_nome: user.user_metadata?.full_name || user.user_metadata?.name || destinatario,
        usuario_email: destinatario,
        detalhes: {
          tipo_evento: ehManifestacao
            ? 'envio_email_manifestacao'
            : ehCancelamento
              ? 'envio_email_cancelamento_inscricao'
              : 'envio_email_confirmacao_inscricao',
          acao_email: acao,
          inscricao_identificador: inscricaoId,
          edital_identificador: editalIdent,
          numero_edital: editalNum,
          ano_letivo: body.ano_letivo ?? null,
          fase: ehManifestacao ? null : fase,
          vagas_escolhidas: ehManifestacao ? vagasEscolhidas : null,
          email_destinatario: destinatario,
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
    } catch (auditErr) {
      console.warn('Falha ao gravar auditoria do envio de e-mail:', auditErr)
    }

    if (!smtpEnviado) {
      return new Response(
        JSON.stringify({
          success: false,
          error:
            `Falha no envio do e-mail via SMTP (${contaAtiva.host}:${contaAtiva.porta}): ` +
            `${smtpErro || 'Servidor SMTP não respondeu'}. Verifique a conta de e-mail ativa no módulo Contas de E-mail.`,
          conta_utilizada: contaAtiva.descricao,
        }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `E-mail de confirmação enviado com sucesso para ${destinatario} através da conta de e-mail ativa (${contaAtiva.descricao}).`,
        acao: acao,
        email: destinatario,
        conta_smtp: {
          codigo: contaAtiva.codigo,
          descricao: contaAtiva.descricao,
          remetente: contaAtiva.email_from,
        },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error:
          err?.message ||
          (ehManifestacao
            ? 'Erro inesperado ao enviar o e-mail da manifestação.'
            : ehCancelamento
              ? 'Erro inesperado ao enviar o e-mail de cancelamento.'
              : 'Erro inesperado ao enviar o e-mail de confirmação.'),
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
