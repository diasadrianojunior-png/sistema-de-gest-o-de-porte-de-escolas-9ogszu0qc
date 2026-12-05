import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/hooks/use-auth'
import Index from './pages/Index'
import Login from './pages/Login'
import Painel from './pages/Painel'
import CadastrosApoio from './pages/CadastrosApoio'
import Cargos from './pages/Cargos'
import Funcoes from './pages/Funcoes'
import Etapas from './pages/Etapas'
import AnosSeries from './pages/AnosSeries'
import Especializacoes from './pages/Especializacoes'
import Genero from './pages/Genero'
import Etnia from './pages/Etnia'
import TiposDocumento from './pages/TiposDocumento'
import EstadoCivil from './pages/EstadoCivil'
import ConfigRhNivelPage from './pages/ConfigRhNivel'
import VagasPage from './pages/Vagas'
import GeraListaVagasAbertas from './pages/GeraListaVagasAbertas'
import CadastrosMestres from './pages/CadastrosMestres'
import Turmas from './pages/Turmas'
import Profissionais from './pages/Profissionais'
import PorteEscolaAnoPage from './pages/PorteEscolaAno'
import Administracao from './pages/Administracao'
import ContasEmail from './pages/ContasEmail'
import Auditoria from './pages/Auditoria'
import LimpezaBancoPage from './pages/LimpezaBanco'
import VinculaUsuarioUnidade from './pages/VinculaUsuarioUnidade'
import CentralAjuda from './pages/CentralAjuda'
import ExcedentesDistribuicao from './pages/ExcedentesDistribuicao'
import Distribuicao from './pages/Distribuicao'
import EditaisMovimentacao from './pages/EditaisMovimentacao'
import InscricaoMovimentacao from './pages/InscricaoMovimentacao'
import MigracaoVagas from './pages/MigracaoVagas'
import ManifestacaoInteresse from './pages/ManifestacaoInteresse'
import ImportacaoProfissionais from './pages/ImportacaoProfissionais'
import ImportacaoVagas from './pages/ImportacaoVagas'
import { EditalOcupacaoFuncoesPage } from './pages/EditalOcupacaoFuncoes'
import { InscricaoOcupacaoFuncoesPage } from './pages/InscricaoOcupacaoFuncoes'
import GestaoInscritosEditalPage from './pages/GestaoInscritosEdital'
import { RouteGuard } from './components/RouteGuard'
import { ErrorBoundary } from './components/ErrorBoundary'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        {/* Barreira global: um erro de execução em qualquer rota exibe
            mensagem amigável com recarregamento em vez de tela branca */}
        <ErrorBoundary>
          <Routes>
            {/* Rota pública de Login */}
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<Index />} />

            {/* Rotas protegidas dentro do Layout */}
            <Route element={<Layout />}>
              <Route
                path="/painel"
                element={
                  <RouteGuard menuKey="painel">
                    <Painel />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres"
                element={
                  <RouteGuard menuKey="unidades_escolares">
                    <CadastrosMestres />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/turmas"
                element={
                  <RouteGuard menuKey="turmas">
                    <Turmas />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/profissionais"
                element={
                  <RouteGuard menuKey="profissionais">
                    <Profissionais />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/porte-escola"
                element={
                  <RouteGuard menuKey="porte_escola">
                    <PorteEscolaAnoPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/excedentes-distribuicao"
                element={
                  <RouteGuard menuKey="excedentes_distribuicao">
                    <ExcedentesDistribuicao />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/distribuicao"
                element={
                  <RouteGuard menuKey="distribuicao">
                    <Distribuicao />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/editais-movimentacao"
                element={
                  <RouteGuard menuKey="editais_movimentacao">
                    <EditaisMovimentacao />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/inscricao-movimentacao"
                element={
                  <RouteGuard menuKey="inscricao_movimentacao">
                    <InscricaoMovimentacao />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/migracao-vagas"
                element={
                  <RouteGuard menuKey="migracao_vagas">
                    <MigracaoVagas />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/manifestacao-interesse"
                element={
                  <RouteGuard menuKey="manifestacao_interesse">
                    <ManifestacaoInteresse />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/importacao-profissionais"
                element={
                  <RouteGuard menuKey="importacao_profissionais">
                    <ImportacaoProfissionais />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/importacao-vagas"
                element={
                  <RouteGuard menuKey="importacao_vagas">
                    <ImportacaoVagas />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/editais-ocupacao-funcoes"
                element={
                  <RouteGuard menuKey="editais_ocupacao_funcoes">
                    <EditalOcupacaoFuncoesPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/inscricao-ocupacao-funcoes"
                element={
                  <RouteGuard menuKey="inscricao_ocupacao_funcoes">
                    <InscricaoOcupacaoFuncoesPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/processamento/gestao-inscritos-edital"
                element={
                  <RouteGuard menuKey="gestao_inscritos_edital">
                    <GestaoInscritosEditalPage />
                  </RouteGuard>
                }
              />
              {/* ETAPA 1: Configuração de Vagas por Nível (movido para Cadastros Mestres) */}
              <Route
                path="/cadastros-mestres/configuracao-rh"
                element={
                  <RouteGuard menuKey="configuracao_rh">
                    <ConfigRhNivelPage />
                  </RouteGuard>
                }
              />
              {/* ETAPA 2: Cadastro de Vagas (movido para Cadastros Mestres) */}
              <Route
                path="/cadastros-mestres/vagas"
                element={
                  <RouteGuard menuKey="vagas">
                    <VagasPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-mestres/vagas/unidade/:unidadeId"
                element={
                  <RouteGuard menuKey="vagas">
                    <VagasPage />
                  </RouteGuard>
                }
              />
              {/* Gera Lista de Vagas Abertas (último item do grupo Cadastros Mestres) */}
              <Route
                path="/cadastros-mestres/gera-lista-vagas-abertas"
                element={
                  <RouteGuard menuKey="gera_lista_vagas_abertas">
                    <GeraListaVagasAbertas />
                  </RouteGuard>
                }
              />

              {/* Redirecionamentos de compatibilidade para os caminhos antigos de vagas */}
              <Route
                path="/cadastros-apoio/configuracao-rh"
                element={<Navigate to="/cadastros-mestres/configuracao-rh" replace />}
              />
              <Route
                path="/cadastros-apoio/vagas"
                element={<Navigate to="/cadastros-mestres/vagas" replace />}
              />
              <Route
                path="/cadastros-apoio/crh"
                element={<Navigate to="/cadastros-mestres/configuracao-rh" replace />}
              />
              <Route
                path="/cadastros-apoio/care"
                element={<Navigate to="/cadastros-mestres/configuracao-rh" replace />}
              />

              {/* Cadastros de Apoio */}
              <Route path="/cadastros-apoio" element={<CadastrosApoio />} />
              <Route
                path="/cadastros-apoio/cargos"
                element={
                  <RouteGuard menuKey="cargos">
                    <Cargos />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/funcoes"
                element={
                  <RouteGuard menuKey="funcoes">
                    <Funcoes />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/etapas"
                element={
                  <RouteGuard menuKey="etapas">
                    <Etapas />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/anos-series"
                element={
                  <RouteGuard menuKey="anos_series">
                    <AnosSeries />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/especializacoes"
                element={
                  <RouteGuard menuKey="especializacoes">
                    <Especializacoes />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/genero"
                element={
                  <RouteGuard menuKey="genero">
                    <Genero />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/etnia"
                element={
                  <RouteGuard menuKey="etnia">
                    <Etnia />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/estado-civil"
                element={
                  <RouteGuard menuKey="estado_civil">
                    <EstadoCivil />
                  </RouteGuard>
                }
              />
              <Route
                path="/cadastros-apoio/tipos-documento"
                element={
                  <RouteGuard menuKey="tipos_documento">
                    <TiposDocumento />
                  </RouteGuard>
                }
              />

              {/* Submenus da Administração do Sistema */}
              <Route
                path="/administracao/usuarios"
                element={
                  <RouteGuard menuKey="usuarios">
                    <Administracao />
                  </RouteGuard>
                }
              />
              <Route
                path="/administracao/contas-email"
                element={
                  <RouteGuard menuKey="contas_email">
                    <ContasEmail />
                  </RouteGuard>
                }
              />
              <Route
                path="/administracao/auditoria"
                element={
                  <RouteGuard menuKey="auditoria">
                    <Auditoria />
                  </RouteGuard>
                }
              />
              <Route
                path="/administracao/limpeza-banco"
                element={
                  <RouteGuard menuKey="limpeza_banco">
                    <LimpezaBancoPage />
                  </RouteGuard>
                }
              />
              <Route
                path="/administracao/vinculo-usuario-unidade"
                element={
                  <RouteGuard menuKey="vinculo_usuario_unidade">
                    <VinculaUsuarioUnidade />
                  </RouteGuard>
                }
              />
              {/* Rota legada /auditoria redirecionando para /administracao/auditoria */}
              <Route
                path="/auditoria"
                element={<Navigate to="/administracao/auditoria" replace />}
              />
              {/* Rota legada/atalho redirecionando para /administracao/usuarios */}
              <Route
                path="/administracao"
                element={<Navigate to="/administracao/usuarios" replace />}
              />
              <Route
                path="/administracao/permissoes"
                element={<Navigate to="/administracao/usuarios" replace />}
              />
            </Route>

            {/* Central de Ajuda — último item do Menu Principal */}
            <Route
              path="/central-ajuda"
              element={
                <RouteGuard menuKey="central_ajuda">
                  <CentralAjuda />
                </RouteGuard>
              }
            />

            {/* Rota 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </ErrorBoundary>
      </TooltipProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
