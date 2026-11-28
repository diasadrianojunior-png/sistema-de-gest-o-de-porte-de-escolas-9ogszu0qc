import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { corsHeaders } from '../_shared/cors.ts'

/**
 * Contorno do bloqueio same_password do GoTrue ("New password should be
 * different from the old password"): o sistema deve permitir que o usuário
 * mantenha a senha atual ao redefini-la.
 *
 * O usuário é identificado EXCLUSIVAMENTE pelo JWT de sessão do chamador
 * (Authorization header) — nunca por e-mail ou id vindo do corpo da
 * requisição — e a validação do token é feita pela própria API do Supabase
 * (auth.getUser), que rejeita tokens inválidos, expirados ou revogados.
 * A troca em si é executada com a service_role key, que nunca chega ao
 * navegador (o código do navegador usa apenas o JWT de sessão).
 */
export async function atualizarSenhaUsuario(
  req: Request,
  body: any,
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<Response> {
  const { createClient } = await import('npm:@supabase/supabase-js@2')

  try {
    const authHeader = req.headers.get('Authorization') || ''

    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Sessão não encontrada. Faça login novamente ou utilize o link do e-mail.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // IMPORTANTE: o corpo JÁ foi lido no handler principal (index.ts) — em Deno o
    // stream do Request só pode ser consumido uma vez, por isso ele é recebido
    // já parseado aqui. Uma segunda leitura de req.json() falharia e a função
    // responderia 400 ("senha deve ter no mínimo 6 caracteres") sem motivo real.
    const novaSenha = typeof body?.nova_senha === 'string' ? body.nova_senha : ''

    if (!novaSenha || novaSenha.length < 6) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'A senha deve ter no mínimo 6 caracteres.',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // Cliente com o JWT do chamador: valida a sessão e identifica o usuário.
    const userClient = createClient(supabaseUrl, serviceRoleKey, {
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
          error: 'Sessão inválida ou expirada. Solicite um novo link de redefinição de senha.',
        }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // Troca efetiva da senha (service_role): mesma operação que o
    // supabase.auth.updateUser faria, sem o bloqueio de senha repetida.
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { error: updateError } = await adminClient.auth.admin.updateUserById(user.id, {
      password: novaSenha,
    })

    if (updateError) {
      return new Response(
        JSON.stringify({
          success: false,
          error: updateError.message || 'Não foi possível atualizar a senha.',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // Auditoria: mesmo padrão do registro de redefinição concluída no Login.tsx.
    try {
      const userEmail = user.email || ''
      await adminClient.from('auditoria').insert({
        entidade: 'Autenticação',
        acao: 'Redefinição de Senha',
        registro_codigo: null,
        descricao: `Redefinição/criação de nova senha concluída com sucesso para o usuário ${userEmail}.`,
        usuario_nome: user.user_metadata?.full_name || 'Usuário',
        usuario_email: userEmail,
        detalhes: {
          email: userEmail,
          timestamp: new Date().toISOString(),
        },
      })
    } catch (auditErr) {
      console.warn('Falha ao auditar redefinição de senha (fallback):', auditErr)
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err?.message || 'Erro inesperado ao atualizar a senha.',
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
}
