import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import {
  School,
  Database,
  LayoutDashboard,
  LogOut,
  Loader2,
  Menu,
  X,
  ShieldCheck,
  UserCog,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Building,
  ShieldAlert,
  Briefcase,
  Layers,
  GraduationCap,
  BookOpen,
  PanelLeftOpen,
  Mail,
  Users,
  SlidersHorizontal,
  UserCheck,
  Trash2,
  Sparkles,
  LifeBuoy,
  ListChecks,
  Link2,
  FileText,
  ClipboardCheck,
  ArrowRightLeft,
  ArrowLeftRight,
  HandHeart,
  FileSpreadsheet,
  Table2,
  Upload,
  CalendarClock,
  PenLine,
  VenusAndMars,
  HeartHandshake,
} from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { registrarAuditoriaAtualizacaoAjuda } from '@/services/impressao-ajuda'

export default function Layout() {
  const { user, signOut, loading, perfil, isAdmin, canView, carregandoPermissoes } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  // Registra na auditoria (uma vez por sessão de abertura do sistema) a atualização
  // da Ajuda/Regras sobre o novo comportamento inicial.
  const auditoriaAjudaRegistrada = useRef(false)
  useEffect(() => {
    if (user && !loading && !auditoriaAjudaRegistrada.current) {
      auditoriaAjudaRegistrada.current = true
      registrarAuditoriaAtualizacaoAjuda()
    }
  }, [user, loading])

  // Controle da sidebar (desktop recolhida vs expandida, mobile drawer)
  // Ao abrir o sistema a barra lateral inicia sempre RECOLHIDA (sem persistência entre sessões)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  // Grupos de menu iniciam sempre fechados/recolhidos ao abrir a aplicação
  const [cadastrosMestresExpanded, setCadastrosMestresExpanded] = useState(false)
  const [cadastrosApoioExpanded, setCadastrosApoioExpanded] = useState(false)
  const [administracaoExpanded, setAdministracaoExpanded] = useState(false)
  const [ocupacaoExpanded, setOcupacaoExpanded] = useState(false)
  const [distribuicaoExpanded, setDistribuicaoExpanded] = useState(false)
  const [movimentacaoExpanded, setMovimentacaoExpanded] = useState(false)

  // Estados dos popovers quando a barra está recolhida
  const [mestresPopoverOpen, setMestresPopoverOpen] = useState(false)
  const [apoioPopoverOpen, setApoioPopoverOpen] = useState(false)
  const [administracaoPopoverOpen, setAdministracaoPopoverOpen] = useState(false)
  const [ocupacaoPopoverOpen, setOcupacaoPopoverOpen] = useState(false)
  const [distribuicaoPopoverOpen, setDistribuicaoPopoverOpen] = useState(false)
  const [movimentacaoPopoverOpen, setMovimentacaoPopoverOpen] = useState(false)

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true })
    }
  }, [user, loading, navigate])

  // Aguarda também a resolução do perfil/permissões no banco antes de renderizar
  // os menus (evita piscar itens/estado de Operador durante o carregamento).
  if (loading || carregandoPermissoes) {
    return (
      <div
        className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 gap-3"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-slate-600">Carregando sistema...</p>
      </div>
    )
  }

  if (!user) {
    return null
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const isPainelActive = location.pathname === '/painel'
  const isUnidadesActive = location.pathname === '/cadastros-mestres'
  const isTurmasActive = location.pathname === '/cadastros-mestres/turmas'
  const isProfissionaisActive = location.pathname === '/cadastros-mestres/profissionais'
  const isPorteEscolaActive = location.pathname === '/cadastros-mestres/porte-escola'
  const isExcedentesActive = location.pathname === '/cadastros-mestres/excedentes-distribuicao'
  const isDistribuicaoActive = location.pathname === '/cadastros-mestres/distribuicao'
  const isEditaisMovimentacaoActive =
    location.pathname === '/cadastros-mestres/editais-movimentacao'
  const isConfigRhActive =
    location.pathname === '/cadastros-mestres/configuracao-rh' ||
    location.pathname === '/cadastros-apoio/configuracao-rh'
  const isVagasActive =
    location.pathname === '/cadastros-mestres/vagas' ||
    location.pathname.startsWith('/cadastros-mestres/vagas/') ||
    location.pathname === '/cadastros-apoio/vagas' ||
    location.pathname.startsWith('/cadastros-apoio/vagas/')
  const isGeraListaVagasAbertasActive =
    location.pathname === '/cadastros-mestres/gera-lista-vagas-abertas'

  const isCargosActive = location.pathname === '/cadastros-apoio/cargos'
  const isFuncoesActive = location.pathname === '/cadastros-apoio/funcoes'
  const isEtapasActive = location.pathname === '/cadastros-apoio/etapas'
  const isAnosSeriesActive = location.pathname === '/cadastros-apoio/anos-series'
  const isEspecializacoesActive = location.pathname === '/cadastros-apoio/especializacoes'
  const isGeneroActive = location.pathname === '/cadastros-apoio/genero'
  const isEtniaActive = location.pathname === '/cadastros-apoio/etnia'
  const isEstadoCivilActive = location.pathname === '/cadastros-apoio/estado-civil'
  const isTiposDocumentoActive = location.pathname === '/cadastros-apoio/tipos-documento'
  const isApoioActive =
    location.pathname.startsWith('/cadastros-apoio') && !isConfigRhActive && !isVagasActive

  const isUsuariosActive =
    location.pathname === '/administracao/usuarios' || location.pathname === '/administracao'
  const isContasEmailActive = location.pathname === '/administracao/contas-email'
  const isAuditoriaActive =
    location.pathname === '/administracao/auditoria' || location.pathname === '/auditoria'
  const isLimpezaBancoActive = location.pathname === '/administracao/limpeza-banco'
  const isVinculoActive = location.pathname === '/administracao/vinculo-usuario-unidade'
  const isAdministracaoActive =
    location.pathname.startsWith('/administracao') || isAuditoriaActive || isLimpezaBancoActive
  const isInscricaoMovimentacaoActive =
    location.pathname === '/processamento/inscricao-movimentacao'
  const isMigracaoVagasActive = location.pathname === '/processamento/migracao-vagas'
  const isManifestacaoInteresseActive =
    location.pathname === '/processamento/manifestacao-interesse'
  const isImportacaoProfissionaisActive =
    location.pathname === '/processamento/importacao-profissionais'
  const isImportacaoVagasActive = location.pathname === '/processamento/importacao-vagas'
  const isEditalOcupacaoActive = location.pathname === '/processamento/editais-ocupacao-funcoes'
  const isInscricaoOcupacaoActive =
    location.pathname === '/processamento/inscricao-ocupacao-funcoes'
  const isGestaoInscritosActive = location.pathname === '/processamento/gestao-inscritos-edital'
  // A rota /processamento/* é compartilhada por três grupos de navegação:
  // Ocupação de Funções, Movimentação e (em Cadastros Mestres) importações/migração.
  const isOcupacaoGrupoActive =
    isEditalOcupacaoActive || isInscricaoOcupacaoActive || isGestaoInscritosActive
  const isDistribuicaoGrupoActive = isDistribuicaoActive || isExcedentesActive
  const isMovimentacaoGrupoActive =
    isInscricaoMovimentacaoActive || isManifestacaoInteresseActive || isEditaisMovimentacaoActive
  const isCentralAjudaActive = location.pathname === '/central-ajuda'

  // Cadastros Mestres: rotas /cadastros-mestres/* menos o que pertence aos grupos
  // próprios (Distribuição e Editais de Movimentação) — declarado APÓS as
  // variáveis acima para evitar uso antes da declaração.
  const isMestresActive =
    (location.pathname.startsWith('/cadastros-mestres') &&
      !isDistribuicaoGrupoActive &&
      !isEditaisMovimentacaoActive) ||
    isConfigRhActive ||
    isVagasActive ||
    isMigracaoVagasActive ||
    isImportacaoProfissionaisActive ||
    isImportacaoVagasActive

  // Permissões de visualização por item de menu
  const canViewPainel = canView('painel')
  const canViewUnidades = canView('unidades_escolares')
  const canViewTurmas = canView('turmas')
  const canViewProfissionais = canView('profissionais')
  const canViewPorteEscola = canView('porte_escola')
  const canViewCargos = canView('cargos')
  const canViewFuncoes = canView('funcoes')
  const canViewEtapas = canView('etapas')
  const canViewAnosSeries = canView('anos_series')
  const canViewEspecializacoes = canView('especializacoes')
  const canViewGenero = canView('genero')
  const canViewEtnia = canView('etnia')
  const canViewEstadoCivil = canView('estado_civil')
  const canViewTiposDocumento = canView('tipos_documento')
  const canViewConfigRh = canView('configuracao_rh')
  const canViewVagas = canView('vagas')
  const canViewGeraListaVagasAbertas = canView('gera_lista_vagas_abertas')
  const canViewExcedentes = canView('excedentes_distribuicao')
  const canViewDistribuicao = canView('distribuicao')
  const canViewEditaisMovimentacao = canView('editais_movimentacao')
  const canViewInscricaoMovimentacao = canView('inscricao_movimentacao')
  const canViewMigracaoVagas = canView('migracao_vagas')
  const canViewManifestacaoInteresse = canView('manifestacao_interesse')
  const canViewImportacaoProfissionais = canView('importacao_profissionais')
  const canViewImportacaoVagas = canView('importacao_vagas')
  const canViewEditalOcupacao = canView('editais_ocupacao_funcoes')
  const canViewInscricaoOcupacao = canView('inscricao_ocupacao_funcoes')
  const canViewGestaoInscritos = canView('gestao_inscritos_edital')

  const canViewUsuarios = canView('usuarios')
  const canViewContasEmail = canView('contas_email')
  const canViewAuditoria = canView('auditoria')
  const canViewLimpezaBanco = canView('limpeza_banco')
  const canViewVinculo = canView('vinculo_usuario_unidade')
  const canViewCentralAjuda = canView('central_ajuda')

  // Seções agrupadas têm visibilidade se pelo menos um submenu puder ser visto
  const showCadastrosMestres =
    canViewUnidades ||
    canViewTurmas ||
    canViewProfissionais ||
    canViewPorteEscola ||
    canViewConfigRh ||
    canViewVagas ||
    canViewGeraListaVagasAbertas ||
    canViewMigracaoVagas ||
    canViewImportacaoProfissionais ||
    canViewImportacaoVagas
  const showCadastrosApoio =
    canViewCargos ||
    canViewFuncoes ||
    canViewEtapas ||
    canViewAnosSeries ||
    canViewEspecializacoes ||
    canViewGenero ||
    canViewEtnia ||
    canViewEstadoCivil ||
    canViewTiposDocumento
  const showAdministracao =
    canViewUsuarios ||
    canViewContasEmail ||
    canViewAuditoria ||
    canViewLimpezaBanco ||
    canViewVinculo
  const showOcupacaoFuncoes =
    canViewEditalOcupacao || canViewInscricaoOcupacao || canViewGestaoInscritos
  const showDistribuicao = canViewDistribuicao || canViewExcedentes
  const showMovimentacao =
    canViewEditaisMovimentacao || canViewInscricaoMovimentacao || canViewManifestacaoInteresse

  // Conteúdo unificado da barra lateral (Sidebar)
  const renderSidebarContent = (isMobile = false) => {
    const collapsed = !isMobile && isSidebarCollapsed

    return (
      <TooltipProvider delayDuration={150}>
        <div className="flex flex-col h-full bg-white text-slate-900 border-r border-slate-200">
          {/* Topo da Sidebar: Logotipo e Identidade */}
          <div
            className={`h-16 flex items-center border-b border-slate-200 shrink-0 ${
              collapsed ? 'justify-center px-2' : 'justify-between px-4'
            }`}
          >
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <NavLink
                    to="/painel"
                    className="flex items-center justify-center"
                    aria-label="Painel de Início - Gestão Escolar Cambé"
                  >
                    <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shadow-xs p-1 hover:border-primary transition-colors">
                      <img
                        src="/logo-cambe.png"
                        alt="Brasão Oficial de Cambé"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </NavLink>
                </TooltipTrigger>
                <TooltipContent side="right" className="font-semibold text-xs">
                  Gestão Escolar · Município de Cambé
                </TooltipContent>
              </Tooltip>
            ) : (
              <>
                <NavLink
                  to="/painel"
                  onClick={() => isMobile && setMobileSidebarOpen(false)}
                  className="flex items-center gap-2.5 overflow-hidden min-w-0 group"
                >
                  <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-xs p-1 group-hover:border-primary transition-colors">
                    <img
                      src="/logo-cambe.png"
                      alt="Brasão Oficial de Cambé"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-slate-900 leading-tight tracking-tight text-sm truncate">
                      Gestão Escolar
                    </span>
                    <span className="text-[11px] text-primary font-semibold truncate tracking-tight">
                      Município de Cambé
                    </span>
                  </div>
                </NavLink>

                {isMobile ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setMobileSidebarOpen(false)}
                    aria-label="Fechar navegação"
                    className="text-slate-500 hover:text-slate-900"
                  >
                    <X className="w-5 h-5" />
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsSidebarCollapsed(true)}
                    title="Recolher menu lateral"
                    aria-label="Recolher menu lateral"
                    className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 h-8 w-8 shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                )}
              </>
            )}
          </div>

          {/* Navegação principal */}
          <div
            className={`flex-1 overflow-y-auto ${collapsed ? 'px-2 py-4' : 'px-3 py-4 space-y-6'}`}
          >
            <div>
              {!collapsed && (
                <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Menu Principal
                </div>
              )}

              <nav className="space-y-1.5">
                {/* Item 1: Painel de Início */}
                {canViewPainel &&
                  (collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <NavLink
                          to="/painel"
                          title="Painel de Início"
                          aria-label="Painel de Início"
                          className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors ${
                            isPainelActive
                              ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <LayoutDashboard
                            className={`w-5 h-5 ${isPainelActive ? 'text-primary' : 'text-slate-600'}`}
                          />
                        </NavLink>
                      </TooltipTrigger>
                      <TooltipContent side="right" className="text-xs font-medium">
                        Painel de Início
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <NavLink
                      to="/painel"
                      onClick={() => isMobile && setMobileSidebarOpen(false)}
                      title="Painel de Início"
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        isPainelActive
                          ? 'bg-primary/10 text-primary font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <LayoutDashboard
                        className={`w-5 h-5 shrink-0 ${isPainelActive ? 'text-primary' : 'text-slate-500'}`}
                      />
                      <span>Painel de Início</span>
                    </NavLink>
                  ))}

                {/* Item 2: Cadastros de Apoio */}
                {showCadastrosApoio &&
                  (collapsed ? (
                    <Popover open={apoioPopoverOpen} onOpenChange={setApoioPopoverOpen}>
                      <Tooltip open={apoioPopoverOpen ? false : undefined}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Cadastros de Apoio"
                              className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors cursor-pointer outline-none ${
                                isApoioActive
                                  ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                                  : apoioPopoverOpen
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Database
                                className={`w-5 h-5 ${isApoioActive ? 'text-primary' : 'text-slate-600'}`}
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          Cadastros de Apoio
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        side="right"
                        align="start"
                        sideOffset={12}
                        className="w-56 p-2 rounded-xl shadow-lg border border-slate-200 bg-white"
                      >
                        <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                            <Database className="w-3.5 h-3.5 text-primary" />
                            Cadastros de Apoio
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">
                            Menu
                          </span>
                        </div>
                        <div className="space-y-1">
                          {canViewCargos && (
                            <NavLink
                              to="/cadastros-apoio/cargos"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isCargosActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Briefcase
                                className={`w-4 h-4 shrink-0 ${isCargosActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Cargos</span>
                            </NavLink>
                          )}

                          {canViewFuncoes && (
                            <NavLink
                              to="/cadastros-apoio/funcoes"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isFuncoesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Layers
                                className={`w-4 h-4 shrink-0 ${isFuncoesActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Funções</span>
                            </NavLink>
                          )}

                          {canViewEtapas && (
                            <NavLink
                              to="/cadastros-apoio/etapas"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isEtapasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <GraduationCap
                                className={`w-4 h-4 shrink-0 ${isEtapasActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Etapas</span>
                            </NavLink>
                          )}

                          {canViewAnosSeries && (
                            <NavLink
                              to="/cadastros-apoio/anos-series"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isAnosSeriesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <BookOpen
                                className={`w-3.5 h-3.5 shrink-0 ${isAnosSeriesActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Ano/Série</span>
                            </NavLink>
                          )}

                          {canViewEspecializacoes && (
                            <NavLink
                              to="/cadastros-apoio/especializacoes"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isEspecializacoesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Sparkles
                                className={`w-4 h-4 shrink-0 ${isEspecializacoesActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Especializações</span>
                            </NavLink>
                          )}

                          {canViewGenero && (
                            <NavLink
                              to="/cadastros-apoio/genero"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isGeneroActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <VenusAndMars
                                className={`w-4 h-4 shrink-0 ${isGeneroActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Gênero</span>
                            </NavLink>
                          )}

                          {canViewEtnia && (
                            <NavLink
                              to="/cadastros-apoio/etnia"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isEtniaActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-4 h-4 shrink-0 ${isEtniaActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Etnia</span>
                            </NavLink>
                          )}

                          {canViewEstadoCivil && (
                            <NavLink
                              to="/cadastros-apoio/estado-civil"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isEstadoCivilActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <HeartHandshake
                                className={`w-4 h-4 shrink-0 ${isEstadoCivilActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Estado Civil</span>
                            </NavLink>
                          )}

                          {canViewTiposDocumento && (
                            <NavLink
                              to="/cadastros-apoio/tipos-documento"
                              onClick={() => setApoioPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isTiposDocumentoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <FileText
                                className={`w-4 h-4 shrink-0 ${isTiposDocumentoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Tipos de Documento</span>
                            </NavLink>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setCadastrosApoioExpanded((prev) => !prev)
                        }}
                        title="Cadastros de Apoio"
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isApoioActive
                            ? 'text-primary font-semibold bg-primary/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Database
                            className={`w-5 h-5 shrink-0 ${isApoioActive ? 'text-primary' : 'text-slate-500'}`}
                          />
                          <span className="truncate">Cadastros de Apoio</span>
                        </div>
                        {cadastrosApoioExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                      {/* Submenu de Cadastros de Apoio */}
                      {cadastrosApoioExpanded && (
                        <div className="mt-1 ml-4 pl-3 border-l-2 border-slate-200 space-y-1 py-1">
                          {canViewCargos && (
                            <NavLink
                              to="/cadastros-apoio/cargos"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Cargos"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isCargosActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Briefcase
                                className={`w-3.5 h-3.5 shrink-0 ${isCargosActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Cargos</span>
                            </NavLink>
                          )}

                          {canViewFuncoes && (
                            <NavLink
                              to="/cadastros-apoio/funcoes"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Funções"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isFuncoesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Layers
                                className={`w-3.5 h-3.5 shrink-0 ${isFuncoesActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Funções</span>
                            </NavLink>
                          )}

                          {canViewEtapas && (
                            <NavLink
                              to="/cadastros-apoio/etapas"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Etapas"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isEtapasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <GraduationCap
                                className={`w-3.5 h-3.5 shrink-0 ${isEtapasActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Etapas</span>
                            </NavLink>
                          )}

                          {canViewAnosSeries && (
                            <NavLink
                              to="/cadastros-apoio/anos-series"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Ano/Série"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isAnosSeriesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <BookOpen
                                className={`w-3.5 h-3.5 shrink-0 ${isAnosSeriesActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Ano/Série</span>
                            </NavLink>
                          )}

                          {canViewEspecializacoes && (
                            <NavLink
                              to="/cadastros-apoio/especializacoes"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Especializações"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isEspecializacoesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Sparkles
                                className={`w-3.5 h-3.5 shrink-0 ${isEspecializacoesActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Especializações</span>
                            </NavLink>
                          )}

                          {canViewGenero && (
                            <NavLink
                              to="/cadastros-apoio/genero"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Gênero"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isGeneroActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <VenusAndMars
                                className={`w-3.5 h-3.5 shrink-0 ${isGeneroActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Gênero</span>
                            </NavLink>
                          )}

                          {canViewEtnia && (
                            <NavLink
                              to="/cadastros-apoio/etnia"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Etnia"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isEtniaActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-3.5 h-3.5 shrink-0 ${isEtniaActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Etnia</span>
                            </NavLink>
                          )}

                          {canViewEstadoCivil && (
                            <NavLink
                              to="/cadastros-apoio/estado-civil"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Estado Civil"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isEstadoCivilActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <HeartHandshake
                                className={`w-3.5 h-3.5 shrink-0 ${isEstadoCivilActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Estado Civil</span>
                            </NavLink>
                          )}

                          {canViewTiposDocumento && (
                            <NavLink
                              to="/cadastros-apoio/tipos-documento"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Tipos de Documento"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isTiposDocumentoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <FileText
                                className={`w-3.5 h-3.5 shrink-0 ${isTiposDocumentoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Tipos de Documento</span>
                            </NavLink>
                          )}
                        </div>
                      )}{' '}
                    </div>
                  ))}

                {/* Item 3: Cadastros Mestres */}
                {showCadastrosMestres &&
                  (collapsed ? (
                    <Popover open={mestresPopoverOpen} onOpenChange={setMestresPopoverOpen}>
                      <Tooltip open={mestresPopoverOpen ? false : undefined}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Cadastros Mestres"
                              className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors cursor-pointer outline-none ${
                                isMestresActive
                                  ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                                  : mestresPopoverOpen
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <School
                                className={`w-5 h-5 ${isMestresActive ? 'text-primary' : 'text-slate-600'}`}
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          Cadastros Mestres
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        side="right"
                        align="start"
                        sideOffset={12}
                        className="w-56 p-2 rounded-xl shadow-lg border border-slate-200 bg-white"
                      >
                        <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                            <School className="w-3.5 h-3.5 text-primary" />
                            Cadastros Mestres
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">
                            Menu
                          </span>
                        </div>
                        <div className="space-y-1">
                          {canViewUnidades && (
                            <NavLink
                              to="/cadastros-mestres"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isUnidadesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Building
                                className={`w-4 h-4 shrink-0 ${isUnidadesActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Unidades escolares</span>
                            </NavLink>
                          )}
                          {canViewTurmas && (
                            <NavLink
                              to="/cadastros-mestres/turmas"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isTurmasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-4 h-4 shrink-0 ${isTurmasActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Turmas</span>
                            </NavLink>
                          )}
                          {canViewProfissionais && (
                            <NavLink
                              to="/cadastros-mestres/profissionais"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isProfissionaisActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <UserCheck
                                className={`w-4 h-4 shrink-0 ${isProfissionaisActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Profissionais</span>
                            </NavLink>
                          )}
                          {canViewPorteEscola && (
                            <NavLink
                              to="/cadastros-mestres/porte-escola"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isPorteEscolaActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <SlidersHorizontal
                                className={`w-4 h-4 shrink-0 ${isPorteEscolaActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Porte da Escola por Ano Letivo</span>
                            </NavLink>
                          )}
                          {canViewConfigRh && (
                            <NavLink
                              to="/cadastros-mestres/configuracao-rh"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isConfigRhActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <SlidersHorizontal
                                className={`w-4 h-4 shrink-0 ${isConfigRhActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Configuração de Vagas por Nível</span>
                            </NavLink>
                          )}
                          {canViewVagas && (
                            <NavLink
                              to="/cadastros-mestres/vagas"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isVagasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Briefcase
                                className={`w-4 h-4 shrink-0 ${isVagasActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Cadastro de Vagas</span>
                            </NavLink>
                          )}
                          {canViewGeraListaVagasAbertas && (
                            <NavLink
                              to="/cadastros-mestres/gera-lista-vagas-abertas"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isGeraListaVagasAbertasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ListChecks
                                className={`w-4 h-4 shrink-0 ${isGeraListaVagasAbertasActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Gera Lista de Vagas Abertas</span>
                            </NavLink>
                          )}
                          {canViewMigracaoVagas && (
                            <NavLink
                              to="/processamento/migracao-vagas"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isMigracaoVagasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Database
                                className={`w-4 h-4 shrink-0 ${isMigracaoVagasActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Migração de Vagas</span>
                            </NavLink>
                          )}
                          {canViewImportacaoProfissionais && (
                            <NavLink
                              to="/processamento/importacao-profissionais"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isImportacaoProfissionaisActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Upload
                                className={`w-4 h-4 shrink-0 ${isImportacaoProfissionaisActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Importação de Profissionais</span>
                            </NavLink>
                          )}
                          {canViewImportacaoVagas && (
                            <NavLink
                              to="/processamento/importacao-vagas"
                              onClick={() => setMestresPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isImportacaoVagasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <FileSpreadsheet
                                className={`w-4 h-4 shrink-0 ${isImportacaoVagasActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Importação de Vagas</span>
                            </NavLink>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setCadastrosMestresExpanded((prev) => !prev)
                        }}
                        title="Cadastros Mestres"
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isMestresActive
                            ? 'text-primary font-semibold bg-primary/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <School
                            className={`w-5 h-5 shrink-0 ${isMestresActive ? 'text-primary' : 'text-slate-500'}`}
                          />
                          <span className="truncate">Cadastros Mestres</span>
                        </div>
                        {cadastrosMestresExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Submenu de Cadastros Mestres */}
                      {cadastrosMestresExpanded && (
                        <div className="mt-1 ml-4 pl-3 border-l-2 border-slate-200 space-y-1 py-1">
                          {canViewUnidades && (
                            <NavLink
                              to="/cadastros-mestres"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Unidades escolares"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isUnidadesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Building
                                className={`w-3.5 h-3.5 shrink-0 ${isUnidadesActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Unidades escolares</span>
                            </NavLink>
                          )}
                          {canViewTurmas && (
                            <NavLink
                              to="/cadastros-mestres/turmas"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Turmas"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isTurmasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-3.5 h-3.5 shrink-0 ${isTurmasActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Turmas</span>
                            </NavLink>
                          )}
                          {canViewProfissionais && (
                            <NavLink
                              to="/cadastros-mestres/profissionais"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Profissionais"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isProfissionaisActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <UserCheck
                                className={`w-3.5 h-3.5 shrink-0 ${isProfissionaisActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Profissionais</span>
                            </NavLink>
                          )}
                          {canViewPorteEscola && (
                            <NavLink
                              to="/cadastros-mestres/porte-escola"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Porte da Escola por Ano Letivo"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isPorteEscolaActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <SlidersHorizontal
                                className={`w-3.5 h-3.5 shrink-0 ${isPorteEscolaActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Porte da Escola por Ano Letivo</span>
                            </NavLink>
                          )}
                          {canViewConfigRh && (
                            <NavLink
                              to="/cadastros-mestres/configuracao-rh"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Configuração de Vagas por Nível"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isConfigRhActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <SlidersHorizontal
                                className={`w-3.5 h-3.5 shrink-0 ${isConfigRhActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Configuração de Vagas por Nível</span>
                            </NavLink>
                          )}
                          {canViewVagas && (
                            <NavLink
                              to="/cadastros-mestres/vagas"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Cadastro de Vagas"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isVagasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Briefcase
                                className={`w-3.5 h-3.5 shrink-0 ${isVagasActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Cadastro de Vagas</span>
                            </NavLink>
                          )}
                          {canViewGeraListaVagasAbertas && (
                            <NavLink
                              to="/cadastros-mestres/gera-lista-vagas-abertas"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Gera Lista de Vagas Abertas"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isGeraListaVagasAbertasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ListChecks
                                className={`w-3.5 h-3.5 shrink-0 ${isGeraListaVagasAbertasActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Gera Lista de Vagas Abertas</span>
                            </NavLink>
                          )}
                          {canViewMigracaoVagas && (
                            <NavLink
                              to="/processamento/migracao-vagas"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Migração de Vagas"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isMigracaoVagasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowRightLeft
                                className={`w-3.5 h-3.5 shrink-0 ${isMigracaoVagasActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Migração de Vagas</span>
                            </NavLink>
                          )}
                          {canViewImportacaoProfissionais && (
                            <NavLink
                              to="/processamento/importacao-profissionais"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Importação de Profissionais"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isImportacaoProfissionaisActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <FileSpreadsheet
                                className={`w-3.5 h-3.5 shrink-0 ${isImportacaoProfissionaisActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Importação de Profissionais</span>
                            </NavLink>
                          )}
                          {canViewImportacaoVagas && (
                            <NavLink
                              to="/processamento/importacao-vagas"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Importação de Vagas"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isImportacaoVagasActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Table2
                                className={`w-3.5 h-3.5 shrink-0 ${isImportacaoVagasActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Importação de Vagas</span>
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                {/* Item 4: Administração do sistema */}
                {showAdministracao &&
                  (collapsed ? (
                    <Popover
                      open={administracaoPopoverOpen}
                      onOpenChange={setAdministracaoPopoverOpen}
                    >
                      <Tooltip open={administracaoPopoverOpen ? false : undefined}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Administração do sistema"
                              className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors cursor-pointer outline-none ${
                                isAdministracaoActive
                                  ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                                  : administracaoPopoverOpen
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <UserCog
                                className={`w-5 h-5 ${isAdministracaoActive ? 'text-primary' : 'text-slate-600'}`}
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          Administração do sistema
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        side="right"
                        align="start"
                        sideOffset={12}
                        className="w-56 p-2 rounded-xl shadow-lg border border-slate-200 bg-white"
                      >
                        <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                            <UserCog className="w-3.5 h-3.5 text-primary" />
                            Administração
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">
                            Menu
                          </span>
                        </div>
                        <div className="space-y-1">
                          {canViewUsuarios && (
                            <NavLink
                              to="/administracao/usuarios"
                              onClick={() => setAdministracaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isUsuariosActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-4 h-4 shrink-0 ${isUsuariosActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Usuários</span>
                            </NavLink>
                          )}

                          {canViewContasEmail && (
                            <NavLink
                              to="/administracao/contas-email"
                              onClick={() => setAdministracaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isContasEmailActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Mail
                                className={`w-4 h-4 shrink-0 ${isContasEmailActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Contas de Email</span>
                            </NavLink>
                          )}

                          {canViewAuditoria && (
                            <NavLink
                              to="/administracao/auditoria"
                              onClick={() => setAdministracaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isAuditoriaActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ShieldAlert
                                className={`w-4 h-4 shrink-0 ${isAuditoriaActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Auditoria</span>
                            </NavLink>
                          )}

                          {canViewLimpezaBanco && (
                            <NavLink
                              to="/administracao/limpeza-banco"
                              onClick={() => setAdministracaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isLimpezaBancoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Trash2
                                className={`w-4 h-4 shrink-0 ${isLimpezaBancoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Limpeza do Banco</span>
                            </NavLink>
                          )}

                          {canViewVinculo && (
                            <NavLink
                              to="/administracao/vinculo-usuario-unidade"
                              onClick={() => setAdministracaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isVinculoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Link2
                                className={`w-4 h-4 shrink-0 ${isVinculoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Vincula Usuário a Unidade Escolar</span>
                            </NavLink>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setAdministracaoExpanded((prev) => !prev)
                        }}
                        title="Administração do sistema"
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isAdministracaoActive
                            ? 'text-primary font-semibold bg-primary/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserCog
                            className={`w-5 h-5 shrink-0 ${isAdministracaoActive ? 'text-primary' : 'text-slate-500'}`}
                          />
                          <span className="truncate">Administração do sistema</span>
                        </div>
                        {administracaoExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Submenu da Administração do sistema */}
                      {administracaoExpanded && (
                        <div className="mt-1 ml-4 pl-3 border-l-2 border-slate-200 space-y-1 py-1">
                          {canViewUsuarios && (
                            <NavLink
                              to="/administracao/usuarios"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Usuários"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isUsuariosActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-3.5 h-3.5 shrink-0 ${isUsuariosActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Usuários</span>
                            </NavLink>
                          )}

                          {canViewContasEmail && (
                            <NavLink
                              to="/administracao/contas-email"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Contas de Email"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isContasEmailActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Mail
                                className={`w-3.5 h-3.5 shrink-0 ${isContasEmailActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Contas de Email</span>
                            </NavLink>
                          )}

                          {canViewAuditoria && (
                            <NavLink
                              to="/administracao/auditoria"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Auditoria"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isAuditoriaActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ShieldAlert
                                className={`w-3.5 h-3.5 shrink-0 ${isAuditoriaActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Auditoria</span>
                            </NavLink>
                          )}

                          {canViewLimpezaBanco && (
                            <NavLink
                              to="/administracao/limpeza-banco"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Rotina de Limpeza do Banco de Dados"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isLimpezaBancoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Trash2
                                className={`w-3.5 h-3.5 shrink-0 ${isLimpezaBancoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Rotina de Limpeza do Banco</span>
                            </NavLink>
                          )}

                          {canViewVinculo && (
                            <NavLink
                              to="/administracao/vinculo-usuario-unidade"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Vincula Usuário a Unidade Escolar"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isVinculoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Link2
                                className={`w-3.5 h-3.5 shrink-0 ${isVinculoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Vincula Usuário a Unidade</span>
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                {/* Item 4.5: Ocupação de Funções */}
                {showOcupacaoFuncoes &&
                  (collapsed ? (
                    <Popover open={ocupacaoPopoverOpen} onOpenChange={setOcupacaoPopoverOpen}>
                      <Tooltip open={ocupacaoPopoverOpen ? false : undefined}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Ocupação de Funções"
                              className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors cursor-pointer outline-none ${
                                isOcupacaoGrupoActive
                                  ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                                  : ocupacaoPopoverOpen
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ClipboardCheck
                                className={`w-5 h-5 ${isOcupacaoGrupoActive ? 'text-primary' : 'text-slate-600'}`}
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          Ocupação de Funções
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        side="right"
                        align="start"
                        sideOffset={12}
                        className="w-64 p-2 rounded-xl shadow-lg border border-slate-200 bg-white"
                      >
                        <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                            <ClipboardCheck className="w-3.5 h-3.5 text-primary" />
                            Ocupação de Funções
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">
                            Menu
                          </span>
                        </div>
                        <div className="space-y-1">
                          {canViewEditalOcupacao && (
                            <NavLink
                              to="/processamento/editais-ocupacao-funcoes"
                              onClick={() => setOcupacaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isEditalOcupacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <CalendarClock
                                className={`w-4 h-4 shrink-0 ${isEditalOcupacaoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Editais de Ocupação de Funções</span>
                            </NavLink>
                          )}
                          {canViewGestaoInscritos && (
                            <NavLink
                              to="/processamento/gestao-inscritos-edital"
                              onClick={() => setOcupacaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isGestaoInscritosActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <UserCog
                                className={`w-4 h-4 shrink-0 ${isGestaoInscritosActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span className="truncate">Gestão de Inscritos por Edital</span>
                            </NavLink>
                          )}
                          {canViewInscricaoOcupacao && (
                            <NavLink
                              to="/processamento/inscricao-ocupacao-funcoes"
                              onClick={() => setOcupacaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isInscricaoOcupacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <PenLine
                                className={`w-4 h-4 shrink-0 ${isInscricaoOcupacaoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span className="truncate">
                                Inscrição e Manifestação de Interesse na Ocupação de Funções
                              </span>
                            </NavLink>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setOcupacaoExpanded((prev) => !prev)
                        }}
                        title="Ocupação de Funções"
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isOcupacaoGrupoActive
                            ? 'text-primary font-semibold bg-primary/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ClipboardCheck
                            className={`w-5 h-5 shrink-0 ${isOcupacaoGrupoActive ? 'text-primary' : 'text-slate-500'}`}
                          />
                          <span className="truncate">Ocupação de Funções</span>
                        </div>
                        {ocupacaoExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Submenu de Ocupação de Funções */}
                      {ocupacaoExpanded && (
                        <div className="mt-1 ml-4 pl-3 border-l-2 border-slate-200 space-y-1 py-1">
                          {canViewEditalOcupacao && (
                            <NavLink
                              to="/processamento/editais-ocupacao-funcoes"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Editais de Ocupação de Funções"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isEditalOcupacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <CalendarClock
                                className={`w-3.5 h-3.5 shrink-0 ${isEditalOcupacaoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Editais de Ocupação de Funções</span>
                            </NavLink>
                          )}
                          {canViewGestaoInscritos && (
                            <NavLink
                              to="/processamento/gestao-inscritos-edital"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Gestão de Inscritos por Edital"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isGestaoInscritosActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <UserCog
                                className={`w-3.5 h-3.5 shrink-0 ${isGestaoInscritosActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Gestão de Inscritos por Edital</span>
                            </NavLink>
                          )}
                          {canViewInscricaoOcupacao && (
                            <NavLink
                              to="/processamento/inscricao-ocupacao-funcoes"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Inscrição e Manifestação de Interesse na Ocupação de Funções"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isInscricaoOcupacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <PenLine
                                className={`w-3.5 h-3.5 shrink-0 ${isInscricaoOcupacaoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">
                                Inscrição e Manifestação de Interesse na Ocupação de Funções
                              </span>
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                {/* Item 4.6: Distribuição */}
                {showDistribuicao &&
                  (collapsed ? (
                    <Popover
                      open={distribuicaoPopoverOpen}
                      onOpenChange={setDistribuicaoPopoverOpen}
                    >
                      <Tooltip open={distribuicaoPopoverOpen ? false : undefined}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Distribuição"
                              className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors cursor-pointer outline-none ${
                                isDistribuicaoGrupoActive
                                  ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                                  : distribuicaoPopoverOpen
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-5 h-5 ${isDistribuicaoGrupoActive ? 'text-primary' : 'text-slate-600'}`}
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          Distribuição
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        side="right"
                        align="start"
                        sideOffset={12}
                        className="w-64 p-2 rounded-xl shadow-lg border border-slate-200 bg-white"
                      >
                        <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-primary" />
                            Distribuição
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">
                            Menu
                          </span>
                        </div>
                        <div className="space-y-1">
                          {canViewDistribuicao && (
                            <NavLink
                              to="/cadastros-mestres/distribuicao"
                              onClick={() => setDistribuicaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isDistribuicaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-4 h-4 shrink-0 ${isDistribuicaoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Distribuição</span>
                            </NavLink>
                          )}
                          {canViewExcedentes && (
                            <NavLink
                              to="/cadastros-mestres/excedentes-distribuicao"
                              onClick={() => setDistribuicaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isExcedentesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-4 h-4 shrink-0 ${isExcedentesActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Excedentes da Distribuição</span>
                            </NavLink>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setDistribuicaoExpanded((prev) => !prev)
                        }}
                        title="Distribuição"
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isDistribuicaoGrupoActive
                            ? 'text-primary font-semibold bg-primary/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Users
                            className={`w-5 h-5 shrink-0 ${isDistribuicaoGrupoActive ? 'text-primary' : 'text-slate-500'}`}
                          />
                          <span className="truncate">Distribuição</span>
                        </div>
                        {distribuicaoExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Submenu de Distribuição */}
                      {distribuicaoExpanded && (
                        <div className="mt-1 ml-4 pl-3 border-l-2 border-slate-200 space-y-1 py-1">
                          {canViewDistribuicao && (
                            <NavLink
                              to="/cadastros-mestres/distribuicao"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Distribuição"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isDistribuicaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-3.5 h-3.5 shrink-0 ${isDistribuicaoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Distribuição</span>
                            </NavLink>
                          )}
                          {canViewExcedentes && (
                            <NavLink
                              to="/cadastros-mestres/excedentes-distribuicao"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Excedentes da Distribuição"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isExcedentesActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <Users
                                className={`w-3.5 h-3.5 shrink-0 ${isExcedentesActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Excedentes da Distribuição</span>
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                {/* Item 4.7: Movimentação */}
                {showMovimentacao &&
                  (collapsed ? (
                    <Popover
                      open={movimentacaoPopoverOpen}
                      onOpenChange={setMovimentacaoPopoverOpen}
                    >
                      <Tooltip open={movimentacaoPopoverOpen ? false : undefined}>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Movimentação"
                              className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors cursor-pointer outline-none ${
                                isMovimentacaoGrupoActive
                                  ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                                  : movimentacaoPopoverOpen
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowLeftRight
                                className={`w-5 h-5 ${isMovimentacaoGrupoActive ? 'text-primary' : 'text-slate-600'}`}
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs font-medium">
                          Movimentação
                        </TooltipContent>
                      </Tooltip>
                      <PopoverContent
                        side="right"
                        align="start"
                        sideOffset={12}
                        className="w-64 p-2 rounded-xl shadow-lg border border-slate-200 bg-white"
                      >
                        <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 tracking-tight flex items-center gap-1.5">
                            <ArrowLeftRight className="w-3.5 h-3.5 text-primary" />
                            Movimentação
                          </span>
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">
                            Menu
                          </span>
                        </div>
                        <div className="space-y-1">
                          {canViewEditaisMovimentacao && (
                            <NavLink
                              to="/cadastros-mestres/editais-movimentacao"
                              onClick={() => setMovimentacaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isEditaisMovimentacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <FileText
                                className={`w-4 h-4 shrink-0 ${isEditaisMovimentacaoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span>Editais de Movimentação</span>
                            </NavLink>
                          )}
                          {canViewInscricaoMovimentacao && (
                            <NavLink
                              to="/processamento/inscricao-movimentacao"
                              onClick={() => setMovimentacaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isInscricaoMovimentacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ClipboardCheck
                                className={`w-4 h-4 shrink-0 ${isInscricaoMovimentacaoActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span className="truncate">
                                Inscrição para Processo de Movimentação
                              </span>
                            </NavLink>
                          )}
                          {canViewManifestacaoInteresse && (
                            <NavLink
                              to="/processamento/manifestacao-interesse"
                              onClick={() => setMovimentacaoPopoverOpen(false)}
                              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isManifestacaoInteresseActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <HandHeart
                                className={`w-4 h-4 shrink-0 ${isManifestacaoInteresseActive ? 'text-white' : 'text-slate-500'}`}
                              />
                              <span className="truncate">
                                Manifestação de Interesse na Movimentação
                              </span>
                            </NavLink>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setMovimentacaoExpanded((prev) => !prev)
                        }}
                        title="Movimentação"
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          isMovimentacaoGrupoActive
                            ? 'text-primary font-semibold bg-primary/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ArrowLeftRight
                            className={`w-5 h-5 shrink-0 ${isMovimentacaoGrupoActive ? 'text-primary' : 'text-slate-500'}`}
                          />
                          <span className="truncate">Movimentação</span>
                        </div>
                        {movimentacaoExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {/* Submenu de Movimentação */}
                      {movimentacaoExpanded && (
                        <div className="mt-1 ml-4 pl-3 border-l-2 border-slate-200 space-y-1 py-1">
                          {canViewEditaisMovimentacao && (
                            <NavLink
                              to="/cadastros-mestres/editais-movimentacao"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Editais de Movimentação"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isEditaisMovimentacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <FileText
                                className={`w-3.5 h-3.5 shrink-0 ${isEditaisMovimentacaoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">Editais de Movimentação</span>
                            </NavLink>
                          )}
                          {canViewInscricaoMovimentacao && (
                            <NavLink
                              to="/processamento/inscricao-movimentacao"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Inscrição para Processo de Movimentação"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isInscricaoMovimentacaoActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <ClipboardCheck
                                className={`w-3.5 h-3.5 shrink-0 ${isInscricaoMovimentacaoActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">
                                Inscrição para Processo de Movimentação
                              </span>
                            </NavLink>
                          )}
                          {canViewManifestacaoInteresse && (
                            <NavLink
                              to="/processamento/manifestacao-interesse"
                              onClick={() => isMobile && setMobileSidebarOpen(false)}
                              title="Manifestação de Interesse na Movimentação"
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                isManifestacaoInteresseActive
                                  ? 'bg-primary text-white font-semibold shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <HandHeart
                                className={`w-3.5 h-3.5 shrink-0 ${isManifestacaoInteresseActive ? 'text-white' : 'text-slate-400'}`}
                              />
                              <span className="truncate">
                                Manifestação de Interesse na Movimentação
                              </span>
                            </NavLink>
                          )}
                        </div>
                      )}
                    </div>
                  ))}

                {/* Item 5: Central de Ajuda — sempre o ÚLTIMO item do Menu Principal */}
                {canViewCentralAjuda &&
                  (collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <NavLink
                          to="/central-ajuda"
                          title="Central de Ajuda"
                          aria-label="Central de Ajuda"
                          className={`flex items-center justify-center w-11 h-11 mx-auto rounded-lg transition-colors ${
                            isCentralAjudaActive
                              ? 'bg-primary/10 text-primary shadow-xs ring-1 ring-primary/25'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <LifeBuoy
                            className={`w-5 h-5 ${isCentralAjudaActive ? 'text-primary' : 'text-slate-600'}`}
                          />
                        </NavLink>
                      </TooltipTrigger>
                      <TooltipContent side="right" className="text-xs font-medium">
                        Central de Ajuda
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <NavLink
                      to="/central-ajuda"
                      onClick={() => isMobile && setMobileSidebarOpen(false)}
                      title="Central de Ajuda"
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                        isCentralAjudaActive
                          ? 'bg-primary/10 text-primary font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <LifeBuoy
                        className={`w-5 h-5 shrink-0 ${isCentralAjudaActive ? 'text-primary' : 'text-slate-500'}`}
                      />
                      <span>Central de Ajuda</span>
                    </NavLink>
                  ))}
              </nav>
            </div>
          </div>

          {/* Rodapé da Sidebar: Informações do Usuário e Logout */}
          <div className="p-3 border-t border-slate-200 bg-slate-50/70 shrink-0">
            {collapsed ? (
              <div className="flex flex-col items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 cursor-default">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-xs">
                    <p className="font-semibold text-slate-800">{user.email}</p>
                    <p className="text-[11px] text-slate-500">Sessão Autenticada</p>
                  </TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleSignOut}
                      aria-label="Encerrar Sessão"
                      className="w-9 h-9 text-slate-500 hover:text-destructive hover:bg-red-50"
                    >
                      <LogOut className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-xs">
                    Encerrar Sessão
                  </TooltipContent>
                </Tooltip>

                <div className="pt-1 w-full border-t border-slate-200/60 flex justify-center">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsSidebarCollapsed(false)}
                        aria-label="Expandir menu lateral"
                        className="w-9 h-9 text-slate-400 hover:text-primary hover:bg-primary/10"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="text-xs">
                      Expandir menu lateral
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 px-2 py-1">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      isAdmin ? 'bg-purple-100 text-purple-700' : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {isAdmin ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <UserCog className="w-4 h-4 text-primary" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-800 truncate" title={user.email}>
                      {user.email}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 truncate flex items-center gap-1">
                      <span>Perfil:</span>
                      <strong className={isAdmin ? 'text-purple-700' : 'text-primary'}>
                        {perfil || 'Operador'}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={handleSignOut}
                    className="flex-1 justify-center gap-2 text-xs"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Encerrar Sessão
                  </Button>
                  {!isMobile && (
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setIsSidebarCollapsed(true)}
                      title="Recolher menu lateral"
                      aria-label="Recolher menu lateral"
                      className="h-8 w-8 shrink-0 text-slate-500 hover:text-slate-800"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </TooltipProvider>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* 1. SIDEBAR DESKTOP */}
      <aside
        className={`hidden md:flex flex-col shrink-0 sticky top-0 h-screen z-30 transition-all duration-200 ${
          isSidebarCollapsed ? 'w-16 min-w-16 max-w-16' : 'w-64 min-w-64 max-w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* 2. SIDEBAR MOBILE (Drawer com overlay) */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white z-10 shadow-xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* 3. ÁREA DE CONTEÚDO PRINCIPAL (Main Layout) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Barra superior / Topbar com header contextual */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20 h-16 flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            {/* Botão de recolher/expandir sidebar no desktop quando recolhida (ou para fácil acesso) */}
            {isSidebarCollapsed && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsSidebarCollapsed(false)}
                className="hidden md:flex h-9 w-9 text-slate-600 hover:text-slate-900"
                title="Expandir menu lateral"
                aria-label="Expandir menu lateral"
              >
                <PanelLeftOpen className="w-5 h-5" />
              </Button>
            )}

            {/* Botão de abrir menu no mobile */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden h-9 w-9 text-slate-700"
              aria-label="Abrir barra lateral"
            >
              <Menu className="w-5 h-5" />
            </Button>

            {/* Breadcrumb contextual simples da rota ativa */}
            <div className="flex items-center text-sm font-medium text-slate-600">
              <span className="hidden sm:inline text-slate-400">Sistema</span>
              <span className="hidden sm:inline mx-2 text-slate-300">/</span>
              {isPainelActive && (
                <span className="text-slate-900 font-semibold">Painel de Início</span>
              )}
              {isApoioActive && (
                <>
                  <span className="text-slate-600">Cadastros de Apoio</span>
                  <span className="mx-2 text-slate-300">/</span>
                  <span className="text-primary font-semibold">
                    {isAnosSeriesActive
                      ? 'Ano/Série'
                      : isEtapasActive
                        ? 'Etapas'
                        : isFuncoesActive
                          ? 'Funções'
                          : isEspecializacoesActive
                            ? 'Especializações'
                            : isGeneroActive
                              ? 'Gênero'
                              : isEtniaActive
                                ? 'Etnia'
                                : isEstadoCivilActive
                                  ? 'Estado Civil'
                                  : isTiposDocumentoActive
                                    ? 'Tipos de Documento'
                                    : 'Cargos'}
                  </span>{' '}
                </>
              )}
              {isMestresActive && (
                <>
                  <span className="text-slate-600">Cadastros Mestres</span>
                  <span className="mx-2 text-slate-300">/</span>
                  <span className="text-primary font-semibold">
                    {isImportacaoVagasActive
                      ? 'Importação de Vagas'
                      : isImportacaoProfissionaisActive
                        ? 'Importação de Profissionais'
                        : isMigracaoVagasActive
                          ? 'Migração de Vagas'
                          : isVagasActive
                            ? 'Cadastro de Vagas'
                            : isConfigRhActive
                              ? 'Configuração de Vagas por Nível'
                              : isPorteEscolaActive
                                ? 'Porte da Escola por Ano Letivo'
                                : isProfissionaisActive
                                  ? 'Profissionais'
                                  : isTurmasActive
                                    ? 'Turmas'
                                    : 'Unidades escolares'}
                  </span>
                </>
              )}
              {isDistribuicaoGrupoActive && (
                <>
                  <span className="text-slate-600">Distribuição</span>
                  <span className="mx-2 text-slate-300">/</span>
                  <span className="text-primary font-semibold">
                    {isDistribuicaoActive ? 'Distribuição' : 'Excedentes da Distribuição'}
                  </span>
                </>
              )}
              {isMovimentacaoGrupoActive && (
                <>
                  <span className="text-slate-600">Movimentação</span>
                  <span className="mx-2 text-slate-300">/</span>
                  <span className="text-primary font-semibold">
                    {isInscricaoMovimentacaoActive
                      ? 'Inscrição para Processo de Movimentação'
                      : isManifestacaoInteresseActive
                        ? 'Manifestação de Interesse na Movimentação'
                        : 'Editais de Movimentação'}
                  </span>
                </>
              )}
              {isAdministracaoActive && (
                <>
                  <span className="text-slate-600">Administração do sistema</span>
                  <span className="mx-2 text-slate-300">/</span>
                  <span className="text-primary font-semibold">
                    {isLimpezaBancoActive
                      ? 'Rotina de Limpeza do Banco de Dados'
                      : isAuditoriaActive
                        ? 'Auditoria'
                        : isContasEmailActive
                          ? 'Contas de Email'
                          : 'Usuários'}
                  </span>
                </>
              )}{' '}
              {isOcupacaoGrupoActive && (
                <>
                  <span className="text-slate-600">Ocupação de Funções</span>
                  <span className="mx-2 text-slate-300">/</span>
                  <span className="text-primary font-semibold">
                    {isEditalOcupacaoActive
                      ? 'Editais de Ocupação de Funções'
                      : isInscricaoOcupacaoActive
                        ? 'Inscrição e Manifestação de Interesse na Ocupação de Funções'
                        : 'Gestão de Inscritos por Edital'}
                  </span>
                </>
              )}
              {isCentralAjudaActive && (
                <span className="text-slate-900 font-semibold">Central de Ajuda</span>
              )}
            </div>
          </div>

          {/* Lado direito da barra superior: Indicador de status & Perfil */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full border border-slate-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-medium text-slate-700">{user.email}</span>
            </div>

            <Button size="sm" onClick={handleSignOut} className="text-xs gap-1.5">
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </Button>
          </div>
        </header>

        {/* Conteúdo da página atual */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>

        {/* Rodapé sutil */}
        <footer className="bg-white border-t border-slate-200 py-3.5 px-4 sm:px-6 text-center text-xs text-slate-500 mt-auto">
          Sistema de Gestão de Porte de Escolas &copy; {new Date().getFullYear()} — Plataforma
          Administrativa
        </footer>
      </div>
    </div>
  )
}
