import { supabase } from '@/lib/supabase/client'
import { PermissaoUsuario, SistemaMenuKey } from '@/types/gestao-escolar'
import { registrarAuditoria } from './auditoria'

const db = supabase as any

export interface PermissaoItemForm {
  id?: string
  codigo?: string
  menu_key: SistemaMenuKey
  menu_label: string
  pode_ver: boolean
  pode_editar: boolean
  suporta_edicao: boolean
  ordem: number
}

export const MENUS_SISTEMA_PADRAO: Array<{
  key: SistemaMenuKey
  label: string
  path: string
  suporta_edicao: boolean
  ordem: number
  categoria: string
}> = [
  {
    key: 'painel',
    label: 'Painel de Início',
    path: '/painel',
    suporta_edicao: false,
    ordem: 1,
    categoria: 'Painel de Início',
  },
  {
    key: 'cargos',
    label: 'Cargos',
    path: '/cadastros-apoio/cargos',
    suporta_edicao: true,
    ordem: 2,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'funcoes',
    label: 'Funções',
    path: '/cadastros-apoio/funcoes',
    suporta_edicao: true,
    ordem: 3,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'etapas',
    label: 'Etapas',
    path: '/cadastros-apoio/etapas',
    suporta_edicao: true,
    ordem: 4,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'anos_series',
    label: 'Ano/Série',
    path: '/cadastros-apoio/anos-series',
    suporta_edicao: true,
    ordem: 5,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'genero',
    label: 'Gênero',
    path: '/cadastros-apoio/genero',
    suporta_edicao: true,
    ordem: 5,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'etnia',
    label: 'Etnia',
    path: '/cadastros-apoio/etnia',
    suporta_edicao: true,
    ordem: 5,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'estado_civil',
    label: 'Estado Civil',
    path: '/cadastros-apoio/estado-civil',
    suporta_edicao: true,
    ordem: 5,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'tipos_documento',
    label: 'Tipos de Documento',
    path: '/cadastros-apoio/tipos-documento',
    suporta_edicao: true,
    ordem: 5,
    categoria: 'Cadastros de Apoio',
  },
  {
    key: 'unidades_escolares',
    label: 'Unidades escolares',
    path: '/cadastros-mestres',
    suporta_edicao: true,
    ordem: 6,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'turmas',
    label: 'Turmas',
    path: '/cadastros-mestres/turmas',
    suporta_edicao: true,
    ordem: 7,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'profissionais',
    label: 'Profissionais',
    path: '/cadastros-mestres/profissionais',
    suporta_edicao: true,
    ordem: 8,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'porte_escola',
    label: 'Porte da Escola por Ano Letivo',
    path: '/cadastros-mestres/porte-escola',
    suporta_edicao: true,
    ordem: 9,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'configuracao_rh',
    label: 'Configuração de Vagas por Nível',
    path: '/cadastros-mestres/configuracao-rh',
    suporta_edicao: true,
    ordem: 10,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'vagas',
    label: 'Cadastro de Vagas',
    path: '/cadastros-mestres/vagas',
    suporta_edicao: true,
    ordem: 11,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'gera_lista_vagas_abertas',
    label: 'Gera Lista de Vagas Abertas',
    path: '/cadastros-mestres/gera-lista-vagas-abertas',
    suporta_edicao: true,
    ordem: 11,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'migracao_vagas',
    label: 'Migração de Vagas',
    path: '/processamento/migracao-vagas',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'importacao_profissionais',
    label: 'Importação de Profissionais',
    path: '/processamento/importacao-profissionais',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'importacao_vagas',
    label: 'Importação de Vagas',
    path: '/processamento/importacao-vagas',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Cadastros Mestres',
  },
  {
    key: 'editais_ocupacao_funcoes',
    label: 'Editais de Ocupação de Funções',
    path: '/processamento/editais-ocupacao-funcoes',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Ocupação de Funções',
  },
  {
    key: 'gestao_inscritos_edital',
    label: 'Gestão de Inscritos por Edital',
    path: '/processamento/gestao-inscritos-edital',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Ocupação de Funções',
  },
  {
    key: 'inscricao_ocupacao_funcoes',
    label: 'Inscrição e Manifestação de Interesse na Ocupação de Funções',
    path: '/processamento/inscricao-ocupacao-funcoes',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Ocupação de Funções',
  },
  {
    key: 'distribuicao',
    label: 'Distribuição',
    path: '/cadastros-mestres/distribuicao',
    suporta_edicao: true,
    ordem: 11,
    categoria: 'Distribuição',
  },
  {
    key: 'excedentes_distribuicao',
    label: 'Excedentes da Distribuição',
    path: '/cadastros-mestres/excedentes-distribuicao',
    suporta_edicao: true,
    ordem: 11,
    categoria: 'Distribuição',
  },
  {
    key: 'editais_movimentacao',
    label: 'Editais de Movimentação',
    path: '/cadastros-mestres/editais-movimentacao',
    suporta_edicao: true,
    ordem: 11,
    categoria: 'Movimentação',
  },
  {
    key: 'inscricao_movimentacao',
    label: 'Inscrição para Processo de Movimentação',
    path: '/processamento/inscricao-movimentacao',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Movimentação',
  },
  {
    key: 'manifestacao_interesse',
    label: 'Manifestação de Interesse na Movimentação',
    path: '/processamento/manifestacao-interesse',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Movimentação',
  },
  {
    key: 'usuarios',
    label: 'Usuários',
    path: '/administracao/usuarios',
    suporta_edicao: true,
    ordem: 12,
    categoria: 'Administração do Sistema',
  },
  {
    key: 'contas_email',
    label: 'Contas de Email',
    path: '/administracao/contas-email',
    suporta_edicao: true,
    ordem: 13,
    categoria: 'Administração do Sistema',
  },
  {
    key: 'auditoria',
    label: 'Auditoria',
    path: '/administracao/auditoria',
    suporta_edicao: false,
    ordem: 14,
    categoria: 'Administração do Sistema',
  },
  {
    key: 'limpeza_banco',
    label: 'Rotina de Limpeza do Banco de Dados',
    path: '/administracao/limpeza-banco',
    suporta_edicao: true,
    ordem: 15,
    categoria: 'Administração do Sistema',
  },
  {
    key: 'vinculo_usuario_unidade',
    label: 'Vincula Usuário a Unidade Escolar',
    path: '/administracao/vinculo-usuario-unidade',
    suporta_edicao: true,
    ordem: 15,
    categoria: 'Administração do Sistema',
  },
  {
    key: 'central_ajuda',
    label: 'Central de Ajuda',
    path: '/central-ajuda',
    suporta_edicao: false,
    ordem: 16,
    categoria: 'Central de Ajuda',
  },
]

/**
 * Gera conjunto padrão de permissões para inicializar formulário de novo operador
 */
export const getPermissoesPadraoOperador = (): PermissaoItemForm[] => {
  return [
    {
      menu_key: 'painel',
      menu_label: 'Painel de Início',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: false,
      ordem: 1,
    },
    {
      menu_key: 'cargos',
      menu_label: 'Cargos',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: true,
      ordem: 2,
    },
    {
      menu_key: 'funcoes',
      menu_label: 'Funções',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: true,
      ordem: 3,
    },
    {
      menu_key: 'etapas',
      menu_label: 'Etapas',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 4,
    },
    {
      menu_key: 'anos_series',
      menu_label: 'Ano/Série',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 5,
    },
    {
      menu_key: 'genero',
      menu_label: 'Gênero',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 5,
    },
    {
      menu_key: 'etnia',
      menu_label: 'Etnia',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 5,
    },
    {
      menu_key: 'estado_civil',
      menu_label: 'Estado Civil',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 5,
    },
    {
      menu_key: 'tipos_documento',
      menu_label: 'Tipos de Documento',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 5,
    },
    {
      menu_key: 'unidades_escolares',
      menu_label: 'Unidades escolares',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: true,
      ordem: 6,
    },
    {
      menu_key: 'turmas',
      menu_label: 'Turmas',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 7,
    },
    {
      menu_key: 'profissionais',
      menu_label: 'Profissionais',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 8,
    },
    {
      menu_key: 'porte_escola',
      menu_label: 'Porte da Escola por Ano Letivo',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 9,
    },
    {
      menu_key: 'configuracao_rh',
      menu_label: 'Configuração de Vagas por Nível',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 10,
    },
    {
      menu_key: 'vagas',
      menu_label: 'Cadastro de Vagas',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 11,
    },
    {
      menu_key: 'gera_lista_vagas_abertas',
      menu_label: 'Gera Lista de Vagas Abertas',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 11,
    },
    {
      menu_key: 'excedentes_distribuicao',
      menu_label: 'Excedentes da Distribuição',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 11,
    },
    {
      menu_key: 'distribuicao',
      menu_label: 'Distribuição',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 11,
    },
    {
      menu_key: 'editais_movimentacao',
      menu_label: 'Editais de Movimentação',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 11,
    },
    {
      menu_key: 'inscricao_movimentacao',
      menu_label: 'Inscrição para Processo de Movimentação',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'migracao_vagas',
      menu_label: 'Migração de Vagas',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'manifestacao_interesse',
      menu_label: 'Manifestação de Interesse na Movimentação',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'importacao_profissionais',
      menu_label: 'Importação de Profissionais',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'importacao_vagas',
      menu_label: 'Importação de Vagas',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'editais_ocupacao_funcoes',
      menu_label: 'Editais de Ocupação de Funções',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'inscricao_ocupacao_funcoes',
      menu_label: 'Inscrição e Manifestação de Interesse na Ocupação de Funções',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'gestao_inscritos_edital',
      menu_label: 'Gestão de Inscritos por Edital',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'usuarios',
      menu_label: 'Usuários',
      pode_ver: false,
      pode_editar: false,
      suporta_edicao: true,
      ordem: 12,
    },
    {
      menu_key: 'contas_email',
      menu_label: 'Contas de Email',
      pode_ver: false,
      pode_editar: false,
      suporta_edicao: true,
      ordem: 13,
    },
    {
      menu_key: 'auditoria',
      menu_label: 'Auditoria',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: false,
      ordem: 14,
    },
    {
      menu_key: 'limpeza_banco',
      menu_label: 'Rotina de Limpeza do Banco de Dados',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: true,
      ordem: 15,
    },
    {
      menu_key: 'vinculo_usuario_unidade',
      menu_label: 'Vincula Usuário a Unidade Escolar',
      pode_ver: true,
      pode_editar: true,
      suporta_edicao: true,
      ordem: 15,
    },
    {
      menu_key: 'central_ajuda',
      menu_label: 'Central de Ajuda',
      pode_ver: true,
      pode_editar: false,
      suporta_edicao: false,
      ordem: 16,
    },
  ]
}

/**
 * Gera conjunto padrão de permissões para o perfil "Profissional Candidato":
 * acesso SOMENTE aos módulos de inscrição (Inscrição para Processo de
 * Movimentação, Manifestação de Interesse na Movimentação e Inscrição e
 * Manifestação de Interesse na Ocupação de Funções) com pode_ver=true,
 * com todos os demais menus bloqueados.
 */
const MENUS_PROFISSIONAL_CANDIDATO: SistemaMenuKey[] = [
  'inscricao_movimentacao',
  'manifestacao_interesse',
  'inscricao_ocupacao_funcoes',
]

export const getPermissoesPadraoProfissionalCandidato = (): PermissaoItemForm[] => {
  return getPermissoesPadraoOperador().map((p) => ({
    ...p,
    pode_ver: MENUS_PROFISSIONAL_CANDIDATO.includes(p.menu_key),
    pode_editar: false,
  }))
}

/**
 * Busca todas as permissões cadastradas para determinado usuário
 */
export const getPermissoesUsuario = async (usuarioId: string): Promise<PermissaoUsuario[]> => {
  if (!usuarioId) return []

  const { data, error } = await db
    .from('permissoes_usuario')
    .select('*')
    .eq('usuario_id', usuarioId)
    .order('ordem', { ascending: true })

  if (error) {
    console.error(`Erro ao buscar permissões do usuário ${usuarioId}:`, error)
    throw error
  }

  return (data as PermissaoUsuario[]) || []
}

/**
 * Salva (upsert) as permissões individuais de um operador e registra na Auditoria.
 */
export const salvarPermissoesUsuario = async (
  usuarioId: string,
  usuarioNome: string,
  usuarioEmail: string,
  permissoes: PermissaoItemForm[],
  permissoesAnteriores?: PermissaoUsuario[],
  usuarioCodigo?: string,
  perfilUsuario?: string,
): Promise<PermissaoUsuario[]> => {
  if (!usuarioId) {
    throw new Error('ID do usuário é obrigatório para salvar permissões.')
  }

  // Sanitizar regras: se não pode_ver ou não suporta edição, pode_editar = false
  const rows = permissoes.map((p) => {
    const podeVerFinal = Boolean(p.pode_ver)
    const podeEditarFinal = p.suporta_edicao && podeVerFinal ? Boolean(p.pode_editar) : false

    return {
      usuario_id: usuarioId,
      menu_key: p.menu_key,
      menu_label: p.menu_label,
      pode_ver: podeVerFinal,
      pode_editar: podeEditarFinal,
      suporta_edicao: p.suporta_edicao,
      ordem: p.ordem,
      updated_at: new Date().toISOString(),
    }
  })

  // Upsert com chave de unicidade (usuario_id, menu_key)
  const { data, error } = await db
    .from('permissoes_usuario')
    .upsert(rows, { onConflict: 'usuario_id,menu_key' })
    .select()
    .order('ordem', { ascending: true })

  if (error) {
    console.error('Erro ao salvar permissões do usuário:', error)
    throw error
  }

  const resultados = (data as PermissaoUsuario[]) || []

  // Calcular resumo textual das alterações para o log de auditoria
  const alteracoesDescricao: string[] = []
  if (permissoesAnteriores && permissoesAnteriores.length > 0) {
    const mapaAntigo = new Map(permissoesAnteriores.map((a) => [a.menu_key, a]))
    for (const novo of resultados) {
      const antigo = mapaAntigo.get(novo.menu_key)
      if (antigo) {
        const mudouVer = antigo.pode_ver !== novo.pode_ver
        const mudouEditar = antigo.pode_editar !== novo.pode_editar
        if (mudouVer || mudouEditar) {
          const partes: string[] = []
          if (mudouVer) {
            partes.push(
              `Ver: ${antigo.pode_ver ? 'Sim' : 'Não'} → ${novo.pode_ver ? 'Sim' : 'Não'}`,
            )
          }
          if (mudouEditar) {
            partes.push(
              `Editar: ${antigo.pode_editar ? 'Sim' : 'Não'} → ${novo.pode_editar ? 'Sim' : 'Não'}`,
            )
          }
          alteracoesDescricao.push(`${novo.menu_label} (${partes.join(', ')})`)
        }
      } else {
        alteracoesDescricao.push(`${novo.menu_label} (adicionado)`)
      }
    }
  }

  const textoAuditoria =
    alteracoesDescricao.length > 0
      ? `Configuração de permissões do usuário "${usuarioNome}" (${usuarioEmail}, perfil ${perfilUsuario}). Alterações: ${alteracoesDescricao.join('; ')}.`
      : `Definição inicial de permissões de acesso do usuário "${usuarioNome}" (${usuarioEmail}, perfil ${perfilUsuario}).`

  await registrarAuditoria({
    entidade: 'Permissões',
    acao: permissoesAnteriores && permissoesAnteriores.length > 0 ? 'Edição' : 'Criação',
    registro_codigo: usuarioCodigo || resultados[0]?.codigo || null,
    descricao: textoAuditoria,
    detalhes: {
      usuario_id: usuarioId,
      usuario_nome: usuarioNome,
      usuario_email: usuarioEmail,
      usuario_codigo: usuarioCodigo,
      usuario_perfil: perfilUsuario || null,
      permissoes: resultados.map((r) => ({
        menu_key: r.menu_key,
        menu_label: r.menu_label,
        pode_ver: r.pode_ver,
        pode_editar: r.pode_editar,
      })),
      alteracoes: alteracoesDescricao,
    },
  })

  return resultados
}
