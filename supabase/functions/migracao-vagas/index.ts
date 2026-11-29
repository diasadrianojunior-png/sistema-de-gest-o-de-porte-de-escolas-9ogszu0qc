import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

/**
 * Migração de Vagas — grupo Processamento.
 *
 * Processa, com SERVICE ROLE e em uma única operação atômica (uma chamada RPC
 * para a função plpgsql SECURITY DEFINER public.migrar_vagas_ano_letivo):
 * 1. Lê as vagas do Ano Letivo de Origem de TODAS as unidades escolares.
 * 2. Para cada vaga, gera um novo registro — ou EDITA o registro equivalente —
 *    na MESMA unidade escolar no Ano Letivo de Destino.
 * 3. Leva junto os profissionais (profissional_titular_id, profissional_ocupante_id,
 *    nome_ocupante, vínculos N:N em profissional_vagas e distribuição) SOMENTE de
 *    vagas cujo Cargo tem cargos.permite_migracao_profissionais = true; as demais
 *    vagas migram SEM profissionais (status Aberta).
 * 4. Registra a operação na Auditoria (entidade "Vaga", ação "Migração de Vagas",
 *    com as contagens processadas).
 *
 * A validação da permissão do usuário logado (menu 'migracao_vagas', Pode Editar)
 * é feita AQUI no servidor, a partir do JWT recebido — o cliente não decide.
 */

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
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return resposta(500, {
        success: false,
        error: 'Configuração do servidor Supabase incompleta (chaves ausentes).',
      })
    }

    // 1. Autenticação: exige JWT de usuário logado.
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) {
      return resposta(401, {
        success: false,
        error: 'Sessão não encontrada. Faça login novamente.',
      })
    }

    // Cliente "usuário" apenas para validar o token e as permissões do menu.
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser()
    if (userErr || !user) {
      return resposta(401, {
        success: false,
        error: 'Sessão inválida ou expirada. Faça login novamente.',
      })
    }

    // Cliente admin (service role) — usado para todas as operações no banco.
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // 2. Permissão: o usuário logado precisa de 'migracao_vagas' com Pode Editar.
    //    Administrador tem acesso integral; demais perfis consultam permissoes_usuario
    //    (regra do sistema), com fallback para a matriz do perfil em permissoes_perfil.
    let autorizado = false
    const { data: perfilRow } = await adminClient
      .from('usuarios_sistema')
      .select('perfil, estado, nome_completo, email')
      .eq('user_id', user.id)
      .maybeSingle()
    if (!perfilRow || perfilRow.estado !== 'Ativo') {
      return resposta(403, {
        success: false,
        error: 'Usuário sem registro ativo no sistema. Procure o Administrador.',
      })
    }
    if (perfilRow.perfil === 'Administrador') {
      autorizado = true
    } else {
      const { data: permUsu } = await adminClient
        .from('permissoes_usuario')
        .select('pode_editar')
        .eq('usuario_id', perfilRow.id)
        .eq('menu_key', 'migracao_vagas')
        .maybeSingle()
      if (permUsu?.pode_editar) {
        autorizado = true
      } else {
        const { data: permPerfil } = await adminClient
          .from('permissoes_perfil')
          .select('pode_editar')
          .eq('perfil', perfilRow.perfil)
          .eq('menu_key', 'migracao_vagas')
          .maybeSingle()
        autorizado = !!permPerfil?.pode_editar
      }
    }
    if (!autorizado) {
      return resposta(403, {
        success: false,
        error: 'Você não tem permissão para processar a Migração de Vagas (Pode Editar).',
      })
    }

    // 3. Corpo da requisição.
    const body = await req.json().catch(() => ({}) as any)
    const anoOrigem = Number(body?.ano_origem)
    const anoDestino = Number(body?.ano_destino)
    if (!Number.isInteger(anoOrigem) || !Number.isInteger(anoDestino)) {
      return resposta(400, {
        success: false,
        error: 'Informe o Ano Letivo de Origem e o Ano Letivo de Destino.',
      })
    }
    if (anoOrigem === anoDestino) {
      return resposta(400, {
        success: false,
        error: 'O Ano Letivo de Origem deve ser DIFERENTE do Ano Letivo de Destino.',
      })
    }

    // 4. Pré-verificação para respostas amigáveis (origem vazia / destino ocupado),
    //    antes da execução atômica.
    const { count: totalOrigem, error: errOrigem } = await adminClient
      .from('vaga')
      .select('id', { count: 'exact', head: true })
      .eq('ano_letivo', anoOrigem)
    if (errOrigem) {
      return resposta(500, {
        success: false,
        error: 'Falha ao consultar as vagas do ano de origem.',
      })
    }
    if (!totalOrigem) {
      return resposta(200, {
        success: false,
        motivo: 'ORIGEM_SEM_VAGAS',
        error: `O Ano Letivo de Origem (${anoOrigem}) não possui vagas cadastradas. Nada a migrar.`,
      })
    }
    const { count: totalDestino } = await adminClient
      .from('vaga')
      .select('id', { count: 'exact', head: true })
      .eq('ano_letivo', anoDestino)
    const destinoTemVagas = !!totalDestino

    // 5. Execução atômica no servidor (função plpgsql SECURITY DEFINER).
    const { data: resultado, error: rpcErr } = await adminClient.rpc('migrar_vagas_ano_letivo', {
      p_ano_origem: anoOrigem,
      p_ano_destino: anoDestino,
      p_usuario_nome: perfilRow.nome_completo || user.email || 'Sistema',
      p_usuario_email: perfilRow.email || user.email || '',
    })
    if (rpcErr) {
      return resposta(500, {
        success: false,
        error: rpcErr.message || 'Falha ao processar a migração de vagas.',
      })
    }

    return resposta(200, {
      success: true,
      destino_tem_vagas_antes: destinoTemVagas,
      resultado,
    })
  } catch (err: any) {
    return resposta(500, {
      success: false,
      error: err?.message || 'Erro inesperado ao processar a migração de vagas.',
    })
  }
})
