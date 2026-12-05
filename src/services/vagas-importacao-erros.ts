/**
 * Tradução de erros do banco para mensagens amigáveis em português.
 * O erro cru do Postgres (constraint, código SQLSTATE) NUNCA chega à tela:
 * padrões conhecidos viram texto orientado ao usuário; o resto vira fallback
 * genérico e a mensagem original vai só para o console (diagnóstico).
 */

export type ContextoErroBanco = 'gravacao' | 'reversao' | 'previa'

interface PadraoErroBanco {
  teste: RegExp
  mensagem: (prefixo: string) => string
}

const PADROES_ERRO_BANCO: PadraoErroBanco[] = [
  {
    // Campo de exceção não aceito pelo check importacoes_vagas_excecoes_campo_check
    teste: /importacoes_vagas_excecoes_campo_check/i,
    mensagem: (p) =>
      `${p}: uma exceção de importação ficou com campo não reconhecido pelo banco. ` +
      `Tente novamente — se persistir, contate o suporte (erro de integridade nas exceções).`,
  },
  {
    teste: /check constraint/i,
    mensagem: (p) =>
      `${p}: um valor informado não é aceito pelo banco (restrição de integridade). ` +
      `Revise a pré-visualização e tente novamente — se persistir, contate o suporte.`,
  },
  {
    teste: /foreign key|violates foreign/i,
    mensagem: (p) =>
      `${p}: um registro faz referência a um cadastro inexistente (escola, cargo, função ou ` +
      `profissional). Revise as exceções da prévia e tente novamente.`,
  },
  {
    teste: /duplicate key/i,
    mensagem: (p) =>
      `${p}: registro duplicado no banco. Verifique se este arquivo já não foi importado e tente novamente.`,
  },
  {
    teste: /not-null|null value in/i,
    mensagem: (p) =>
      `${p}: há linha sem informação obrigatória. Revise a pré-visualização e tente novamente.`,
  },
  {
    teste: /invalid input value|invalid text representation|invalid enumeration/i,
    mensagem: (p) =>
      `${p}: há um valor inválido para o banco. Revise a pré-visualização e tente novamente.`,
  },
  {
    teste: /permission denied|row-level security/i,
    mensagem: (p) =>
      `${p}: você não tem permissão para esta operação. Solicite acesso ao administrador.`,
  },
  {
    teste: /JWT|expired|invalid claim/i,
    mensagem: (p) => `${p}: sua sessão expirou. Faça login novamente e tente outra vez.`,
  },
  {
    teste: /connection|network|fetch/i,
    mensagem: (p) =>
      `${p}: falha de conexão com o servidor. Verifique sua internet e tente novamente.`,
  },
]

const PREFIXO_POR_CONTEXTO: Record<ContextoErroBanco, string> = {
  gravacao: 'Erro na gravação do lote',
  reversao: 'Erro na reversão do lote',
  previa: 'Erro ao gerar a pré-visualização',
}

const FECHO_POR_CONTEXTO: Record<ContextoErroBanco, string> = {
  gravacao: 'O lote não foi gravado — nada foi salvo parcialmente.',
  reversao: 'A reversão não foi concluída — os dados permanecem como estavam.',
  previa: 'A pré-visualização não foi gerada.',
}

/** Mensagem amigável em português para qualquer erro (banco, RPC ou inesperado). */
export function mensagemErroBanco(erro: unknown, contexto: ContextoErroBanco = 'gravacao'): string {
  const bruto =
    erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : String(erro ?? '')
  if (bruto) console.error(`[importacao-vagas] erro original (${contexto}):`, bruto)

  const prefixo = PREFIXO_POR_CONTEXTO[contexto]
  for (const padrao of PADROES_ERRO_BANCO) {
    if (padrao.teste.test(bruto)) return padrao.mensagem(prefixo)
  }
  return `${prefixo}: falha inesperada no banco de dados. ${FECHO_POR_CONTEXTO[contexto]}`
}
