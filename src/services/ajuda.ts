/**
 * Fonte única dos textos de ajuda ("Ajuda e Regras") de todos os módulos do sistema.
 * O botão/modal de cada tela e a Central de Ajuda leem o MESMO conteúdo daqui,
 * evitando duplicação de texto entre módulos.
 */
import { SistemaMenuKey } from '@/types/gestao-escolar'

export interface AjudaSecao {
  titulo: string
  itens: string[]
}

export interface AjudaModulo {
  menuKey: SistemaMenuKey
  titulo: string
  categoria: string
  path: string
  resumo: string
  secoes: AjudaSecao[]
}

/** Ordem/categorias espelham o Menu Principal (Painel → Apoio → Mestres → Ocupação de Funções → Distribuição → Movimentação → Administração → Central de Ajuda) */
export const CATEGORIAS_MENU = [
  'Painel de Início',
  'Cadastros de Apoio',
  'Cadastros Mestres',
  'Ocupação de Funções',
  'Distribuição',
  'Movimentação',
  'Administração do Sistema',
  'Central de Ajuda',
] as const

export const AJUDAS_MODULOS: AjudaModulo[] = [
  {
    menuKey: 'painel',
    titulo: 'Painel de Início',
    categoria: 'Painel de Início',
    path: '/painel',
    resumo: 'Visão geral do sistema, com resumo dos cadastros e atalhos para os módulos.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Tela inicial do sistema, apresentada logo após o login.',
          'Exibe resumo das principais informações (unidades escolares, turmas, profissionais e vagas) e atalhos para os módulos.',
        ],
      },
      {
        titulo: 'Comportamento inicial do sistema',
        itens: [
          'Tela inicial: ao abrir/entrar no sistema (login ou acesso direto à raiz), o usuário cai sempre no Painel de Início.',
          'Barra lateral (menu): ao abrir o sistema, a sidebar inicia sempre RECOLHIDA — sem persistência da última posição entre sessões.',
          'Grupos de menu: todos os grupos (Cadastros de Apoio, Cadastros Mestres, Ocupação de Funções, Distribuição, Movimentação e Administração do Sistema) iniciam sempre FECHADOS/recolhidos — nenhum grupo fica expandido por padrão.',
          'Durante a sessão, o operador pode expandir/recolher a sidebar e os grupos à vontade: o estado escolhido vale apenas até fechar/recarregar o sistema.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Tela somente de leitura: nenhuma alteração de dados é feita aqui.',
          'Os atalhos respeitam as permissões do operador: módulos sem "Pode Ver" não são ofertados.',
        ],
      },
    ],
  },
  {
    menuKey: 'cargos',
    titulo: 'Cargos',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/cargos',
    resumo:
      'Cadastro dos cargos da rede municipal, utilizados por Funções, Configuração de RH e Vagas.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter os cargos da rede municipal de ensino (Cadastros de Apoio).',
          'O cargo é utilizado nos vínculos de Função x Cargo, nas linhas da Configuração de Vagas por Nível e no Cadastro de Vagas.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema na gravação (não é digitado).',
          'Nome do cargo: texto obrigatório, único no cadastro.',
          '"Permite Migração de Profissionais deste Cargo": seleção com as opções Sim e Não, que define se os profissionais deste cargo podem migrar para outras unidades/vagas. O padrão para registros novos é "Sim"; registros anteriores ao atributo também aparecem como "Sim".',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Cadastre o cargo antes de utilizá-lo em Funções ou na Configuração de Vagas por Nível.',
          '"Permite Migração de Profissionais deste Cargo" é um atributo informativo de gestão: não altera o comportamento de nenhum outro módulo e é mantido exclusivamente neste cadastro.',
          'Atenção ao excluir: cargos em uso por funções, configurações de RH ou vagas impactam os registros vinculados.',
          'A exclusão pede confirmação ao operador.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar" a tela abre somente para consulta.',
          'Inclusões, alterações e exclusões são registradas na Auditoria — nas edições, o valor anterior e o novo de "Permite Migração de Profissionais deste Cargo" fazem parte do registro.',
        ],
      },
    ],
  },
  {
    menuKey: 'funcoes',
    titulo: 'Funções',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/funcoes',
    resumo: 'Cadastro das funções da rede e dos vínculos entre Função e Cargos.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter as funções da rede municipal e o vínculo de cada função com seus cargos.',
          'As funções alimentam o Cadastro de Profissionais e a Configuração de Vagas por Nível (linhas do tipo FUNCAO).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema.',
          'Nome da função: texto obrigatório.',
          'Vínculo Função x Cargo: seleção dinâmica — apenas os cargos cadastrados no módulo Cargos são ofertados.',
          'Card "Função participa do Processo de Ocupação de Funções" (opcional): define se — e como — a função participa do processo de ocupação de funções. Opções (gravadas como código estável no banco): "Professor de EJA" (EJA); "Professor(a) de Sala de Recursos Multifuncionais" (SRM); "Professor(a) de Classe Especial" (CLASSE_ESPECIAL); "Professor(a) NAEE" (NAEE); "Professor(a) de Apoio Pedagógico" (APOIO_PEDAGOGICO); "Professor(a) Readaptado(a)" (READAPTADO). A opção "— Não participa —" (padrão) grava o campo nulo e não é bloqueada por validação; funções antigas permanecem nulas e carregam sem erro.',
          'Card "Tipo(s) de Documento(s) necessário(s)" (opcional e múltiplo): checklist dos tipos cadastrados no módulo Tipos de Documento (códigos TDO-XXXX) exigidos de quem ocupar a função. O card só fica HABILITADO quando a função participa do Processo de Ocupação de Funções; com "— Não participa —" ele fica desabilitado, com o aviso "Disponível apenas quando a função participa do Processo de Ocupação de Funções". Pode gravar sem marcar nenhum tipo. Se a função voltar a "— Não participa —", os tipos marcados são limpos e os vínculos existentes são apagados ao gravar (a função não guarda documentos sem participar do processo). Na listagem/detalhes, os tipos aparecem com seus códigos TDO-XXXX apenas quando a função participa do processo.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Dependência dinâmica: ao alterar os cargos cadastrados, a lista de opções deste cadastro se atualiza.',
          'Funções em uso por profissionais ou configurações de RH devem ser tratadas com cautela na exclusão.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'etapas',
    titulo: 'Etapas',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/etapas',
    resumo: 'Cadastro das etapas de ensino, base para Ano/Série, Turmas e Configuração de RH.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter as etapas de ensino atendidas pela rede (ex.: Educação Infantil, Ensino Fundamental).',
          'As etapas são filtradas/utilizadas em Ano/Série, Turmas, nas faixas por tipo de atendimento e nas linhas da Configuração de Vagas por Nível.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema.',
          'Descrição da etapa: texto obrigatório.',
          'Organização por ordem de exibição.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Etapas em uso por Ano/Série, Turmas ou Configuração de RH impactam os registros vinculados — verifique antes de excluir.',
          'Os filtros de etapa em outros módulos refletem o que está cadastrado aqui (dependência dinâmica).',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'anos_series',
    titulo: 'Ano/Série',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/anos-series',
    resumo: 'Cadastro dos anos/séries por etapa e ano letivo.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter os anos/séries do sistema, vinculados a uma etapa de ensino e a um ano letivo.',
          'Alimenta o cadastro de Turmas e os filtros de etapa nos demais módulos.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema.',
          'Etapa: seleção dinâmica — apenas as etapas cadastradas no módulo Etapas são ofertadas.',
          'Ano letivo e descrição do ano/série.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Ao mudar a etapa selecionada, a lista de opções compatíveis se atualiza (dependência dinâmica).',
          'Anos/séries vinculados a turmas não devem ser excluídos sem verificação dos vínculos.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'especializacoes',
    titulo: 'Especializações',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/especializacoes',
    resumo:
      'Cadastro das especializações/especialidades dos profissionais, com várias classificações por especialidade.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter as especializações (especialidades) que podem ser vinculadas aos profissionais no Cadastro de Profissionais.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado por gatilho do banco de dados, no padrão ESP-XXXX.',
          'Nome da Especialidade: texto obrigatório e ÚNICO — não são permitidos dois registros com o mesmo nome.',
          'Classificação da Especialidade: SELEÇÃO MÚLTIPLA — uma mesma especialidade pode ter várias classificações ao mesmo tempo. Lista fixa de 5 opções em checkboxes (Graduação, Pós-Graduação, Mestrado, Doutorado e Pós-Doutorado); obrigatório marcar pelo menos uma, validado no formulário, no serviço e no banco de dados.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'A especialização é selecionada no Cadastro de Profissionais, no atributo "Especialidade(s) do Profissional" (relação de muitos para muitos).',
          'Exclusão bloqueada por vínculo: especializações vinculadas a profissionais não podem ser excluídas até que o vínculo seja removido.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria — nas alterações, as classificações antigas e as novas são registradas.',
        ],
      },
    ],
  },
  {
    menuKey: 'genero',
    titulo: 'Gênero',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/genero',
    resumo:
      'Cadastro dos gêneros dos profissionais, com identificação automática no padrão GEN-XXXX.',
    // verificação v0.0.215: entrada completa do módulo Gênero confirmada (objetivo, atributos, regras, permissões)
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter os gêneros que podem ser vinculados aos profissionais no Cadastro de Profissionais.',
          'Valores iniciais do sistema: Masculino (GEN-0001) e Feminino (GEN-0002).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificação: gerada automaticamente pelo sistema na gravação, sequencial no padrão GEN-0001, GEN-0002... — campo somente leitura no formulário (não é digitado).',
          'Nome do Gênero: texto OBRIGATÓRIO — não pode ficar vazio ou só com espaços; validado no formulário e na gravação (o banco também recusa).',
          'Nome único: não são permitidos dois gêneros com o mesmo nome.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O gênero é selecionado no Cadastro de Profissionais (vínculo por profissional).',
          'Exclusão com aviso de vínculo: gêneros em uso por profissionais não podem ser excluídos até que o vínculo seja removido — o sistema informa quantos profissionais estão vinculados.',
          'A exclusão pede confirmação ao operador.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'etnia',
    titulo: 'Etnia',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/etnia',
    resumo:
      'Cadastro das etnias dos profissionais, com identificação automática no padrão ETN-XXXX.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter as etnias que podem ser vinculadas aos profissionais no Cadastro de Profissionais.',
          'Valores iniciais do sistema: Branca (ETN-0001), Preta (ETN-0002), Parda (ETN-0003), Amarela (ETN-0004) e Indígena (ETN-0005).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificação: gerada automaticamente pelo sistema na gravação, sequencial no padrão ETN-0001, ETN-0002... — campo somente leitura no formulário (não é digitado).',
          'Nome da Etnia: texto OBRIGATÓRIO — não pode ficar vazio ou só com espaços; validado no formulário e na gravação (o banco também recusa).',
          'Nome único: não são permitidas duas etnias com o mesmo nome.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'A etnia é selecionada no Cadastro de Profissionais (vínculo por profissional).',
          'Exclusão bloqueada por vínculo: etnias em uso por profissionais não podem ser excluídas até que o vínculo seja removido — o sistema informa quantos profissionais estão vinculados.',
          'A exclusão pede confirmação ao operador.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'estado_civil',
    titulo: 'Estado Civil',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/estado-civil',
    resumo:
      'Cadastro dos estados civis dos profissionais, com identificação automática no padrão ESC-XXXX.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter os estados civis que poderão ser vinculados aos profissionais no Cadastro de Profissionais.',
          'Valores iniciais do sistema: Solteiro(a) (ESC-0001), Casado(a) (ESC-0002), Divorciado(a) (ESC-0003), Viúvo(a) (ESC-0004), Separado(a) (ESC-0005) e União Estável (ESC-0006).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificação: gerada automaticamente pelo sistema na gravação, sequencial no padrão ESC-0001, ESC-0002... — campo somente leitura no formulário (não é digitado).',
          'Nome do Estado Civil: texto OBRIGATÓRIO — não pode ficar vazio ou só com espaços; validado no formulário e na gravação (o banco também recusa).',
          'Nome único: não são permitidos dois estados civis com o mesmo nome (ignora caixa e acentos).',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O estado civil será selecionado no Cadastro de Profissionais (vínculo por profissional — coluna ainda não existente, o serviço já está preparado para ela).',
          'Exclusão bloqueada por vínculo: estados civis em uso por profissionais não podem ser excluídos até que o vínculo seja removido — o sistema informa quantos profissionais estão vinculados.',
          'A exclusão pede confirmação ao operador.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'tipos_documento',
    titulo: 'Tipos de Documento',
    categoria: 'Cadastros de Apoio',
    path: '/cadastros-apoio/tipos-documento',
    resumo:
      'Cadastro dos tipos de documento do sistema, com identificação automática no padrão TDO-XXXX.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter o catálogo de tipos de documento (Cadastros de Apoio) que poderá ser usado como dependência dinâmica por futuros módulos do sistema.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificação: gerada automaticamente pelo sistema na gravação, sequencial no padrão TDO-0001, TDO-0002... — campo somente leitura no formulário (não é digitado).',
          'Nome do Tipo de Documento: texto OBRIGATÓRIO — não pode ficar vazio ou só com espaços; validado no formulário e na gravação (o banco também recusa).',
          'Nome único: não são permitidos dois tipos de documento com o mesmo nome (ignora caixa).',
          'Emprego do Tipo de Documento: campo OPCIONAL, com a única opção "Ocupação de Função" — deixando em "—" o valor fica como não informado. "Ocupação de Função" indica que o tipo de documento se aplica ao processo de Ocupação de Funções.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Por ora nenhum outro cadastro consome o catálogo — futuros módulos poderão usá-lo como dependência dinâmica (o serviço já está preparado para verificação de vínculos).',
          'A exclusão pede confirmação ao operador e é bloqueada se houver vínculos.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria com a identificação TDO-XXXX.',
        ],
      },
    ],
  },
  {
    menuKey: 'unidades_escolares',
    titulo: 'Unidades Escolares',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres',
    resumo: 'Cadastro mestre das unidades escolares da rede, com endereço e localização no mapa.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter o cadastro mestre das unidades escolares: identificação, endereço, localização no mapa, tipo de escola, município/rede e periods de funcionamento.',
          'É a base para Turmas, Profissionais, Porte da Escola, Configuração de Vagas por Nível e Cadastro de Vagas.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema.',
          'Nome, tipo de escola (seleção dinâmica a partir de Tipos de Escola), município/rede e situação.',
          'Seção de Localização da Unidade: endereço com busca de CEP (ViaCEP/BrasilAPI), geocodificação Google Maps e restrição ao município de Cambé/PR.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Somente endereços do município de Cambé são aceitos na localização da unidade.',
          'Unidades em uso por turmas, profissionais ou vagas impactam os registros vinculados.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'turmas',
    titulo: 'Turmas',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres/turmas',
    resumo: 'Cadastro das turmas por unidade escolar, ano letivo e ano/série.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter as turmas de cada unidade escolar por ano letivo.',
          'As turmas alimentam o cálculo de vagas da Configuração de Vagas por Nível (base "por turma").',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema.',
          'Unidade escolar, ano letivo, etapa e ano/série — seleções dinâmicas e encadeadas.',
          'Turno/período e quantidade de alunos.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Ao selecionar a etapa, a lista de anos/séries compatíveis se atualiza (dependência dinâmica).',
          'Turmas em uso na geração de vagas não devem ser excluídas sem verificação.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'profissionais',
    titulo: 'Profissionais',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres/profissionais',
    resumo: 'Cadastro dos profissionais da rede, com classe, especialidades e vínculos de vaga.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter os profissionais da rede municipal, sua unidade escolar, classe e vínculos com vagas.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema (padrão PRO-XXXX).',
          'Nome, unidade escolar (seleção dinâmica), situação (ativo/inativo), data de admissão e data de nascimento.',
          'CPF do Profissional: campo OBRIGATÓRIO e ÚNICO entre os profissionais (índice único no banco), posicionado IMEDIATAMENTE APÓS o Nome do Profissional. Aceita os 11 dígitos com ou sem formatação e é exibido formatado (000.000.000-00) na listagem, no detalhe e na exportação (Excel/CSV). O CPF é validado quanto ao DÍGITO VERIFICADOR (algoritmo oficial módulo 11): os 2 dígitos finais devem conferir com os 9 primeiros, e sequências com todos os dígitos iguais (000.000.000-00, 111.111.111-11 etc.) são rejeitadas. O salvamento é bloqueado com aviso amigável se ficar vazio, se tiver formato inválido, se o dígito verificador não conferir ou se o CPF já pertencer a outro profissional (em edição, o próprio registro não conflita consigo mesmo).',
          'Código do Profissional no SAMA: campo OBRIGATÓRIO e ÚNICO entre os profissionais, posicionado imediatamente após o E-mail do Profissional. O salvamento é bloqueado com aviso amigável se ficar vazio ou se o código já pertencer a outro profissional. Exibido na listagem, no detalhe e na exportação (Excel/CSV).',
          'Card único "Matrícula(s) e Data(s) de Admissão do Profissional": campo OBRIGATÓRIO (ao menos um par), posicionado logo após o Código SAMA, em que cada linha tem a Matrícula e a SUA Data de Admissão. Cada nova matrícula recebe a sua própria data de admissão (botão "Adicionar matrícula"); matrículas repetidas no mesmo profissional não são aceitas, cada matrícula pertence a um único profissional e salvamento sem a data de admissão de alguma matrícula é bloqueado com aviso amigável. Exibidas na listagem, no detalhe e na exportação.',
          'Status do Profissional: campo OBRIGATÓRIO, posicionado logo após as Matrícula(s), com as opções Fixado, PS ou PSS. Aparece como etiqueta na listagem (com filtro próprio "Todos os Status"), no detalhe do profissional e na exportação.',
          'Arquivo(s) Comprobatório(s) de Especialidade(s): card posicionado imediatamente após a Especialidade(s). Aceita vários arquivos (PDF, PNG, JPG ou WEBP, até 10 MB cada) e é OBRIGATÓRIO quando há especialidade selecionada — o salvamento é bloqueado com aviso até anexar ao menos um documento (ex.: Histórico Escolar, Certificado de Conclusão de Curso). Arquivos já salvos podem ser abertos (visualização via link assinado) ou removidos; no detalhe do profissional, os nomes dos arquivos são clicáveis.',
          'Indexação dos comprovantes: o TEXTO de cada PDF anexado é extraído e indexado automaticamente, até o limite de 25 milhões de caracteres por profissional, para permitir filtrar registros por palavras contidas nos arquivos. Imagens (PNG, JPG, WEBP) NÃO são lidas — o sistema não possui OCR — e ficam apenas armazenadas.',
          'E-mail do Profissional: campo OPCIONAL, posicionado imediatamente abaixo do CPF do Profissional. Quando preenchido, o formato do e-mail é validado e o valor DEVE pertencer ao domínio institucional @educa.cambe.pr.gov.br — o salvamento é bloqueado com aviso amigável para e-mails de outros domínios (ex.: @gmail.com). Exibido na listagem, no detalhe do profissional e na exportação (Excel/CSV).',
          'Período de Fixação: campo OBRIGATÓRIO, posicionado logo após o bloco CPF/E-mail/Código SAMA do Profissional, com as opções Manhã, Tarde, Integral ou Noite. Sem o período selecionado, o salvamento é bloqueado com aviso amigável. Exibido na listagem, no detalhe do profissional e na exportação (Excel/CSV).',
          'Número de dias afastado sem remuneração: campo OPCIONAL, numérico, não negativo e somente NÚMEROS INTEIROS (não admite decimais — ponto ou vírgula não são aceitos na digitação), posicionado logo após o Período de Fixação (vazio = sem valor). Valor inválido, negativo ou decimal bloqueia o salvamento com aviso amigável. Exibido na listagem, no detalhe do profissional e na exportação (Excel/CSV).',
          'Classe Profissional: "Antigos na Rede" ou "Novos na Rede".',
          'Classificação no Concurso: texto livre, posicionado logo após a Classe Profissional; obrigatório somente quando a classe for "Novos na Rede" (validação na página e no serviço).',
          'Especialidade(s) do Profissional: relação com o cadastro de Especializações (múltipla seleção).',
          'Card "Inscrição no Processo Seletivo" (último card do formulário, opcional): lista repetível em que cada linha tem o Ano Letivo (combobox padrão 2020–2040, o mesmo usado em Turmas e Etapas) e o seletor "Inscrito no Processo Seletivo" com as opções Sim e Não.',
          'Use "Adicionar Ano Letivo" para incluir uma linha e o ícone de lixeira para removê-la. Cada ano aparece uma única vez: anos já usados em outra linha não são oferecidos no combobox.',
          'O detalhe do profissional exibe as inscrições por ano como etiquetas "Ano XXXX: Sim" ou "Ano XXXX: Não".',
          'Card "Informações Complementares" (opcional, todos os campos podem ficar vazios sem bloquear o salvamento): Gênero, Etnia e Estado Civil são seleções alimentadas pelos cadastros de Gênero, Etnia e Estado Civil (exibem o nome, ordenadas por nome, com "—" para vazio); Fone Residencial, Fone Celular e Fone de Recados são campos de texto livre (formato sugerido "(00) 00000-0000"), gravados exatamente como digitados ou sem valor quando vazios.',
          'Os vínculos de Gênero, Etnia e Estado Civil impedem a exclusão do cadastro de apoio correspondente enquanto houver profissional vinculado (exclusão bloqueada com aviso).',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O vínculo do profissional com a vaga é titular ou não; o tipo de vínculo (CARGO/FUNCAO) é derivado da linha da Configuração de RH que gerou a vaga.',
          'Vínculos do tipo FUNCAO são sempre gravados como não titulares.',
          'Vaga de Cargo: antes de escolher a vaga, o campo "Ocupação (Cargo ocupado na vaga)" é preenchido; o combobox lista somente as vagas da unidade/ano escolhidos do tipo CARGO que estejam disponíveis (titular da vaga vazio OU ocupante vazio) e sejam do mesmo cargo escolhido. Sem candidatas, uma mensagem explicativa substitui o combobox ("Nenhuma vaga de cargo disponível para este cargo nesta unidade/ano").',
          'Vaga de Função: o combobox lista somente as vagas ABERTAS (sem ocupante) das funções que possuem cargos vinculados no Cadastro de Funções (tabela funcao_cargos).',
          'Vaga já ocupada por outro profissional: ao selecioná-la, o sistema alerta e, ao salvar, exige confirmação explícita de substituição do ocupante (registrada na Auditoria).',
          'Exclusão de profissional vinculado a vagas: antes de excluir, o sistema detecta se o profissional é titular e/ou ocupante de vagas e exibe uma confirmação amigável listando cada vaga e o papel (Titular, Ocupante ou Titular e Ocupante) — nunca o erro bruto de banco de dados. Ao confirmar "Remover Vínculos e Excluir", os vínculos são zerados (titular e/ou ocupante, nome do ocupante limpo), a vaga volta ao status Aberta pela regra de consistência ocupante/status, a liberação é registrada na Auditoria (vaga, papel, valores antigos → novos) e o profissional é excluído. Cancelar não altera nada; profissional sem vínculos é excluído normalmente.',
          'A classe pode ser calculada automaticamente a partir da Data de Admissão da PRIMEIRA matrícula informada (calcularClasseProfissional) — a mesma data gravada no campo data_admissao do profissional.',
          'E-mail do Profissional é opcional; quando informado, o formato é validado, o valor deve pertencer ao domínio institucional @educa.cambe.pr.gov.br e é registrado na auditoria (valores antigos → novos) em inclusões e alterações.',
          'Período de Fixação (obrigatório) e Número de dias afastado sem remuneração (opcional) seguem as regras de obrigatoriedade e validação descritas em Atributos e são registrados na Auditoria (valores antigos → novos) em inclusões e alterações.',
          'CPF do Profissional (obrigatório, único e validado quanto ao dígito verificador), Código SAMA, Matrícula(s) e Data(s) de Admissão, Status do Profissional e Arquivo(s) Comprobatório(s) seguem as regras de obrigatoriedade e unicidade descritas em Atributos e são registrados na Auditoria (valores antigos → novos de cada par matrícula+data) em inclusões e alterações.',
          'Busca nos comprovantes: na listagem, o filtro "Buscar nos Arquivos Comprobatórios" pesquisa palavras contidas no texto indexado dos PDFs e limita a lista aos profissionais correspondentes (o texto é normalizado sem acentos). Com o campo vazio, o comportamento da listagem é o padrão.',
          'Auditoria da indexação: ao subir um comprovante o sistema registra o evento "indexado"; ao substituir (remover um salvo e subir outro no mesmo salvamento), "substituído"; ao remover um salvo, "removido" — sempre com o nome/código do profissional e a quantidade de caracteres indexados. Ao excluir o profissional, todos os comprovantes são desindexados com o nome/código dele.',
          'Inscrições no Processo Seletivo: o mesmo Ano Letivo não pode se repetir no mesmo profissional; ao salvar, as inscrições anteriores são substituídas pelas informadas no formulário.',
          'Salvar o profissional sem nenhuma linha de inscrição é permitido.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'porte_escola',
    titulo: 'Porte da Escola por Ano Letivo',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres/porte-escola',
    resumo:
      'Classificação do porte (nível) de cada unidade por ano letivo, com sugestão calculada.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Registrar, para cada unidade escolar e ano letivo, a quantidade de alunos e o nível de porte (faixa) da escola.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema (padrão PRT-XXXX).',
          'Unidade escolar e ano letivo (seleções dinâmicas).',
          'Quantidade de alunos, nível/faixa do porte e justificativa de mudança.',
          'Nível sugerido: calculado pelo sistema a partir da configuração de vagas vigente (faixas por tipo de atendimento), podendo ser aceito ou ajustado manualmente com justificativa.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O mesmo par unidade + ano letivo não pode ser cadastrado em duplicidade.',
          'A faixa do nível é formatada a partir das faixas de alunos configuradas por tipo de atendimento.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Inclusões, alterações e exclusões são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'configuracao_rh',
    titulo: 'Configuração de Vagas por Nível',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres/configuracao-rh',
    resumo: 'Configuração dos níveis (faixas de alunos), linhas de função/cargo e vagas por nível.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Definir, por ano letivo e tipo de atendimento, os níveis de porte (faixas de quantidade de alunos) e as linhas de geração de vagas.',
        ],
      },
      {
        titulo: 'Atributos e estrutura',
        itens: [
          'Cabeçalho da configuração: tipo de atendimento, ano letivo, status (RASCUNHO, VIGENTE ou ARQUIVADO) e observação.',
          'Níveis: código do nível, ordem, faixa de alunos (mínimo e máximo) e observação — validação de contiguidade entre faixas.',
          'Linhas: tipo FUNCAO ou CARGO, base de cálculo (por escola, por período, por turma ou por turma/etapa), filtro de etapas, quantidade e modalidade (FIXO/ITINERANTE).',
          'Linhas do tipo CARGO admitem múltiplos cargos vinculados, inclusive com condição especial (readaptado compatível com laudo / autorização SEMED).',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Cálculo e prévia da geração executados em memória antes da gravação (validarContiguidadeNiveis / calcularVagasPorNivel).',
          'Somente uma configuração VIGENTE por tipo de atendimento/ano é considerada na geração de vagas.',
          'Duplicação de configuração disponível para facilitar novos anos letivos.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Pode Ver / Pode Editar pela matriz de permissões.',
          'Criação, alteração de status, duplicação e exclusão são registradas na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'vagas',
    titulo: 'Cadastro de Vagas',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres/vagas',
    resumo:
      'Geração e gestão das vagas por unidade escolar e ano letivo no novo modelo de 9 atributos.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Gerar, consultar e gerenciar as vagas das unidades escolares por ano letivo, mantendo a integridade referencial estrita com os cadastros de Cargos, Funções, Unidades Escolares e Profissionais.',
        ],
      },
      {
        titulo: 'Modelo de Atributos da Vaga',
        itens: [
          '"Identificação": gerada automaticamente pelo sistema em padrão sequencial (ex.: VAG-0001 ou VAGP-0001), somente leitura e preservada na edição.',
          '"Ano Letivo": obrigatório, selecionado pelo combobox padrão do sistema (2020 a 2040).',
          '"Unidade Escolar": obrigatória, vinculada diretamente ao Cadastro de Unidades Escolares.',
          'Pergunta se a vaga é de "Cargo" ou "Função": dependência dinâmica estrita que define qual cadastro será vinculado.',
          '"Cargo da Vaga" / "Função da Vaga": obrigatórios conforme a escolha anterior — ao selecionar "Cargo", solicita o Cargo vinculado ao Cadastro de Cargos; ao selecionar "Função", solicita a Função vinculada ao Cadastro de Funções. A troca limpa o campo anterior para evitar vínculos inválidos.',
          '"Período": obrigatório, com as opções "Geral / Sem Período", "Manhã", "Tarde", "Integral" e "Noite".',
          '"Modalidade": obrigatória, com as opções "Fixo" e "Itinerante" (para itinerante, permite informar a quantidade de dias na semana).',
          '"Status da Vaga do Ocupante": opcional, com as opções "Aberta" e "Preenchida" (reflete coerência direta com a presença de profissional ocupante).',
          '"Profissional Titular": opcional, vinculado ao Cadastro de Profissionais.',
          '"Profissional Ocupante": opcional, vinculado ao Cadastro de Profissionais, podendo ser o mesmo profissional o titular e o ocupante da mesma vaga.',
          '"Turma": opcional, vinculado ao módulo de Turmas; o combobox lista somente as turmas da Unidade Escolar selecionada no formulário e a seleção é limpa quando a Unidade Escolar ou o Ano Letivo mudam.',
          'Atributo "Vaga Excedente": "Não" quando a vaga é gerada automaticamente pelo sistema; "Sim" quando inserida manualmente pelo operador.',
        ],
      },
      {
        titulo: 'Regra de Consistência entre Profissional Ocupante e Status da Vaga',
        itens: [
          'A vaga, quando ocupada (com Profissional Ocupante), deve ter o status "Preenchida"; quando desocupada (sem Profissional Ocupante), deve permanecer como "Aberta".',
          'Ao salvar uma vaga com o status incompatível com o ocupante (ocupante preenchido com status "Aberta", ou vaga sem ocupante com status "Preenchida"), o sistema emite um alerta explicando a regra e NÃO grava a vaga — o usuário deve corrigir o status antes de salvar.',
          'Nada é gravado silenciosamente em desacordo com o que o formulário informa: o que a tela mostra como salvo está registrado no banco.',
          'A mesma regra é aplicada aos vínculos de vaga feitos pelo Cadastro de Profissionais: vaga ocupada gravada como "Preenchida" e vínculo removido gravado como "Aberta".',
        ],
      },
      {
        titulo: 'Modalidades de Geração de Vagas',
        itens: [
          '1. Geração Simples: calculada automaticamente a partir da Configuração de Vagas por Nível vigente para o tipo de atendimento da unidade e ano letivo, considerando o porte (quantidade de alunos) e turmas cadastradas. Apresenta modal de prévia com resumo antes da gravação definitiva. Preserva integralmente vagas já ocupadas e transforma excedentes em status EXCEDENTE, sem perda de dados.',
          '2. Geração por "Migração de Ano Letivo": copia as vagas de um ano letivo de origem para o ano letivo de destino. O operador escolhe o ano de origem por combobox e visualiza o resumo detalhado das vagas antes de confirmar. Copia também o Profissional Titular e o Profissional Ocupante da origem: vaga com ocupante nasce com status PREENCHIDA (e nome do ocupante preenchido); vaga sem ocupante nasce ABERTA. A migração nunca apaga nem duplica vagas existentes no destino e mantém a numeração sequencial das vagas.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Ao abrir a tela, o filtro de Unidade Escolar inicia SEMPRE com a opção "Todas as Unidades Escolares" e a listagem apresenta as vagas de todas as unidades do ano letivo — nenhuma unidade é pré-selecionada automaticamente (nem a última acessada).',
          'Dependência dinâmica estrita: formulário exibe somente o seletor correspondente (Cargo ou Função) e limpa a seleção incompatível para impedir vínculos cruzados.',
          'Dependência dinâmica do atributo "Turma": o seletor carrega somente as turmas da Unidade Escolar (e do Ano Letivo) escolhidos no formulário.',
          'O mesmo profissional pode figurar simultaneamente como titular e ocupante da vaga.',
          'Vagas manuais são identificadas automaticamente como excedentes (Vaga Excedente: Sim).',
          'Preservação e compatibilidade total de registros legados do sistema.',
          'Exportação completa dos dados para planilha Excel (formato CSV UTF-8) e relatório em PDF para impressão.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar", a tela abre em modo somente consulta.',
          'Todas as inclusões manuais, alterações, exclusões, gerações automáticas e migrações de ano letivo registram auditoria detalhada com usuário responsável, data/hora e valores anteriores e posteriores.',
        ],
      },
    ],
  },
  {
    menuKey: 'gera_lista_vagas_abertas',
    titulo: 'Gera Lista de Vagas Abertas',
    categoria: 'Cadastros Mestres',
    path: '/cadastros-mestres/gera-lista-vagas-abertas',
    resumo:
      'Gera a lista de vagas abertas de um Ano Letivo para apoiar a gestão de porte das unidades escolares.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Gerar a lista de vagas abertas de um Ano Letivo, reunindo em um único relatório todas as vagas cadastradas, para subsidiar a gestão de porte das unidades escolares.',
          'Módulo somente de consulta: não cria, altera ou exclui vagas — apenas lista as vagas já registradas no Cadastro de Vagas.',
        ],
      },
      {
        titulo: 'Como gerar a lista',
        itens: [
          'Selecione o "Ano Letivo" no combobox padrão do sistema (anos de 2020 a 2040).',
          'Clique em "Gerar Lista": o sistema consulta as vagas do ano selecionado e exibe o resultado em tabela, com paginação.',
          'A lista pode ser refeita quantas vezes necessário, trocando o Ano Letivo e gerando novamente.',
        ],
      },
      {
        titulo: 'Colunas da lista',
        itens: [
          '"Ano Letivo": ano ao qual a vaga pertence.',
          '"Unidade Escolar": nome da unidade à qual a vaga está vinculada.',
          '"Cargo": mostra o cargo da vaga quando o tipo de vínculo é "Cargo", ou a função quando o tipo de vínculo é "Função", conforme o tipo de vínculo da vaga.',
          '"Período": Geral / Sem Período, Manhã, Tarde, Integral ou Noite.',
          '"Modalidade": Fixo ou Itinerante.',
          '"Vaga de Titular" e "Vaga de Ocupação": flags calculadas (ver regras abaixo).',
        ],
      },
      {
        titulo: 'Regras das flags',
        itens: [
          '"Vaga de Titular" = Sim quando o atributo "Profissional Titular" da vaga está vazio (a vaga não possui titular); caso contrário, Não.',
          '"Vaga de Ocupação" = Sim quando o "Profissional Ocupante" está vazio E o "Status da Vaga do Ocupante" está "Aberta"; caso contrário, Não.',
        ],
      },
      {
        titulo: 'Exportação e auditoria',
        itens: [
          'A lista gerada pode ser exportada para planilha Excel (formato CSV UTF-8) e para relatório em PDF, no mesmo padrão dos demais módulos.',
          'Cada geração de lista é registrada na Auditoria (entidade VAGA, ação Consulta), com o Ano Letivo e a quantidade de vagas listadas.',
        ],
      },
      {
        titulo: 'Permissões',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar), como último item do grupo Cadastros Mestres.',
        ],
      },
    ],
  },
  {
    menuKey: 'excedentes_distribuicao',
    titulo: 'Excedentes da Distribuição',
    categoria: 'Distribuição',
    path: '/cadastros-mestres/excedentes-distribuicao',
    resumo:
      'Cadastro dos excedentes da distribuição por Ano Letivo e Profissional (identificador EXC-XXXX automático).',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Registrar os excedentes da distribuição, vinculando um Profissional a um Ano Letivo.',
          'Cada Profissional pode figurar uma única vez em cada Ano Letivo (chave: Ano Letivo + Profissional).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema na gravação (padrão EXC-0001, EXC-0002, ...), não é digitado nem editável.',
          'Ano Letivo: obrigatório, selecionado no combobox padrão do sistema (anos de 2020 a 2040), o mesmo padrão das demais telas.',
          'Profissional: obrigatório, vinculado ao módulo de Profissionais — o seletor lista apenas profissionais ativos.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O mesmo par Ano Letivo + Profissional não pode ser cadastrado em duplicidade: a tentativa é bloqueada com mensagem amigável na tela.',
          'Exclusão sempre com confirmação ao operador; a listagem é atualizada após excluir.',
          'O seletor de Profissional depende do Cadastro de Profissionais: somente profissionais ativos são ofertados.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar" a tela abre somente para consulta.',
          'Inclusões, alterações e exclusões são registradas na Auditoria, com os valores anteriores e novos (Ano Letivo e Profissional) e quem/quando.',
        ],
      },
    ],
  },
  {
    menuKey: 'distribuicao',
    titulo: 'Distribuição',
    categoria: 'Distribuição',
    path: '/cadastros-mestres/distribuicao',
    resumo:
      'Distribuição de Profissionais por Vaga e Ano Letivo (identificador DIS-XXXX automático), com regra de compatibilidade por Modalidade da vaga.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Distribuir Profissionais para as Vagas do Cadastro de Vagas, por Ano Letivo.',
          'Cada Vaga recebe uma única Distribuição em cada Ano Letivo (chave: Ano Letivo + Vaga).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema na gravação (padrão DIS-0001, DIS-0002, ...), não é digitado nem editável.',
          'Ano Letivo: obrigatório, selecionado no combobox padrão do sistema (o mesmo padrão das demais telas).',
          'Vaga: obrigatória, vinculada ao módulo Cadastro de Vagas — o seletor lista apenas as vagas do Ano Letivo selecionado (e das unidades permitidas ao operador).',
          'Em todos os lugares onde a Vaga é apresentada (seletor do formulário, listagem e detalhe), o sistema exibe a Unidade Escolar da vaga e, quando a vaga tiver o atributo Turma preenchido, também a Turma (ex.: "VAG-0001 · EMEI Pequenos Passos · Turma 101-A").',
          'Profissional: obrigatório, vinculado ao módulo Profissionais — o seletor lista apenas profissionais ativos.',
        ],
      },
      {
        titulo: 'Regra de compatibilidade (Modalidade)',
        itens: [
          'Vaga com Modalidade "Itinerante": aceita qualquer Profissional.',
          'Vaga com Modalidade "Fixo": aceita o Profissional cujas unidades vinculadas incluem a Unidade Escolar da vaga — são consideradas TODAS as unidades vinculadas a ele no módulo Profissionais (a Unidade Escolar principal do cadastro e as unidades das vagas a que ele está vinculado). O profissional pode, portanto, estar vinculado a várias unidades.',
          'Salvar uma combinação incompatível é bloqueado com mensagem amigável na tela, antes de gravar: o bloqueio ocorre apenas quando nenhuma das unidades do Profissional corresponde à unidade da vaga.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O seletor de Vagas depende do Ano Letivo: ao mudar o ano, a vaga selecionada é limpa e a lista se atualiza (dependências dinâmicas entre cadastros).',
          'O mesmo par Ano Letivo + Vaga não pode ser cadastrado em duplicidade: a tentativa é bloqueada com mensagem amigável na tela.',
          'Restrição por vínculo (módulo Vincula Usuário a Unidade Escolar): no seletor de Vagas e na listagem aparecem apenas as vagas das unidades permitidas ao operador; salvar para vaga de unidade fora do vínculo é bloqueado. Administrador e operador sem vínculo veem tudo.',
          'Exclusão sempre com confirmação ao operador; a listagem é atualizada após excluir.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar" a tela abre somente para consulta.',
          'Inclusões, alterações e exclusões são registradas na Auditoria, com os valores anteriores e novos (Ano Letivo, Vaga com Unidade Escolar e Turma quando preenchida, e Profissional) e quem/quando.',
        ],
      },
    ],
  },
  {
    menuKey: 'editais_movimentacao',
    titulo: 'Editais de Movimentação',
    categoria: 'Movimentação',
    path: '/cadastros-mestres/editais-movimentacao',
    resumo:
      'Cadastro dos Editais de Movimentação por Ano Letivo (identificador EDI-XXXX automático), com período de inscrição para Educação Especial e Geral, múltiplos Cargos e Arquivo Oficial em PDF indexado.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Cadastrar os editais de movimentação da rede, por Ano Letivo, com os períodos de inscrição (Educação Especial e Geral), os cargos contemplados e o arquivo oficial do edital.',
          'Um mesmo edital pode contemplar vários Cargos (vínculo N:N com o módulo de Cargos).',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema na gravação (padrão EDI-0001, EDI-0002, ...), não é digitado nem editável.',
          'Ano Letivo: obrigatório, selecionado no combobox padrão do sistema (o mesmo padrão das demais telas).',
          'Número do Edital: obrigatório, digitado livremente pelo operador.',
          'Inscrição para Educação Especial: Data de Início e Data de Término obrigatórias; o término nunca pode ser menor que o início.',
          'Inscrição Geral: Data de Início e Data de Término obrigatórias; o término nunca pode ser menor que o início.',
          'Regra entre os períodos: a Data de Início da Inscrição Geral deve ser SEMPRE posterior à Data de Término da Inscrição para Educação Especial — nem mesmo o mesmo dia é permitido (valores iguais são bloqueados com mensagem explicativa).',
          'Cargo(s) do Edital: obrigatório, seleção MÚLTIPLA vinculada ao módulo de Cargos — um edital pode ter vários cargos.',
          'Arquivo do Edital Oficial: aceita somente PDF, enviado para o armazenamento do sistema; o conteúdo do texto é indexado para pesquisa (até 25.000.000 de caracteres).',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Validação dupla (tela e serviço) com segunda barreira no banco (trigger): os dois pares de datas bloqueiam término menor que o início, com mensagem amigável, antes de gravar.',
          'Regra estrita entre os períodos: o Início da Inscrição Geral precisa ser um dia posterior (ou mais) ao Término da Inscrição para Educação Especial — datas iguais são rejeitadas na tela, no serviço e no banco, antes de gravar.',
          'Arquivo oficial: se o envio do PDF falhar, o edital NÃO fica salvo pela metade — o erro é mostrado ao operador e nada é gravado sem o arquivo (ou a gravação é revertida).',
          'O seletor de Cargos depende do módulo Cargos: são ofertados os cargos cadastrados.',
          'Quando o PDF não possui texto extraível, o arquivo fica marcado como "indexado sem leitor" e pode ser baixado normalmente.',
          'Exclusão sempre com confirmação ao operador; a listagem é atualizada após excluir.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar" a tela abre somente para consulta.',
          'Inclusões, alterações e exclusões são registradas na Auditoria, com os valores anteriores e novos (Ano Letivo, Número do Edital, datas e cargos) e quem/quando.',
        ],
      },
    ],
  },
  {
    menuKey: 'inscricao_movimentacao',
    titulo: 'Inscrição para Processo de Movimentação',
    categoria: 'Movimentação',
    path: '/processamento/inscricao-movimentacao',
    resumo:
      'Inscrição do próprio usuário logado em Editais de Movimentação com inscrições abertas (Educação Especial ou Geral) que contemplam o CARGO do candidato (lista "Cargo(s) do Edital"), com concordância com os termos do edital, confirmação na tela, possibilidade de CANCELAMENTO da própria inscrição enquanto o período estiver aberto e SINCRONIZAÇÃO automática do atributo "Inscrição no Processo Seletivo" no módulo Profissional.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Permitir que o usuário logado se inscreva em um Processo de Movimentação, escolhendo entre os editais com inscrições abertas que contemplam o CARGO do candidato.',
          'A confirmação é feita na própria tela, com o número da inscrição (padrão INS-XXXX) e envio automático de e-mail de confirmação para o e-mail cadastrado do usuário (conta SMTP ativa do módulo Contas de E-mail).',
        ],
      },
      {
        titulo: 'Como se inscrever',
        itens: [
          'Escolha o edital: a lista mostra SOMENTE os editais abertos na data de hoje (sistema) que incluem o Cargo do candidato na lista "Cargo(s) do Edital" — um edital pode aceitar vários cargos; o candidato só vê os que incluem o dele.',
          'Cada edital é apresentado com a fase aberta no momento (Inscrição — Educação Especial ou Inscrição Geral) e o ano letivo.',
          'Ao escolher o edital, o sistema apresenta um LINK para abrir o arquivo PDF oficial do edital; abra-o e leia-o antes de confirmar.',
          'O arquivo abre em outra aba do navegador: ao voltar para a aba do sistema, a tela PERMANECE no passo 2, com o edital selecionado e o campo de concordância — não é preciso escolher o edital novamente.',
          'Marque a opção "Concordo com os termos do edital" — o botão Confirmar Inscrição só fica habilitado após marcar a concordância.',
          'Ao confirmar, a inscrição é gravada com identificador INS-XXXX, exibida na tela imediatamente e registrada na Auditoria; em seguida o sistema VOLTA ao passo 1, permitindo escolher outro edital para uma nova inscrição.',
          'Após confirmar, o edital já inscrito continua na lista com a marcação "✓ Você já está inscrito neste edital.".',
          'Ao confirmar, o atributo "Inscrição no Processo Seletivo" do Profissional correspondente é MARCADO como SIM para o Ano Letivo do edital (veja a seção "Sincronização com o módulo Profissional" abaixo).',
          'Enquanto o período de inscrição estiver aberto, o edital já inscrito oferece o botão "Cancelar Inscrição" (veja a seção "Cancelar a própria inscrição" abaixo).',
        ],
      },
      {
        titulo: 'Cancelar a própria inscrição',
        itens: [
          'No passo 1, editais em que o usuário JÁ ESTÁ inscrito (marcação "✓ Você já está inscrito neste edital (INS-XXXX)") mostram o botão "Cancelar Inscrição".',
          'O cancelamento só é possível enquanto o período de inscrição do edital estiver ABERTO (hoje dentro do período de Educação Especial ou do de Inscrição Geral): a lista do passo 1 só mostra editais abertos, portanto editais fora do período não oferecem o botão.',
          'No passo 2 (leitura do edital e concordância), se o usuário JÁ ESTIVER inscrito no edital selecionado, o aviso "Você já está inscrito neste edital" também oferece o botão "Cancelar Inscrição" — e o botão Confirmar Inscrição fica desabilitado enquanto a inscrição existir.',
          'Ao clicar, um diálogo de confirmação explica que a inscrição INS-XXXX será cancelada e que, se quiser, o usuário poderá se inscrever novamente no mesmo edital enquanto o período estiver aberto. Use "Manter inscrição" para desistir ou "Cancelar Inscrição" para confirmar.',
          'Ao confirmar, a inscrição do PRÓPRIO usuário é excluída (a exclusão é sempre filtrada pelo usuário logado — nunca afeta inscrição de outra pessoa) e o cancelamento é registrado na Auditoria (entidade "Inscrição para Processo de Movimentação", ação Cancelamento), citando o número INS-XXXX e o edital.',
          'Após cancelar, o edital volta a aparecer como "não inscrito" na lista (sem a marcação ✓) e pode ser inscrito novamente imediatamente, gerando um NOVO número INS-XXXX, enquanto o período estiver aberto.',
          'Ao cancelar, o sistema envia um E-MAIL DE CANCELAMENTO para o e-mail cadastrado do usuário logado (conta SMTP ativa do módulo Contas de E-mail), informando o número da inscrição cancelada, o edital e a fase.',
          'Ao cancelar, o atributo "Inscrição no Processo Seletivo" do Profissional correspondente é RETIRADO (volta a NÃO) para o Ano Letivo do edital (veja a seção "Sincronização com o módulo Profissional" abaixo).',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Um usuário só pode se inscrever UMA vez em cada edital (bloqueio no banco, com mensagem amigável na tela); para trocar a inscrição, cancele a atual e inscreva-se de novo.',
          'A fase de inscrição é revalidada no momento de salvar: se o período encerrou enquanto a tela estava aberta, a inscrição é recusada.',
          'Os editais disponíveis vêm do módulo Editais de Movimentação (grupo Movimentação); um edital sem período aberto hoje não aparece na lista.',
          'O Cargo do candidato é identificado pelo vínculo do e-mail do usuário logado com o e-mail do Profissional e o cargo registrado em seu vínculo de vaga (profissional_vagas) — o MESMO mecanismo da Manifestação de Interesse na Movimentação.',
          'O candidato SÓ VÊ e SÓ PODE SE INSCREVER em editais que contenham o cargo dele na lista "Cargo(s) do Edital" (tabela auxiliar do Edital). Candidato sem cargo identificado ou sem edital compatível vê o aviso "Nenhum edital aberto para o seu cargo".',
          'A compatibilidade de cargo é validada NO SERVIDOR no momento de salvar (RPC inscrever_em_edital): mesmo contornando a tela, uma inscrição em edital que não contempla o cargo do candidato é RECUSADA, com mensagem amigável e registro na Auditoria.',
          'A restrição é SOMENTE pelo cargo do edital — NÃO há filtro por Período nesta inscrição (o critério cargo + período é exclusivo da Manifestação de Interesse na Movimentação).',
          'A inscrição fica na listagem "Minhas inscrições" da própria tela, com edital, fase e data.',
        ],
      },
      {
        titulo: 'Sincronização com o módulo Profissional',
        itens: [
          'O cadastro de Profissionais possui o atributo "Inscrição no Processo Seletivo" por Ano Letivo (card "Inscrições no Processo Seletivo" no formulário do Profissional).',
          'Ao CONFIRMAR uma inscrição, o sistema marca esse atributo como SIM no Profissional correspondente ao usuário logado, para o Ano Letivo do edital — a marcação passa a aparecer no módulo Profissional.',
          'Ao CANCELAR a inscrição, o atributo volta a NÃO no Profissional correspondente, para o mesmo Ano Letivo do edital.',
          'O Profissional correspondente é localizado pelo E-MAIL cadastrado do usuário logado (autenticação e/ou usuários do sistema) contra o e-mail do profissional — o MESMO vínculo usado no Primeiro Acesso (matrícula + e-mail + CPF).',
          'Se nenhum Profissional corresponder ao usuário logado, a inscrição e o cancelamento funcionam normalmente e um AVISO é registrado na Auditoria; nenhum atributo é alterado.',
          'A atualização do atributo é feita no servidor (RPC de sincronização), e o resultado — atualização feita ou aviso — é sempre registrado na Auditoria nas duas situações (confirmação e cancelamento).',
          'Se o Profissional também for editado manualmente no módulo Profissional, o valor salvo lá prevalece: a sincronização acontece apenas no momento da confirmação e do cancelamento da inscrição.',
        ],
      },
      {
        titulo: 'E-mails de confirmação e cancelamento',
        itens: [
          'O CANCELAMENTO da inscrição também dispara e-mail, de forma ASSÍNCRONA: o cancelamento nunca é bloqueado nem desfeito por falha no envio — se o e-mail não puder ser entregue, a tela mostra um aviso amigável pedindo para verificar a conta de e-mail ativa no módulo Contas de E-mail.',
          'Ao confirmar a inscrição, o sistema envia um e-mail para o e-mail cadastrado do usuário logado, informando que a inscrição foi aceita e registrada e pedindo que fique atento aos próximos e-mails do sistema.',
          'O envio usa a conta SMTP ATIVA do módulo Contas de E-mail (Administração do Sistema).',
          'Se o envio falhar — inclusive se não houver conta ativa configurada — a inscrição permanece SALVA e a tela mostra um aviso claro pedindo para verificar a conta de e-mail ativa no módulo Contas de E-mail.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar), no grupo Movimentação do Menu Principal.',
          'Cada inscrição confirmada é registrada na Auditoria (entidade "Inscrição para Processo de Movimentação", ação Criação), com edital, fase e concordância com os termos.',
          'O cancelamento da própria inscrição também é registrado na Auditoria (entidade "Inscrição para Processo de Movimentação", ação Cancelamento), com o número INS-XXXX, o edital e a fase.',
          'Uma inscrição RECUSADA por cargo incompatível (ou por falta de cargo identificável no candidato) é registrada na Auditoria com a ação "Recusa de Inscrição", citando o edital, o motivo e a mensagem exibida ao candidato.',
          'A atualização do atributo "Inscrição no Processo Seletivo" no Profissional também é registrada na Auditoria (entidade "Profissionais", ação Edição, com o código PRO-XXXX do profissional, o Ano Letivo e o valor novo — SIM na confirmação, NÃO no cancelamento).',
          'Se nenhum Profissional corresponder ao usuário logado, um aviso é registrado na Auditoria (entidade "Inscrição para Processo de Movimentação", ação Edição) e a inscrição/cancelamento segue normalmente.',
          'O envio do e-mail de confirmação também é registrado na Auditoria (entidade "Inscrição para Processo de Movimentação", ação "Envio de E-mail de Confirmação"), com o status do envio (sucesso ou falha, com o motivo).',
          'O envio do e-mail de cancelamento segue o mesmo padrão, registrado na Auditoria com a ação "Envio de E-mail de Cancelamento" (sucesso ou falha, com o motivo).',
        ],
      },
    ],
  },
  {
    menuKey: 'editais_ocupacao_funcoes',
    titulo: 'Editais de Ocupação de Funções',
    categoria: 'Ocupação de Funções',
    path: '/processamento/editais-ocupacao-funcoes',
    resumo:
      'Cadastro dos editais de inscrição para ocupação de funções: número gerado automaticamente (padrão EDT-XXXX), título, datas de início e término das inscrições, situação derivada das datas (Agendado / Inscrições Abertas / Encerrado) e vínculo do edital com as funções do catálogo que participam do Processo de Ocupação de Funções e poderão ser escolhidas pelo candidato.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Criar e manter os editais usados pelo módulo "Inscrição e Manifestação de Interesse na Ocupação de Funções": só existe inscrição em edital cadastrado aqui e com inscrições abertas.',
          'Cada edital define o período de inscrição e a lista de funções que o candidato pode escolher — somente funções do catálogo que PARTICIPAM do Processo de Ocupação de Funções.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Número do edital: gerado automaticamente pelo sistema na gravação (padrão EDT-0001), não é digitado.',
          'Título do edital: texto obrigatório, exibido ao candidato na tela de inscrição.',
          'Relativo a qual Ano Letivo: campo OBRIGATÓRIO, logo após o título do edital. Combo com os anos de 2020 a 2040; ao criar um edital ele vem preenchido com o ano corrente (alterável) e, na edição, vem marcado com o ano gravado. Salvar sem o Ano Letivo é bloqueado com o aviso "Informe o Ano Letivo do edital". O valor fica na coluna "Ano Letivo" da listagem e entra na descrição dos registros de Auditoria (ex.: "Ano Letivo: 2026").',
          'Início das inscrições e Término das inscrições: datas obrigatórias que definem o período de inscrição.',
          'Situação: derivada automaticamente das datas e da data de hoje — Agendado (antes do início), Inscrições Abertas (dentro do período) e Encerrado (após o término).',
          'Funções vinculadas: lista de funções do catálogo (Cadastros de Apoio) que poderão ser escolhidas na inscrição; ao menos uma deve ser vinculada. A lista oferece SOMENTE as funções que têm o atributo "Processo de Ocupação de Funções" preenchido — cada rótulo traz o processo entre parênteses (ex.: "PROF. NAEE — Professor(a) NAEE").',
          'Se o edital já tiver vinculada uma função que depois deixou de participar (atributo vazio no cadastro de Funções), ela continua exibida e mantida no vínculo ao salvar, sinalizada como "fora do processo", mas não é oferecida como nova opção.',
          'Se nenhuma função do catálogo tiver o atributo preenchido, o campo exibe o aviso "Nenhuma função participa do Processo de Ocupação — preencha o atributo no cadastro de Funções".',
        ],
      },
      {
        titulo: 'Como usar',
        itens: [
          'Clique em "Novo Edital", informe o título, o Ano Letivo (obrigatório, entre 2020 e 2040), as datas de início e término das inscrições e marque as funções vinculadas; o número EDT-XXXX é gerado automaticamente.',
          'Para alterar o edital ou as funções vinculadas, use "Editar" — é possível adicionar e remover funções da lista, e as alterações são gravadas com auditoria.',
          'Para excluir, use "Excluir" e confirme no diálogo — a ação não pode ser desfeita; prefira restringir o período se quiser apenas impedir novas inscrições.',
          'Acompanhe o badge de situação na listagem (Agendado / Inscrições Abertas / Encerrado) para saber em que ponto do período o edital está.',
          'Para habilitar uma função como opção do edital, abra o cadastro de Funções (Cadastros de Apoio) e preencha o card "Função participa do Processo de Ocupação de Funções" — a função aparece na lista do edital no próximo carregamento da tela (dependência dinâmica, sem lista fixa em código).',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Na inscrição, o candidato vê SOMENTE editais com inscrições abertas (data de hoje dentro do período) e só pode escolher funções vinculadas ao edital selecionado.',
          'Um edital sem funções vinculadas não oferece opções ao candidato — vincule funções antes de abrir o período.',
          'As funções do campo "Funções vinculadas" vêm do catálogo de Funções (Cadastros de Apoio) e são filtradas dinamicamente: só entram as com "Processo de Ocupação de Funções" preenchido; o filtro vale apenas para a escolha de novas funções no formulário — funções já vinculadas continuam sendo exibidas na listagem e na inscrição do candidato.',
          'A situação do edital é apenas derivada: não existe campo de situação para digitar; mudar as datas muda a situação.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar" a tela abre somente para consulta.',
          'Criações, alterações e exclusões de editais são registradas na Auditoria (entidade "Edital de Ocupação de Função"), com autor e data/hora, o código do registro (EDT-XXXX via registro_codigo) e a descrição com o nome do edital; o filtro de funções participantes não altera o que é gravado.',
        ],
      },
    ],
  },
  {
    menuKey: 'inscricao_ocupacao_funcoes',
    titulo: 'Inscrição e Manifestação de Interesse na Ocupação de Funções',
    categoria: 'Ocupação de Funções',
    path: '/processamento/inscricao-ocupacao-funcoes',
    resumo:
      'Inscrição do próprio usuário logado em editais de ocupação de funções com inscrições abertas (módulo Editais de Ocupação de Funções), começando pela ETAPA 1 OBRIGATÓRIA "Atualização dos Meus Dados" (dados próprios e da vaga ocupada no ano letivo anterior ao do edital), seguida da escolha das funções vinculadas ao edital, do bloco "Programas da Educação Especial" (nota da Ficha de Avaliação, faltas injustificadas, Pós em EJA e multi-seleção de processos seletivos) e dos anexos obrigatórios conforme os processos selecionados e o regime de adaptação.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Permitir que o candidato se inscreva e manifeste interesse na ocupação de funções, escolhendo entre os editais com inscrições abertas.',
          'A inscrição é gravada com identificador automático (padrão INS-XXXX), fica listada em "Minhas inscrições" e pode ser CANCELADA pelo próprio usuário enquanto estiver ATIVA.',
        ],
      },
      {
        titulo: 'Etapa 1 — Atualização dos Meus Dados (obrigatória)',
        itens: [
          'PRIMEIRO passo do fluxo, antes da manifestação de interesse: o candidato confirma/atualiza os SEUS PRÓPRIOS dados referentes ao ano letivo ANTERIOR ao do edital selecionado (ano do edital − 1).',
          'Cobre dois registros: o cadastro de Profissional (dados pessoais, contatos, matrícula/admissão, status e classificação no concurso) e a VAGA que ele ocupou nesse ano letivo (unidade escolar, função/cargo, período e turma).',
          'Se o candidato ainda não tem registro de Profissional com o e-mail da conta logada, ele é CRIADO na hora da gravação; se a vaga ocupada no ano ainda não existe, também é criada, com o próprio candidato como ocupante.',
          'Se o Profissional e a vaga do ano já existem, os registros EXISTENTES são atualizados — nada é duplicado.',
          'O candidato vê e grava SOMENTE os próprios dados, localizados pelo e-mail da conta logada: nenhuma listagem de outros profissionais é acessível neste fluxo, e a gravação é recusada se o e-mail não corresponder à conta autenticada.',
          'O avanço para a escolha de funções e o restante da inscrição é BLOQUEADO até a etapa ser gravada com sucesso.',
        ],
      },
      {
        titulo: 'Como se inscrever',
        itens: [
          'Escolha o edital: a lista mostra SOMENTE editais com inscrições abertas (definidas no módulo Editais de Ocupação de Funções), com número EDT-XXXX, título e data final. O edital selecionado define o ano letivo da Etapa 1 (ano do edital − 1): sem edital selecionado, a etapa não pode ser gravada.',
          'Selecione as funções entre as VINCULADAS ao edital escolhido: ao trocar de edital, funções que não pertencem ao novo edital são removidas automaticamente da seleção.',
          'No bloco "Programas da Educação Especial", informe a Nota da Ficha de Avaliação de Desempenho e o Número de Faltas Injustificadas no Ano em Curso (opcionais).',
          'Indique se tem (ou não) Pós-Graduação em EJA; respondendo "Sim", informe a carga horária da Pós (mínimo 360 horas) e a instituição credenciada no MEC.',
          'Marque os Processos Seletivos desejados (multi-seleção): Sala de Recursos Multifuncionais, Classe Especial, NAEE e Apoio Pedagógico.',
          'Revise os anexos obrigatórios exibidos para a sua combinação de processos, anexe os arquivos (PDF, JPG ou PNG) e clique em "Gravar Inscrição".',
          'A inscrição gravada aparece em "Minhas inscrições" com o número INS-XXXX, o edital, as funções, os processos e a quantidade de anexos.',
        ],
      },
      {
        titulo: 'Anexos obrigatórios',
        itens: [
          'Apoio Pedagógico: exige o Certificado de Curso de Formação Continuada em Educação Especial.',
          'Qualquer um dos três Programas da Educação Especial (Sala de Recursos Multifuncionais, Classe Especial ou NAEE): exige o Certificado de Conclusão da Pós-Graduação Lato Sensu em Educação de Jovens e Adultos, com carga horária mínima de 360 horas e instituição credenciada no MEC, e o Histórico Escolar da Pós-Graduação Lato Sensu em Educação de Jovens e Adultos.',
          'Mais de um processo selecionado: TODOS os documentos exigidos por cada processo selecionado são obrigatórios (os requisitos se somam).',
          'Regime de adaptação ("Participo pelo regime de adaptação" marcado): exige Laudo Médico e Inspeção Médica, OBRIGATÓRIOS, exibidos em bloco próprio da tela.',
          'A gravação é BLOQUEADA sem um anexo obrigatório, com mensagem clara dizendo qual documento falta.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Só existe inscrição em edital do módulo Editais de Ocupação de Funções com inscrições abertas; um edital sem período aberto não aparece na lista.',
          'Só é possível escolher funções vinculadas ao edital selecionado — a validação bloqueia funções de outro edital.',
          'Para os processos da Educação Especial (Sala de Recursos Multifuncionais, Classe Especial ou NAEE) é obrigatório declarar Pós-Graduação em EJA = "Sim", com carga horária mínima de 360 horas e instituição credenciada no MEC informadas.',
          'A nota da ficha deve ser numérica e o número de faltas, inteiro não negativo, quando informados.',
          'Existe UMA inscrição por usuário em cada edital (upsert): gravar de novo no mesmo edital atualiza a inscrição existente.',
        ],
      },
      {
        titulo: 'Cancelar a própria inscrição',
        itens: [
          'Em "Minhas inscrições", inscrições ATIVAS do próprio usuário logado oferecem o botão "Cancelar".',
          'Ao cancelar, o status da inscrição muda para CANCELADA e a operação é registrada na Auditoria com o número INS-XXXX.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar): sem "Pode Editar" a tela abre somente para consulta e não permite registrar inscrições.',
          'Cada inscrição gravada e cada cancelamento são registrados na Auditoria (entidade "Inscrição Ocupação de Função"), com autor e data/hora.',
          'A gravação da Etapa 1 (Atualização dos Meus Dados) é registrada na Auditoria como autoatendimento do candidato (entidade "Inscrição Ocupação de Função"), com o código do registro afetado — PRO-XXXX do Profissional e o código VAGP-XXXX da vaga — indicando se cada registro foi criado ou atualizado.',
          'Os anexos são enviados ao bucket privado "inscricoes-ocupacao-funcoes" do Supabase Storage e registrados em tabela própria, um arquivo por tipo de documento.',
        ],
      },
    ],
  },
  {
    menuKey: 'gestao_inscritos_edital',
    titulo: 'Gestão de Inscritos por Edital',
    categoria: 'Ocupação de Funções',
    path: '/processamento/gestao-inscritos-edital',
    resumo:
      'Módulo para Operadores e Administradores visualizarem as inscrições de TODOS os candidatos do módulo "Inscrição e Manifestação de Interesse na Ocupação de Funções", editarem os dados declarados pelo candidato e excluírem inscrições de forma LÓGICA (status EXCLUIDA), sempre com justificativa obrigatória registrada na Auditoria.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Dar ao Operador/Administrador visão consolidada de todas as inscrições (INS-XXXX) de todos os candidatos, por edital.',
          'Permitir corrigir/complementar os dados declarados na inscrição e excluir inscrições indevidas sem apagar o registro do banco (exclusão lógica).',
        ],
      },
      {
        titulo: 'Como usar',
        itens: [
          'Use o filtro por edital (número EDT-XXXX + título) e a busca por nome ou e-mail do candidato para localizar a inscrição.',
          'Clique em "Editar" para abrir o formulário: nota da ficha de avaliação, faltas injustificadas, Pós-Graduação em EJA (carga horária e instituição), regime de adaptação, funções escolhidas e processos seletivos.',
          'A edição NÃO exige reenvio de anexos: os anexos existentes aparecem somente para leitura, com link para visualizar.',
          'Clique em "Excluir" para abrir o diálogo de exclusão: a justificativa é OBRIGATÓRIA — sem ela a gravação é bloqueada com mensagem clara.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O módulo NÃO cria inscrições: o identificador INS-XXXX nasce na tela do candidato e aqui só é editado ou excluído.',
          'Na exclusão lógica o status vira EXCLUIDA e a justificativa fica gravada na própria inscrição; a inscrição some da listagem padrão (use o filtro "Mostrar excluídas" para vê-la).',
          'As funções oferecidas na edição são somente as vinculadas ao edital da inscrição (dependência dinâmica com o módulo Editais de Ocupação de Funções).',
          'A inscrição excluída/editada continua visível e gerenciável pelo próprio candidato na tela dele (não é apagada).',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar) para Operadores e Administradores; o Profissional Candidato NÃO tem este menu.',
          'Toda edição e toda exclusão são registradas na Auditoria (entidade "Gestão de Inscritos por Edital"), com dados antes/depois e a justificativa da exclusão no detalhe do registro.',
        ],
      },
    ],
  },
  {
    menuKey: 'migracao_vagas',
    titulo: 'Migração de Vagas',
    categoria: 'Cadastros Mestres',
    path: '/processamento/migracao-vagas',
    resumo:
      'Rotina que copia todas as Vagas de cada Unidade Escolar do Ano Letivo de Origem para o Ano Letivo de Destino, gerando novos registros ou EDITANDO os já existentes na mesma unidade, e leva junto os Profissionais vinculados somente dos Cargos com "Permite Migração de Profissionais deste Cargo" = Sim.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Preparar o Ano Letivo de Destino a partir do Ano Letivo de Origem: todas as vagas de cada unidade escolar do ano de origem passam a existir no ano de destino, na MESMA unidade.',
          'Se o Ano de Destino ainda não tem a vaga equivalente, um NOVO registro é gerado; se já tem, o registro existente é EDITADO durante a migração (nada é duplicado).',
        ],
      },
      {
        titulo: 'Como usar',
        itens: [
          'Escolha o Ano Letivo de Origem e o Ano Letivo de Destino (o ano de destino deve ser DIFERENTE do de origem).',
          'Ao escolher o Ano de Origem, o sistema conta as vagas cadastradas: se o ano de origem NÃO possui vagas, um alerta amarelo é exibido e a migração não deve ser processada.',
          'Se o Ano de Destino JÁ possui vagas, um aviso informativo (não-bloqueante) é exibido: os registros equivalentes serão EDITADOS durante a migração.',
          'Clique em "Processar a Migração" e confirme no diálogo: o processamento é atômico no servidor — ou migra tudo, ou nada.',
        ],
      },
      {
        titulo: 'Profissionais vinculados às vagas',
        itens: [
          'Os Profissionais vinculados a cada vaga (titular, ocupante, nome do ocupante, vínculos e distribuição) migram SOMENTE quando o Cargo da vaga tem a opção "Permite Migração de Profissionais deste Cargo" = Sim (configurada no módulo Cargos).',
          'Vagas de cargos sem essa permissão migram SEM profissionais e ficam com status Aberta no Ano de Destino.',
          'A configuração "Permite Migração de Profissionais deste Cargo" fica no módulo Cargos (Cadastros de Apoio).',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar), no grupo Cadastros Mestres do Menu Principal; a validação da permissão é refeita no servidor antes de processar.',
          'Cada migração processada é registrada na Auditoria (entidade "Migração de Vagas"), com as contagens do processamento (vagas criadas, editadas, com e sem profissionais) e quem/quando.',
        ],
      },
    ],
  },
  {
    menuKey: 'manifestacao_interesse',
    titulo: 'Manifestação de Interesse na Movimentação',
    categoria: 'Movimentação',
    path: '/processamento/manifestacao-interesse',
    resumo:
      'Permite que o Profissional Candidato inscrito num Edital de Movimentação manifeste interesse em até 3 vagas ABERTAS do seu cargo, definindo a prioridade de cada escolha (1, 2 ou 3) durante o período aberto de inscrições do edital.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Registrar, de forma declaratória, quais vagas abertas do próprio cargo interessam ao Profissional Candidato, com prioridade 1 (maior interesse), 2 e 3.',
          'A manifestação é individual (usuário + edital) e identificada pelo código automático MAN-XXXX gerado pelo sistema.',
        ],
      },
      {
        titulo: 'Elegibilidade',
        itens: [
          'Só aparecem como elegíveis os editais em que o usuário logado está INSCRITO no módulo Inscrição para Processo de Movimentação (vínculo pelo e-mail do usuário).',
          'Além de estar inscrito, o usuário só acessa o módulo quando a data do sistema está DENTRO do período de inscrição: Data de Início/Término da Inscrição para Educação Especial OU Data de Início/Término da Inscrição Geral.',
          'Se nenhum edital estiver elegível (sem inscrição ou fora do período), a tela mostra um aviso amigável e nenhuma manifestação pode ser criada.',
        ],
      },
      {
        titulo: 'Regras da manifestação',
        itens: [
          'Podem ser escolhidas SOMENTE vagas com status ABERTA (tabela Vagas) do MESMO cargo do Profissional vinculado ao usuário (vínculo por e-mail).',
          'Máximo de 3 vagas por manifestação, cada uma com prioridade 1, 2 ou 3, sem repetir prioridade entre as escolhas.',
          'O botão "Confirmar Manifestação" só habilita com pelo menos uma escolha priorizada.',
          'Durante o período aberto do edital é possível ALTERAR as escolhas: trocar uma vaga por outra, retirar uma ou retirar todas ("Limpar escolhas").',
          'Ao confirmar, o sistema envia um e-mail para o usuário com as vagas escolhidas e a prioridade de cada uma, usando a conta SMTP ativa do módulo Contas de E-mail.',
          'Criação, edição e remoção da manifestação são registradas na Auditoria (entidade "Manifestação de Interesse"), com o código MAN-XXXX, o edital e as vagas/prioridades envolvidas.',
        ],
      },
    ],
  },
  {
    menuKey: 'importacao_profissionais',
    titulo: 'Importação de Profissionais',
    categoria: 'Cadastros Mestres',
    path: '/processamento/importacao-profissionais',
    resumo:
      'Importação do arquivo XLSX de Profissionais da CAME: leitura e normalização da planilha, PRÉ-VISUALIZAÇÃO obrigatória com contagens antes de gravar, gravação server-side que ATUALIZA profissionais existentes por e-mail sem duplicar, atribuição de até 3 especialidades (pós-graduação) como formações, lista de exceções para revisão e REVERSÃO completa do lote importado.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Cadastrar/atualizar profissionais em lote a partir do arquivo oficial da CAME (aba Profissionais), sem digitação manual.',
          'Profissionais já existentes são ATUALIZADOS pelo e-mail — o vínculo nunca é duplicado e o código SAMA original é preservado.',
          'Novos profissionais recebem código SAMA temporário (IMP-XXXX) como marcador reversível do lote de importação.',
        ],
      },
      {
        titulo: 'Como usar',
        itens: [
          'Selecione o arquivo XLSX exportado da CAME (aba de Profissionais).',
          'O sistema lê e normaliza a planilha e apresenta a PRÉ-VISUALIZAÇÃO OBRIGATÓRIA: total de linhas válidas, profissionais a importar/atualizar, com especialidade atribuída, fora da educação e em exceção.',
          'Revise as contagens e a lista de exceções ANTES de gravar — nada é gravado no banco enquanto a pré-visualização não for confirmada.',
          'Clique em "Confirmar Importação" para gravar: a gravação é feita NO SERVIDOR (RPC importar_profissionais_lote), com registro de auditoria e identificador do lote (IMP-XXXX).',
          'Após gravar, use "Reverter Importação" para desfazer o lote: profissionais criados pela importação são excluídos e os atualizados voltam ao estado anterior.',
        ],
      },
      {
        titulo: 'Especialidades (pós-graduação)',
        itens: [
          'As colunas ESPECIALIDADE_1/2/3 da planilha são convertidas em FORMAÇÕES de pós-graduação do profissional, até 3 por profissional.',
          'A especialidade só é atribuída quando reconhecida; títulos fora da área de educação ficam classificados como "fora da educação" e entram na lista de exceções.',
          'Células inválidas ou ilegíveis não bloqueiam a importação: a linha é importada sem a especialidade e a célula vai para a lista de exceções.',
        ],
      },
      {
        titulo: 'Informações Complementares (seis colunas)',
        itens: [
          'A planilha pode trazer seis colunas de Informações Complementares: GENERO, ETNIA, ESTADO_CIVIL, FONE_RESIDENCIAL, FONE_CELULAR e FONE_RECADO (aceita também FONE_RECADOS).',
          'Os cabeçalhos casam com a mesma tolerância dos demais campos (acentos, espaços, hífens, pontos e maiúsculas/minúsculas são ignorados, inclusive por "contém").',
          'GENERO, ETNIA e ESTADO_CIVIL casam com os catálogos de Gênero, Etnia e Estado Civil, ignorando acentos e caixa; a pré-visualização sinaliza em âmbar cada valor fora do catálogo e a coluna "Só catálogo não encontrado" filtra essas linhas.',
          'Sem marcar a opção "Criar valores de catálogo não encontrados", as linhas com valor fora do catálogo gravam o campo vazio (NULL). Com a opção marcada, o valor é criado NO CATÁLOGO correspondente (Gênero, Etnia ou Estado Civil) e vinculado ao profissional — a criação é registrada na Auditoria.',
          'FONE_RECADO é gravado no campo "Fone de Recados" do cadastro de Profissionais. Os três telefones passam pela mesma normalização do cadastro manual (só dígitos; vazio grava NULL).',
          'Coluna presente na planilha sobrescreve o valor atual do profissional (inclusive limpando quando vazia); coluna ausente preserva o valor existente.',
        ],
      },
      {
        titulo: 'Exceções e auditoria',
        itens: [
          'A lista de exceções (tabela importacoes_profissionais_excecoes) fica navegável na própria tela para revisão, com linha, profissional e motivo.',
          'A gravação e a reversão do lote são registradas na Auditoria, com contagens e quem/quando.',
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar), no grupo Cadastros Mestres do Menu Principal.',
        ],
      },
    ],
  },
  {
    menuKey: 'importacao_vagas',
    titulo: 'Importação de Vagas',
    categoria: 'Cadastros Mestres',
    path: '/processamento/importacao-vagas',
    resumo:
      'Importação do arquivo XLSX de Vagas da Câmbé: leitura da planilha (CODIGO, ANO_LETIVO, UNIDADE_ESCOLAR, CARGO, FUNCAO, PERIODO, MODALIDADE, STATUS, TITULAR, OCUPANTE, TURMA), classificação automática de cargo e função pelo catálogo, resolução de titular e ocupante por nome, status da vaga decorrente SOMENTE do ocupante resolvido, PRÉ-VISUALIZAÇÃO OBRIGATÓRIA com contagens, exceções destacadas e gravação server-side via RPC com lote REVERSÍVEL.',
    secoes: [
      {
        titulo: 'Objetivo e colunas aceitas',
        itens: [
          'Importar em lote as vagas do ano letivo a partir do arquivo oficial XLSX da Câmbé, sem digitação manual.',
          'Colunas aceitas: CODIGO (vira o código de origem da vaga), ANO_LETIVO (sugere o ano na tela; o ano selecionado pelo usuário prevalece), UNIDADE_ESCOLAR, CARGO, FUNCAO, PERIODO, MODALIDADE, STATUS, TITULAR, OCUPANTE e TURMA. Matrícula e Nome (planilhas antigas) continuam aceitos como colunas opcionais.',
          'Classificação: cargo casa com o catálogo de cargos (dedução de gênero pelo titular quando o cargo não tem sufixo); função casa com o catálogo, é deixada vazia quando o valor é apenas TURMA/ANO (a turma vai para o campo próprio) ou gera EXCEÇÃO quando não tem correspondência. PERIODO e MODALIDADE são normalizados ("Fixo" → "Fixo"; "Manhã" → "Manhã").',
          'Valores especiais: "Apoio" é cargo e não função (exceção); "6" e "maria" são exceções de cargo e função; "Psicóloga" e "Fonoaudióloga" são exceções de função (o cargo existe, a função não); "Cargo Comissionado" deixa o cargo vazio e decide pela FUNCAO; sufixos "- Readaptada/- Readaptado" apontam para a função PROF. READAPTADO.',
        ],
      },
      {
        titulo: 'Titular × Ocupante e status da vaga',
        itens: [
          'TITULAR e OCUPANTE são nomes de profissionais resolvidos contra o cadastro (comparação tolerante a acentos, caixa e espaços).',
          'O OCUPANTE é quem gera o vínculo em profissional_vagas: quando resolvido, a vaga grava OCUPADA com o vínculo (cargo da vaga); quando vazio, ambíguo (mais de um profissional com o mesmo nome) ou inexistente, a vaga permanece ABERTA, sem vínculo.',
          'O TITULAR é apenas REFERÊNCIA: grava titular/titular_nome na vaga e NÃO gera vínculo em profissional_vagas.',
          'O STATUS da planilha é apenas INFORMATIVO (exibido na prévia): o status da vaga decorre EXCLUSIVAMENTE do ocupante resolvido — uma linha com STATUS "Preenchida" e ocupante vazio ou não resolvido grava a vaga ABERTA e vai para as exceções do lote.',
          'Reimportação: a vaga é localizada por CODIGO + ano letivo e atualizada; com ocupante vazio, a vaga volta a ABERTA e o vínculo anterior é removido. A substituição de vínculo é registrada na Auditoria.',
        ],
      },
      {
        titulo: 'Como usar',
        itens: [
          'Selecione o arquivo XLSX exportado da Câmbé — o ano letivo sugerido vem da coluna ANO_LETIVO da planilha.',
          'O sistema lê a planilha e apresenta a PRÉ-VISUALIZAÇÃO OBRIGATÓRIA: total de linhas, com função, sem função (só turma), com ocupante resolvido e em exceção; por linha exibe Código, Escola, Cargo e Função (original → resolvido), Turma, Período, Titular e Ocupante (nome da planilha e nome resolvido) e Status da planilha → status resultante da vaga.',
          'Revise as contagens e o bloco de exceções ANTES de gravar — nada é gravado no banco enquanto a pré-visualização não for confirmada. O resumo de exceções distingue campo: Cargo, Função, Escola, Titular e Ocupante.',
          'Clique em "Confirmar Importação" para gravar: a gravação é feita NO SERVIDOR (RPC importar_vagas_lote), com lote identificado e auditado.',
          'Após gravar, use "Reverter Importação" para desfazer o lote: as vagas criadas são removidas, junto com os vínculos de ocupante.',
        ],
      },
      {
        titulo: 'Exceções e auditoria',
        itens: [
          'As exceções ficam em bloco próprio na tela, com linha, valor problemático e motivo por campo (Cargo, Função, Escola, Titular e Ocupante), e são gravadas em tabela própria do lote.',
          'A gravação e a reversão do lote são registradas na Auditoria (entidade "Importação de Vagas"), com contagens e quem/quando.',
          'Acesso controlado pela matriz de permissões (Pode Ver / Pode Editar), no grupo Cadastros Mestres do Menu Principal.',
        ],
      },
    ],
  },
  {
    menuKey: 'usuarios',
    titulo: 'Usuários',
    categoria: 'Administração do Sistema',
    path: '/administracao/usuarios',
    resumo: 'Gestão dos usuários do sistema, com perfil, estado e permissões individuais.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Cadastrar e manter os usuários do sistema (Administrador, Operador e Profissional Candidato), incluindo estado (ativo/inativo) e permissões de acesso.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema (padrão USR-XXXX).',
          'Nome completo, e-mail (usado como login) e perfil de acesso.',
          'Perfis de acesso disponíveis: Administrador (acesso total), Operador (acesso conforme matriz individual) e Profissional Candidato (acesso SOMENTE ao módulo Inscrição para Processo de Movimentação).',
          'Matriz de permissões por usuário (Operador e Profissional Candidato): Pode Ver / Pode Editar para cada menu do sistema.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O perfil Profissional Candidato dá acesso exclusivo à Inscrição para Processo de Movimentação: o usuário vê apenas esse item no menu e qualquer outra rota é bloqueada com a mensagem de permissão necessária.',
          'O convite/confirmação é enviado por e-mail; é possível reenviar a confirmação de cadastro.',
          'O link do e-mail (ativação de conta ou "Esqueci minha senha") abre a tela "Cadastrar Nova Senha", onde o usuário define a senha com confirmação dupla (mínimo 6 caracteres) — inclusive repetindo a senha atual, se preferir.',
          'Cada redefinição de senha concluída é registrada na Auditoria como "Redefinição de Senha", com autor e data/hora.',
          'A edição das permissões grava as linhas individualmente (upsert por usuário + menu) e registra as mudanças na Auditoria.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Módulo exclusivo do perfil Administrador.',
          'Criações, alterações e exclusões de usuários e permissões são registradas na Auditoria, sempre com o perfil do usuário (Administrador, Operador ou Profissional Candidato) citado na descrição.',
        ],
      },
      {
        titulo: 'Primeiro Acesso (tela de login)',
        itens: [
          'Na tela "Acessar o Sistema" existe a opção "Primeiro Acesso", exclusiva para profissionais cadastrados no módulo Profissional que ainda não possuem usuário no sistema.',
          'O formulário pede três dados obrigatórios: Matrícula, E-mail e CPF — o CPF é validado com dígito verificador antes do envio.',
          'O botão "Confirmar e enviar e-mail" valida a tríade contra o cadastro de Profissionais; os três dados devem corresponder exatamente ao mesmo profissional.',
          'Se a tríade for válida, o usuário é criado com o perfil Profissional Candidato (identificador USR-XXXX) e o sistema envia um e-mail, pela conta SMTP ativa do módulo Contas de E-mail, com o botão "Definir Minha Senha".',
          'O botão do e-mail abre a tela "Cadastrar Nova Senha" (o mesmo mecanismo do link de recuperação), onde o usuário informa a senha e a confirmação; ao concluir, o login segue direto para a Inscrição para Processo de Movimentação.',
          'Se os dados não corresponderem a um profissional cadastrado, ou se o e-mail já possuir usuário (com o código USR-XXXX indicado), é exibida uma mensagem amigável e NENHUM e-mail é enviado.',
          'Cada solicitação é registrada na Auditoria (entidade "Usuários"): ação "Primeiro Acesso" na validação/envio e ação "Ativação de Usuário" na criação do usuário.',
        ],
      },
    ],
  },
  {
    menuKey: 'contas_email',
    titulo: 'Contas de E-mail',
    categoria: 'Administração do Sistema',
    path: '/administracao/contas-email',
    resumo: 'Contas SMTP utilizadas pelo sistema para envio de e-mails.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Manter as contas de e-mail (SMTP) usadas pelo sistema, por exemplo no envio de recuperação de senha.',
        ],
      },
      {
        titulo: 'Atributos',
        itens: [
          'Identificador do registro: gerado automaticamente pelo sistema.',
          'Descrição/nome da conta, servidor SMTP, porta, usuário, senha e remetente (nome e endereço).',
          'Limite diário de envios e flag de reply-to opcional.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'O botão de teste dispara um envio real de e-mail para validar a configuração da conta.',
          'Somente uma conta deve permanecer marcada como ativa para uso do sistema.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Módulo administrativo — acesso controlado pela matriz de permissões.',
          'Inclusões, alterações, exclusões e testes são registrados na Auditoria.',
        ],
      },
    ],
  },
  {
    menuKey: 'auditoria',
    titulo: 'Auditoria',
    categoria: 'Administração do Sistema',
    path: '/administracao/auditoria',
    resumo: 'Registro cronológico das ações dos usuários em todos os módulos.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Registrar e consultar o histórico de ações do sistema: criações, edições e exclusões feitas nos módulos.',
        ],
      },
      {
        titulo: 'Atributos do registro',
        itens: [
          'Identificador do registro, entidade afetada, ação (Criação/Edição/Exclusão) e descrição textual da mudança.',
          'Usuário responsável (nome e e-mail), data/hora e detalhes estruturados (JSON) com os valores envolvidos.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Tela somente de consulta: nenhum registro pode ser criado ou alterado manualmente aqui.',
          'Filtros disponíveis por entidade, ação, usuário e período, com paginação da listagem.',
          'Todos os módulos que alteram dados gravam automaticamente seus registros de auditoria.',
        ],
      },
      {
        titulo: 'Permissões',
        itens: ['Acesso controlado pela matriz de permissões (Pode Ver); não suporta edição.'],
      },
    ],
  },
  {
    menuKey: 'limpeza_banco',
    titulo: 'Rotina de Limpeza do Banco de Dados',
    categoria: 'Administração do Sistema',
    path: '/administracao/limpeza-banco',
    resumo: 'Limpeza seletiva dos dados de cada módulo, com exceções preservadas.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Permitir a limpeza controlada dos dados de cada módulo do banco de dados, por exemplo para reiniciar um ano letivo.',
        ],
      },
      {
        titulo: 'Regras',
        itens: [
          'Seleção por módulo, com contagem de registros antes da limpeza (estatísticas do banco).',
          'Exceções preservadas: alguns registros-base não são apagados (ex.: configurações essenciais e usuários).',
          'Confirmação em duas etapas, com tela explicativa do que será apagado antes da execução definitiva.',
          'A operação é irreversível — os dados apagados não são recuperados.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Módulo administrativo — acesso controlado pela matriz de permissões.',
          'Cada execução de limpeza é registrada na Auditoria.',
        ],
      },
      {
        titulo: 'O que acontece se a limpeza falhar?',
        itens: [
          'Se alguma exclusão não puder ser concluída por integridade referencial, a rotina é abortada e o banco permanece exatamente como estava — nenhum registro é excluído pela metade.',
          'Nesse caso, o sistema exibe uma mensagem que indica qual vínculo ou tabela impediu a limpeza (por exemplo: "não foi possível excluir as funções porque ainda existem vagas ou linhas de configuração de RH que as referenciam"), seguida do detalhe técnico da restrição, para facilitar o diagnóstico.',
        ],
      },
    ],
  },
  {
    menuKey: 'vinculo_usuario_unidade',
    titulo: 'Vincula Usuário a Unidade Escolar',
    categoria: 'Administração do Sistema',
    path: '/administracao/vinculo-usuario-unidade',
    resumo: 'Define quais Unidades Escolares cada Operador pode visualizar no sistema.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Vincular usuários (somente do perfil Operador) a uma ou mais Unidades Escolares, restringindo os dados que eles enxergam nos módulos do sistema.',
        ],
      },
      {
        titulo: 'Atributos do registro',
        itens: [
          'Identificador gerado automaticamente pelo sistema (prefixo VUU), no padrão VUU-0001, VUU-0002, ... — não é digitado nem editável.',
          'Usuário: apenas usuários com perfil Operador e estado Ativo podem ser vinculados.',
          'Unidades Escolares: uma ou mais unidades — pelo menos uma é obrigatória para salvar.',
        ],
      },
      {
        titulo: 'Regras e dependências',
        itens: [
          'Salva-se o conjunto completo de unidades do operador: ao editar, as unidades marcadas substituem as anteriores (as desmarcadas deixam de ser vinculadas).',
          'Operador vinculado a unidades enxerga APENAS os dados (Turmas, Vagas e Profissionais) das Unidades Escolares vinculadas.',
          'A restrição alcança também o módulo de Unidades Escolares: o operador vinculado vê somente as unidades às quais está vinculado.',
          'A restrição alcança igualmente os seletores de Unidade Escolar das telas — Turmas, Vagas, Profissionais, Porte por Escola/Ano e Painel de Início —, que listam apenas as unidades permitidas ao operador vinculado.',
          'Operador SEM nenhum vínculo continua vendo tudo, e o Administrador sempre vê tudo — comportamento mantido do sistema.',
          'Excluir o vínculo de um usuário faz com que ele volte a enxergar os dados de todas as unidades.',
        ],
      },
      {
        titulo: 'Permissões e auditoria',
        itens: [
          'Módulo do grupo Administração — acesso controlado pela matriz de permissões (Pode Ver / Pode Editar).',
          'Inclusão, edição e exclusão de vínculos são registradas na Auditoria, com a relação de unidades antes → depois.',
        ],
      },
    ],
  },
  {
    menuKey: 'central_ajuda',
    titulo: 'Central de Ajuda',
    categoria: 'Central de Ajuda',
    path: '/central-ajuda',
    resumo: 'Reúne, em um único lugar, a ajuda de todos os módulos do sistema.',
    secoes: [
      {
        titulo: 'Objetivo',
        itens: [
          'Apresentar as ajuda e regras de todos os módulos do sistema, organizadas pelos grupos do Menu Principal.',
          'A mesma fonte de texto alimenta o botão "Ajuda e Regras" de cada tela — o conteúdo aqui é sempre o mesmo exibido nos módulos.',
          'Comportamento inicial do sistema: a primeira tela após entrar é o Painel de Início, a barra lateral abre RECOLHIDA e todos os grupos de menu ficam FECHADOS (o operador expande à vontade durante a sessão).',
          'No Cadastro de Vagas, o filtro de Unidade Escolar inicia sempre com "Todas as Unidades Escolares", listando as vagas de todas as unidades.',
        ],
      },
      {
        titulo: 'Como usar',
        itens: [
          'Use o campo de busca para localizar um módulo por nome ou palavra-chave.',
          'Use o índice lateral para ir direto à ajuda de um módulo.',
          'Botão "Voltar ao Sistema" no cabeçalho da tela (com ícone de seta de retorno): volta para a tela de onde o usuário veio; se a Central foi aberta diretamente (sem histórico de navegação), volta ao Painel de Início.',
          'Tela somente de consulta: não altera dados.',
        ],
      },
      {
        titulo: 'Impressão',
        itens: [
          'Botão "Imprimir" no cabeçalho da tela, ao lado do campo de busca, no mesmo padrão visual dos demais botões de cabeçalho (com ícone de impressora).',
          'Antes de imprimir, um diálogo permite escolher o escopo: "Todos os módulos" (Central de Ajuda completa) ou "Apenas este módulo" (somente a ajuda do módulo selecionado no índice lateral).',
          'Quando nenhum módulo está selecionado no índice, a opção "Apenas este módulo" fica desabilitada e o escopo inicial é "Todos os módulos".',
          'A impressão abre a janela de impressão do navegador (Ctrl+P) com o conteúdo já formatado para papel: fundo branco e texto escuro, independentemente do tema claro/escuro da tela.',
          'A versão impressa omite o menu lateral, a barra superior e os controles de navegação; cada módulo inicia em uma nova página (quebra entre módulos) e os blocos de conteúdo são exibidos de forma neutra e legível.',
          'Cada acionamento da impressão é registrado na Auditoria: quem imprimiu, quando e qual o escopo (todos os módulos ou um módulo específico).',
        ],
      },
      {
        titulo: 'Permissões',
        itens: ['Acesso liberado a todos os operadores com "Pode Ver" na matriz de permissões.'],
      },
    ],
  },
]

export const getAjudaPorMenuKey = (menuKey: SistemaMenuKey): AjudaModulo | null =>
  AJUDAS_MODULOS.find((a) => a.menuKey === menuKey) ?? null

export const getAjudasPorCategoria = (): Array<{ categoria: string; modulos: AjudaModulo[] }> =>
  CATEGORIAS_MENU.map((categoria) => ({
    categoria,
    modulos: AJUDAS_MODULOS.filter((a) => a.categoria === categoria),
  })).filter((g) => g.modulos.length > 0)
