import { useEffect, useState, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { PaginacaoTabela, ITENS_POR_PAGINA_PADRAO } from '@/components/PaginacaoTabela'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Plus,
  Edit2,
  Trash2,
  Loader2,
  Search,
  UserCheck,
  Mail,
  Download,
  Building,
  Briefcase,
  Eye,
  CheckCircle2,
  HelpCircle,
  Calendar,
  Sparkles,
  Info,
  AlertTriangle,
  GraduationCap,
  Layers,
  Award,
  FileText,
  Paperclip,
  FileSearch,
} from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/use-auth'
import {
  getProfissionais,
  salvarProfissional,
  deleteProfissional,
  detectarVinculosVagaProfissional,
  getVagasPorUnidade,
  calcularClasseProfissional,
  determinarTipoVinculoVaga,
  validarEmailProfissional,
  VinculoVagaInput,
  VinculoVagaProfissional,
  InscricaoAnoInput,
} from '@/services/profissionais'
import {
  STATUS_PROFISSIONAL,
  rotuloStatusProfissional,
  normalizarCodigoSama,
  normalizarMatriculasAdmissoes,
  formatarCpf,
  normalizarCpf,
  validarCpfCompleto,
  validarCodigoSama,
  existeCodigoSama,
  existeMatriculaProfissional,
  validarMatriculasAdmissoes,
  validarStatusProfissional,
  ArquivoComprobatorio,
} from '@/services/profissionais'
import {
  validarArquivoComprobatorio,
  uploadArquivoComprobatorio,
  removerArquivoComprobatorio,
} from '@/services/profissionais-arquivos'
import { validarPeriodoFixacao, validarDiasAfastadoSemRemuneracao } from '@/services/profissionais'
import { PERIODOS_FIXACAO, Genero, Etnia, EstadoCivil } from '@/types/gestao-escolar'
import { getGeneros } from '@/services/generos'
import { getEtnias } from '@/services/etnias'
import { getEstadosCivis } from '@/services/estado-civil'
import { buscarProfissionaisPorConteudoArquivos } from '@/services/profissionais-indice'
import { supabase } from '@/lib/supabase/client'
import { exportarProfissionaisExcel } from '@/services/profissionais-export'
import { getUnidadesEscolares } from '@/services/unidades-escolares'

import { getCargos, getFuncoes } from '@/services/apoio'
import { getEspecializacoes } from '@/services/especializacoes'
import {
  InscricoesAnoProfissionalSection,
  LinhaInscricaoAnoForm,
} from '@/components/InscricoesAnoProfissionalSection'
import {
  Profissional,
  ProfissionalMatriculaAdmissao,
  UnidadeEscolar,
  Cargo,
  Funcao,
  VagaReal,
  ClasseProfissional,
  TipoVinculoVaga,
  Especializacao,
} from '@/types/gestao-escolar'

interface LinhaVinculoForm {
  idTemp: string
  vaga_id: string
  titular: boolean
  cargo_id: string
  tipo_vinculo: TipoVinculoVaga // 'CARGO' | 'FUNCAO'
}

/** Cor do badge do Status do Profissional na listagem e no detalhe. */
const corBadgeStatusProfissional = (status?: string | null): string => {
  switch (status) {
    case 'Fixado':
      return 'bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-100'
    case 'PS':
      return 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-100'
    case 'PSS':
      return 'bg-violet-100 text-violet-800 border-violet-300 hover:bg-violet-100'
    default:
      return 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-100'
  }
}

/** Rótulo amigável do papel do profissional na vaga (titular/ocupante). */
const rotuloPapelVinculoExclusao = (papel: VinculoVagaProfissional['papel']): string => {
  if (papel === 'TITULAR') return 'Titular'
  if (papel === 'OCUPANTE') return 'Ocupante'
  return 'Titular e Ocupante'
}

export default function Profissionais() {
  const { isAdmin, canEdit } = useAuth()
  const canEditProfissionais = isAdmin || canEdit('profissionais')

  const [profissionais, setProfissionais] = useState<Profissional[]>([])
  const [unidades, setUnidades] = useState<UnidadeEscolar[]>([])
  const [cargos, setCargos] = useState<Cargo[]>([])
  // Funções com seus cargos vinculados (Cadastro de Funções): base do filtro de vagas de função
  const [funcoes, setFuncoes] = useState<Funcao[]>([])
  // Especializações do cadastro de apoio (Cadastros de Apoio › Especializações)
  const [especializacoes, setEspecializacoes] = useState<Especializacao[]>([])

  const [search, setSearch] = useState('')
  // Filtro "Buscar nos Arquivos Comprobatórios": palavras contidas nos PDFs anexados
  const [buscaArquivos, setBuscaArquivos] = useState<string>('')
  const [idsBuscaArquivos, setIdsBuscaArquivos] = useState<string[] | null>(null)
  const [buscandoArquivos, setBuscandoArquivos] = useState(false)
  const [filtroUnidade, setFiltroUnidade] = useState<string>('todas')
  const [filtroClasse, setFiltroClasse] = useState<string>('todas')
  const [filtroClassificacao, setFiltroClassificacao] = useState<string>('todas')
  const [paginaAtual, setPaginaAtual] = useState<number>(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Modais de Criação / Edição
  const [openDialog, setOpenDialog] = useState(false)
  const [editingProfissional, setEditingProfissional] = useState<Profissional | null>(null)
  const [formNome, setFormNome] = useState('')
  // CPF do Profissional: OBRIGATÓRIO e ÚNICO — campo posicionado LOGO APÓS o Nome
  const [formCpf, setFormCpf] = useState('')
  // E-mail do Profissional: campo opcional, posicionado após o CPF
  const [formEmailProfissional, setFormEmailProfissional] = useState('')
  // Código do Profissional no SAMA: OBRIGATÓRIO e ÚNICO entre os profissionais
  const [formCodigoSama, setFormCodigoSama] = useState('')
  // Período de Fixação: OBRIGATÓRIO — Manhã | Tarde | Integral | Noite
  const [formPeriodoFixacao, setFormPeriodoFixacao] = useState<string>('')
  // Número de dias afastado sem remuneração: OPCIONAL, numérico (vazio = sem valor)
  const [formDiasAfastado, setFormDiasAfastado] = useState<string>('')
  // Pares Matrícula + Data de Admissão: OBRIGATÓRIO (ao menos um par, cada
  // matrícula com a sua própria Data de Admissão, sem repetição de matrícula)
  const [formMatriculasAdmissoes, setFormMatriculasAdmissoes] = useState<
    ProfissionalMatriculaAdmissao[]
  >([{ matricula: '', data_admissao: '' }])
  // Status do Profissional: OBRIGATÓRIO — Fixado | PS | PSS
  const [formStatus, setFormStatus] = useState<string>('')
  // Arquivo(s) Comprobatório(s) de Especialidade(s): anexos já salvos + novos a enviar
  const [formArquivosSalvos, setFormArquivosSalvos] = useState<ArquivoComprobatorio[]>([])
  const [formNovosArquivos, setFormNovosArquivos] = useState<File[]>([])
  const [arquivosRemovidos, setArquivosRemovidos] = useState<ArquivoComprobatorio[]>([])
  const [subindoArquivos, setSubindoArquivos] = useState(false)
  // Filtro por Status do Profissional na listagem
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [formDataNascimento, setFormDataNascimento] = useState('')
  const [formClasse, setFormClasse] = useState<ClasseProfissional>('Antigos na Rede')
  const [formClassificacaoConcurso, setFormClassificacaoConcurso] = useState('')
  const [formUnidadeId, setFormUnidadeId] = useState<string>('')
  const [formAtivo, setFormAtivo] = useState(true)
  const [formVinculos, setFormVinculos] = useState<LinhaVinculoForm[]>([])
  // Especialidade(s) do Profissional: opcional, múltipla (ids das Especializações)
  const [formEspecialidades, setFormEspecialidades] = useState<string[]>([])
  // Inscrições no Processo Seletivo por Ano Letivo (opcional, lista repetível)
  const [formInscricoes, setFormInscricoes] = useState<LinhaInscricaoAnoForm[]>([])
  // Informações Complementares (todos OPCIONAIS): catálogos e valores do formulário
  const [generos, setGeneros] = useState<Genero[]>([])
  const [etnias, setEtnias] = useState<Etnia[]>([])
  const [estadosCivis, setEstadosCivis] = useState<EstadoCivil[]>([])
  const [formGeneroId, setFormGeneroId] = useState<string>('')
  const [formEtniaId, setFormEtniaId] = useState<string>('')
  const [formEstadoCivilId, setFormEstadoCivilId] = useState<string>('')
  const [formFoneResidencial, setFormFoneResidencial] = useState<string>('')
  const [formFoneCelular, setFormFoneCelular] = useState<string>('')
  const [formFoneRecados, setFormFoneRecados] = useState<string>('')

  // Modal de Ajuda e Regras
  const [openAjuda, setOpenAjuda] = useState(false)

  // Vagas carregadas para a unidade escolar atualmente selecionada no formulário
  const [vagasDaUnidade, setVagasDaUnidade] = useState<VagaReal[]>([])
  const [carregandoVagasUnidade, setCarregandoVagasUnidade] = useState(false)

  // Modal de Visualização (Detalhe)
  const [viewingProfissional, setViewingProfissional] = useState<Profissional | null>(null)
  const [openViewDialog, setOpenViewDialog] = useState(false)

  // Modal de Exclusão
  const [deletingProfissional, setDeletingProfissional] = useState<Profissional | null>(null)
  // Vínculos do profissional com vagas (titular/ocupante), detectados ANTES da exclusão
  const [vinculosExclusao, setVinculosExclusao] = useState<VinculoVagaProfissional[]>([])
  const [carregandoVinculosExclusao, setCarregandoVinculosExclusao] = useState(false)

  // Modal de Confirmação de Substituição de Vaga Ocupada
  const [modalSubstituicaoOpen, setModalSubstituicaoOpen] = useState(false)
  const [conflitosSubstituicao, setConflitosSubstituicao] = useState<
    Array<{
      vagaId: string
      vagaCodigo: string
      vagaFuncao: string
      ocupanteAtualNome: string
    }>
  >([])

  const carregarDadosIniciais = async () => {
    try {
      setLoading(true)
      const [profsData, unidadesData, cargosData, funcoesData, especializacoesData] =
        await Promise.all([
          getProfissionais(),
          getUnidadesEscolares(),
          getCargos(),
          getFuncoes(),
          getEspecializacoes(),
        ])
      // Regra de vínculo usuário–unidade: Operador com vínculos vê apenas os
      // profissionais das suas unidades; admin e operador sem vínculo veem tudo.
      // A restrição já vem aplicada dentro dos serviços (getProfissionais e
      // getUnidadesEscolares); nada a refiltrar aqui.
      setProfissionais(profsData)
      setUnidades(unidadesData)
      setCargos(cargosData)
      setFuncoes(funcoesData)
      setEspecializacoes(especializacoesData)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar dados',
        description: err.message || 'Falha ao buscar profissionais.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    carregarDadosIniciais()
  }, [])

  // Catálogos do card Informações Complementares (carregados do banco, ordenados por nome)
  useEffect(() => {
    let ativo = true
    const porNome = <T extends { nome: string }>(lista: T[]) =>
      [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    Promise.all([getGeneros(), getEtnias(), getEstadosCivis()])
      .then(([g, e, ec]) => {
        if (!ativo) return
        setGeneros(porNome(g))
        setEtnias(porNome(e))
        setEstadosCivis(porNome(ec))
      })
      .catch((err: any) => {
        if (!ativo) return
        toast({
          title: 'Erro ao carregar catálogos',
          description: err?.message || 'Não foi possível carregar Gênero, Etnia e Estado Civil.',
          variant: 'destructive',
        })
      })
    return () => {
      ativo = false
    }
  }, [])

  // Carregar vagas da unidade escolar quando mudar a unidade selecionada no formulário
  useEffect(() => {
    if (!formUnidadeId) {
      setVagasDaUnidade([])
      return
    }

    let ativo = true
    const carregarVagas = async () => {
      try {
        setCarregandoVagasUnidade(true)
        const anoAtual = new Date().getFullYear()
        const anoValido = anoAtual >= 2020 && anoAtual <= 2040 ? anoAtual : 2026
        const vagas = await getVagasPorUnidade(formUnidadeId, anoValido)
        if (ativo) {
          setVagasDaUnidade(vagas)
        }
      } catch (err: any) {
        console.error('Erro ao carregar vagas da unidade:', err)
        toast({
          title: 'Erro ao carregar vagas',
          description: 'Não foi possível listar as vagas da unidade escolar selecionada.',
          variant: 'destructive',
        })
      } finally {
        if (ativo) setCarregandoVagasUnidade(false)
      }
    }

    carregarVagas()

    return () => {
      ativo = false
    }
  }, [formUnidadeId])

  // Tratar mudança da unidade escolar no formulário
  // Regra permanente de relacionamentos dinâmicos: limpamos vínculos incompatíveis
  const handleUnidadeChange = (novaUnidadeId: string) => {
    setFormUnidadeId(novaUnidadeId)
    // Se mudou de unidade escolar, limpa as vagas vinculadas ou redefine
    setFormVinculos([])
  }

  // Data de Admissão por linha do card de pares (uma data por matrícula).
  // A classe é derivada automaticamente a partir da PRIMEIRA matrícula informada
  // (mesma regra do serviço, que grava data_admissao = data da 1ª matrícula).
  const handleDataAdmissaoLinhaChange = (index: number, novaData: string) => {
    setFormMatriculasAdmissoes((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, data_admissao: novaData } : item)),
    )
    if (index === 0) {
      setFormClasse(calcularClasseProfissional(novaData))
    }
  }

  // Abrir modal de criação
  const handleOpenCreate = () => {
    setEditingProfissional(null)
    setFormNome('')
    setFormCpf('')
    setFormEmailProfissional('')
    setFormCodigoSama('')
    setFormPeriodoFixacao('')
    setFormDiasAfastado('')
    setFormMatriculasAdmissoes([{ matricula: '', data_admissao: '' }])
    setFormStatus('')
    setFormArquivosSalvos([])
    setFormNovosArquivos([])
    setArquivosRemovidos([])
    setFormDataNascimento('')
    setFormClasse('Antigos na Rede')
    setFormClassificacaoConcurso('')
    setFormUnidadeId('')
    setFormAtivo(true)
    setFormVinculos([])
    setFormEspecialidades([])
    setFormInscricoes([])
    setFormGeneroId('')
    setFormEtniaId('')
    setFormEstadoCivilId('')
    setFormFoneResidencial('')
    setFormFoneCelular('')
    setFormFoneRecados('')
    setVagasDaUnidade([])
    setOpenDialog(true)
  }

  // Abrir modal de edição
  const handleOpenEdit = async (prof: Profissional) => {
    setEditingProfissional(prof)
    setFormNome(prof.nome)
    setFormCpf(prof.cpf || '')
    setFormEmailProfissional(prof.email_profissional || '')
    setFormCodigoSama(prof.codigo_sama || '')
    setFormPeriodoFixacao(prof.periodo_fixacao || '')
    setFormDiasAfastado(
      prof.dias_afastado_sem_remuneracao === null ||
        prof.dias_afastado_sem_remuneracao === undefined
        ? ''
        : String(prof.dias_afastado_sem_remuneracao),
    )
    // Carga para edição: popula os pares Matrícula + Data de Admissão salvos;
    // fallback para profissionais antigos que só têm a lista de matrículas
    if (prof.matriculas_admissoes && prof.matriculas_admissoes.length > 0) {
      setFormMatriculasAdmissoes(
        prof.matriculas_admissoes.map((p) => ({
          matricula: p.matricula,
          data_admissao: p.data_admissao || '',
        })),
      )
    } else if (prof.matriculas && prof.matriculas.length > 0) {
      setFormMatriculasAdmissoes(
        prof.matriculas.map((m, idx) => ({
          matricula: m,
          data_admissao: idx === 0 ? prof.data_admissao || '' : '',
        })),
      )
    } else {
      setFormMatriculasAdmissoes([{ matricula: '', data_admissao: '' }])
    }
    setFormStatus(prof.status_profissional || '')
    setFormArquivosSalvos(prof.arquivos_comprobatorios || [])
    setFormNovosArquivos([])
    setArquivosRemovidos([])
    setFormDataNascimento(prof.data_nascimento || '')
    const classeDerivada =
      (prof.classe as ClasseProfissional) || calcularClasseProfissional(prof.data_admissao || '')
    setFormClasse(classeDerivada)
    setFormClassificacaoConcurso(prof.classificacao_concurso || '')
    setFormUnidadeId(prof.unidade_escolar_id)
    setFormAtivo(prof.ativo)
    // Especialidade(s) do Profissional: recarrega os vínculos salvos (N:N)
    setFormEspecialidades(
      (prof.especialidades || [])
        .map((e) => e.especializacao_id)
        .filter((idEsp): idEsp is string => Boolean(idEsp)),
    )

    // Inscrições no Processo Seletivo: recarrega as linhas salvas por Ano Letivo
    setFormInscricoes(
      (prof.inscricoes_ano || []).map((i) => ({
        idTemp: String(i.id || Math.random()),
        ano_letivo: i.ano_letivo,
        inscrito: Boolean(i.inscrito),
      })),
    )

    const linhasIniciais: LinhaVinculoForm[] = (prof.vagas_vinculadas || []).map((v) => {
      const tipo = determinarTipoVinculoVaga(v.vaga)
      return {
        idTemp: v.id || Math.random().toString(),
        vaga_id: v.vaga_id,
        // Função não tem titular, só ocupante
        titular: tipo === 'FUNCAO' ? false : Boolean(v.titular),
        cargo_id: v.cargo_id || '',
        tipo_vinculo: tipo,
      }
    })

    setFormVinculos(linhasIniciais)
    setFormGeneroId(prof.genero_id || '')
    setFormEtniaId(prof.etnia_id || '')
    setFormEstadoCivilId(prof.estado_civil_id || '')
    setFormFoneResidencial(prof.fone_residencial || '')
    setFormFoneCelular(prof.fone_celular || '')
    setFormFoneRecados(prof.fone_recados || '')
    setOpenDialog(true)
  }

  // Abrir visualização de detalhe
  const handleOpenView = (prof: Profissional) => {
    setViewingProfissional(prof)
    setOpenViewDialog(true)
  }

  // Adicionar outra linha de vaga vinculada
  const handleAdicionarVagaVinculo = () => {
    if (!formUnidadeId) {
      toast({
        title: 'Selecione uma Unidade Escolar',
        description: 'Primeiro selecione a unidade escolar para listar as vagas correspondentes.',
        variant: 'destructive',
      })
      return
    }

    setFormVinculos((prev) => [
      ...prev,
      {
        idTemp: Math.random().toString(),
        vaga_id: '',
        titular: true,
        cargo_id: '',
        tipo_vinculo: 'CARGO',
      },
    ])
  }

  // Remover linha de vínculo
  const handleRemoverVinculo = (index: number) => {
    setFormVinculos((prev) => prev.filter((_, idx) => idx !== index))
  }

  // Alterar o tipo da vaga (Cargo/Função) de uma linha.
  // Dependência dinâmica: ao trocar o tipo, a vaga selecionada e o cargo são limpos
  // para impedir vínculos inválidos (vaga de cargo misturada com escolha de função e vice-versa).
  const handleAlterarTipoVinculoLinha = (index: number, novoTipo: TipoVinculoVaga) => {
    setFormVinculos((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item
        if (item.tipo_vinculo === novoTipo) return item
        return {
          ...item,
          tipo_vinculo: novoTipo,
          vaga_id: '',
          cargo_id: '',
          titular: novoTipo === 'FUNCAO' ? false : item.titular,
        }
      }),
    )
  }

  // Alterar seleção de vaga de uma linha
  const handleAlterarVagaLinha = (index: number, novaVagaId: string) => {
    // Buscar a vaga selecionada
    const vagaSel = vagasDaUnidade.find((v) => v.id === novaVagaId)

    if (vagaSel) {
      // Verificação real de ocupação: se a vaga estiver OCUPADA por outro profissional
      const estaOcupadaPorOutro =
        vagaSel.status === 'OCUPADA' &&
        Boolean(vagaSel.servidor_id) &&
        vagaSel.servidor_id !== editingProfissional?.id

      if (estaOcupadaPorOutro) {
        const ocupante = vagaSel.nome_ocupante || 'Outro profissional'
        toast({
          title: 'Atenção: Vaga já Ocupada!',
          description: `A vaga "${vagaSel.codigo ? `${vagaSel.codigo} - ` : ''}${vagaSel.funcao}" já está ocupada por "${ocupante}". Ao salvar, será necessária a sua confirmação para substituir o ocupante.`,
          variant: 'destructive',
        })
      }
    }

    setFormVinculos((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item
        // O cargo (Ocupação) é escolhido ANTES da vaga e não é sobrescrito pela seleção;
        // em vínculos de FUNÇÃO não há cargo ocupado (função não tem titular, só ocupante).
        let cargoId = item.cargo_id
        if (item.tipo_vinculo === 'CARGO' && !cargoId && vagaSel) {
          // Fallback apenas quando o cargo ainda não foi escolhido
          if (vagaSel.cargo_id) {
            cargoId = vagaSel.cargo_id
          } else {
            const cargosLinha = vagaSel.configuracao_rh_linha?.cargos || []
            if (cargosLinha.length === 1 && cargosLinha[0].cargo_id) {
              cargoId = cargosLinha[0].cargo_id
            }
          }
        }
        if (item.tipo_vinculo === 'FUNCAO') cargoId = ''
        return {
          ...item,
          vaga_id: novaVagaId,
          cargo_id: cargoId,
        }
      }),
    )
  }

  // Alterar titularidade de uma linha
  const handleAlterarTitularLinha = (index: number, novoTitular: boolean) => {
    setFormVinculos((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, titular: novoTitular } : item)),
    )
  }

  // Alterar cargo/ocupação de uma linha.
  // Dependência dinâmica: ao mudar o cargo, a vaga selecionada é limpa porque a lista
  // de vagas de cargo é filtrada pelo cargo escolhido.
  const handleAlterarCargoLinha = (index: number, novoCargoId: string) => {
    setFormVinculos((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, cargo_id: novoCargoId, vaga_id: '' } : item,
      ),
    )
  }

  // Alternar uma especialidade na multi-seleção (adiciona se ausente, remove se presente)
  const handleToggleEspecialidade = (especializacaoId: string) => {
    setFormEspecialidades((prev) =>
      prev.includes(especializacaoId)
        ? prev.filter((idEsp) => idEsp !== especializacaoId)
        : [...prev, especializacaoId],
    )
  }

  // ===== Código SAMA / Pares Matrícula + Admissão / Status / Arquivos =====

  // Pares Matrícula + Data de Admissão: altera, adiciona e remove linhas
  // (mínimo de uma linha no formulário)
  const handleAlterarMatricula = (index: number, valor: string) => {
    setFormMatriculasAdmissoes((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, matricula: valor } : item)),
    )
  }

  const handleAdicionarMatricula = () => {
    setFormMatriculasAdmissoes((prev) => [...prev, { matricula: '', data_admissao: '' }])
  }

  const handleRemoverMatricula = (index: number) => {
    setFormMatriculasAdmissoes((prev) =>
      prev.length <= 1
        ? [{ matricula: '', data_admissao: '' }]
        : prev.filter((_, idx) => idx !== index),
    )
  }

  // Arquivo(s) Comprobatório(s): valida tipo/tamanho e adiciona à lista de novos anexos
  const handleAdicionarNovosArquivos = (novos: FileList | null) => {
    if (!novos || novos.length === 0) return
    for (const file of Array.from(novos)) {
      const erro = validarArquivoComprobatorio(file)
      if (erro) {
        toast({
          title: 'Arquivo não aceito',
          description: `${file.name}: ${erro}`,
          variant: 'destructive',
        })
        continue
      }
      setFormNovosArquivos((prev) => [...prev, file])
    }
  }

  const handleRemoverNovoArquivo = (index: number) => {
    setFormNovosArquivos((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleRemoverArquivoSalvo = (indice: number) => {
    const removido = formArquivosSalvos[indice]
    if (!removido) return
    setFormArquivosSalvos((prev) => prev.filter((_, idx) => idx !== indice))
    setArquivosRemovidos((prev) => [...prev, removido])
  }

  // Abre (visualiza/download) um arquivo comprobatório do bucket privado via URL assinada
  const handleAbrirArquivoComprobatorio = async (caminho: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('profissionais-comprobantes')
        .createSignedUrl(caminho, 600)
      if (error || !data?.signedUrl) {
        throw error || new Error('Falha ao gerar o link do arquivo.')
      }
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (e: any) {
      toast({
        title: 'Erro ao abrir arquivo',
        description: e?.message || 'Não foi possível abrir o arquivo comprobatório.',
        variant: 'destructive',
      })
    }
  }

  // Adicionar uma linha de inscrição no Processo Seletivo (ano e Sim/Não ainda em branco)
  const handleAdicionarInscricaoAno = () => {
    setFormInscricoes((prev) => [
      ...prev,
      { idTemp: Math.random().toString(), ano_letivo: null, inscrito: null },
    ])
  }

  // Remover linha de inscrição
  const handleRemoverInscricaoAno = (idTemp: string) => {
    setFormInscricoes((prev) => prev.filter((l) => l.idTemp !== idTemp))
  }

  // Alterar ano ou Sim/Não de uma linha. Ano já usado em outra linha é bloqueado com aviso.
  const handleAlterarInscricaoAno = (
    idTemp: string,
    campo: 'ano_letivo' | 'inscrito',
    valor: string,
  ) => {
    if (campo === 'ano_letivo') {
      const ano = Number(valor)
      const jaInformado = formInscricoes.some((l) => l.idTemp !== idTemp && l.ano_letivo === ano)
      if (jaInformado) {
        toast({
          title: 'Ano Letivo já informado',
          description: `O Ano Letivo ${ano} já está na lista de inscrições deste profissional. Escolha outro ano ou altere a linha existente.`,
          variant: 'destructive',
        })
        return
      }
    }

    setFormInscricoes((prev) =>
      prev.map((l) => {
        if (l.idTemp !== idTemp) return l
        return campo === 'ano_letivo'
          ? { ...l, ano_letivo: Number(valor) }
          : { ...l, inscrito: valor === 'sim' }
      }),
    )
  }

  // Executar a gravação final do profissional e seus vínculos
  const executarGravacaoProfissional = async (vinculosFinal: VinculoVagaInput[]) => {
    try {
      setSaving(true)

      // Arquivos Comprobatórios: os arquivos novos são enviados ao Storage ANTES
      // de gravar o profissional e mesclados com os anexos já persistidos (os
      // removidos nesta edição já saíram de formArquivosSalvos).
      let arquivosFinais: ArquivoComprobatorio[] = [...formArquivosSalvos]
      if (formNovosArquivos.length > 0) {
        setSubindoArquivos(true)
        try {
          for (const file of formNovosArquivos) {
            const salvo = await uploadArquivoComprobatorio(
              editingProfissional?.id ?? null,
              file,
              // Contexto para a auditoria de indexação: quem é o profissional
              {
                profissionalNome: formNome.trim(),
                profissionalCodigo: editingProfissional?.codigo || null,
              },
            )
            arquivosFinais = [...arquivosFinais, salvo]
          }
        } finally {
          setSubindoArquivos(false)
        }
      }

      await salvarProfissional({
        id: editingProfissional?.id,
        nome: formNome.trim(),
        cpf: normalizarCpf(formCpf),
        email_profissional: formEmailProfissional.trim() ? formEmailProfissional.trim() : null,
        unidade_escolar_id: formUnidadeId,
        ativo: formAtivo,
        // data_admissao gravada pelo serviço = data da PRIMEIRA matrícula (1º par)
        data_admissao:
          normalizarMatriculasAdmissoes(formMatriculasAdmissoes)[0]?.data_admissao || null,
        data_nascimento: formDataNascimento,
        classe: formClasse,
        classificacao_concurso: formClassificacaoConcurso,
        vagas: vinculosFinal,
        especialidades: formEspecialidades,
        // Período de Fixação / Dias Afastado: atributos novos (validação reexecutada
        // aqui para converter o texto do campo em número; erros já bloquearam antes)
        periodo_fixacao: formPeriodoFixacao.trim(),
        dias_afastado_sem_remuneracao: validarDiasAfastadoSemRemuneracao(formDiasAfastado).valor,
        // Informações Complementares (OPCIONAIS): vazio grava NULL
        genero_id: formGeneroId || null,
        etnia_id: formEtniaId || null,
        estado_civil_id: formEstadoCivilId || null,
        fone_residencial: formFoneResidencial.trim() || null,
        fone_celular: formFoneCelular.trim() || null,
        fone_recados: formFoneRecados.trim() || null,
        // Código SAMA / Pares Matrícula + Admissão / Status / Arquivos: atributos do formulário
        codigo_sama: normalizarCodigoSama(formCodigoSama),
        matriculas_admissoes: normalizarMatriculasAdmissoes(formMatriculasAdmissoes),
        status_profissional: formStatus,
        arquivos_comprobatorios: arquivosFinais,
        inscricoes_ano: formInscricoes
          .filter((l) => l.ano_letivo !== null && l.inscrito !== null)
          .map((l) => ({ ano_letivo: l.ano_letivo as number, inscrito: l.inscrito as boolean })),
      })

      toast({
        title: 'Sucesso',
        description: editingProfissional
          ? 'Profissional atualizado com sucesso!'
          : 'Profissional cadastrado com sucesso!',
      })

      setModalSubstituicaoOpen(false)
      setConflitosSubstituicao([])
      setOpenDialog(false)
      await carregarDadosIniciais()
    } catch (err: any) {
      console.error(err)
      toast({
        title: 'Erro ao salvar',
        description: err.message || 'Não foi possível salvar o cadastro do profissional.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  // Submeter formulário: valida e checa se há vagas ocupadas por outros profissionais
  const handleSaveProfissional = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formNome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do profissional.',
        variant: 'destructive',
      })
      return
    }

    // CPF do Profissional: OBRIGATÓRIO, com 11 dígitos, DÍGITO VERIFICADOR válido e ÚNICO entre os profissionais
    const resultadoCpf = await validarCpfCompleto(formCpf, editingProfissional?.id)
    if (resultadoCpf.erro) {
      toast({
        title: resultadoCpf.duplicado
          ? 'CPF já cadastrado para outro profissional'
          : resultadoCpf.dvInvalido
            ? 'CPF inválido'
            : 'CPF obrigatório',
        description: resultadoCpf.erro,
        variant: 'destructive',
      })
      return
    }

    // E-mail do Profissional: OPCIONAL; quando preenchido, valida o formato do e-mail
    const erroEmail = validarEmailProfissional(formEmailProfissional)
    if (erroEmail) {
      toast({
        title: 'E-mail do Profissional inválido',
        description: erroEmail,
        variant: 'destructive',
      })
      return
    }

    // Período de Fixação: OBRIGATÓRIO (Manhã | Tarde | Integral | Noite)
    const erroPeriodoFixacao = validarPeriodoFixacao(formPeriodoFixacao)
    if (erroPeriodoFixacao) {
      toast({
        title: 'Período de Fixação obrigatório',
        description: erroPeriodoFixacao,
        variant: 'destructive',
      })
      return
    }

    // Número de dias afastado sem remuneração: OPCIONAL, numérico, não negativo
    const resultadoDiasAfastado = validarDiasAfastadoSemRemuneracao(formDiasAfastado)
    if (resultadoDiasAfastado.erro) {
      toast({
        title: 'Número de dias afastado sem remuneração inválido',
        description: resultadoDiasAfastado.erro,
        variant: 'destructive',
      })
      return
    }

    // Código do Profissional no SAMA: OBRIGATÓRIO
    const erroSama = validarCodigoSama(formCodigoSama)
    if (erroSama) {
      toast({
        title: 'Código do Profissional no SAMA obrigatório',
        description: erroSama,
        variant: 'destructive',
      })
      return
    }

    // Código do Profissional no SAMA: ÚNICO entre os profissionais (case-insensitive)
    if (await existeCodigoSama(normalizarCodigoSama(formCodigoSama), editingProfissional?.id)) {
      toast({
        title: 'Código do Profissional no SAMA já cadastrado',
        description: `O código "${normalizarCodigoSama(formCodigoSama)}" já pertence a outro profissional. Informe um código único.`,
        variant: 'destructive',
      })
      return
    }

    // Pares Matrícula + Data de Admissão: OBRIGATÓRIO (ao menos um par),
    // sem repetição de matrícula e toda matrícula com a sua Data de Admissão
    const erroMatriculasAdmissoes = validarMatriculasAdmissoes(formMatriculasAdmissoes)
    if (erroMatriculasAdmissoes) {
      toast({
        title: 'Matrícula(s) e Data(s) de Admissão',
        description: erroMatriculasAdmissoes,
        variant: 'destructive',
      })
      return
    }

    // Pares normalizados (repetidas já descartadas pela normalização do serviço)
    const matriculasAdmissoesNormais = normalizarMatriculasAdmissoes(formMatriculasAdmissoes)
    const matriculasPreenchidas = formMatriculasAdmissoes
      .map((p) => (p.matricula || '').trim())
      .filter(Boolean)
    if (matriculasPreenchidas.length !== matriculasAdmissoesNormais.length) {
      toast({
        title: 'Matrícula repetida',
        description:
          'A mesma matrícula não pode ser informada mais de uma vez para o profissional.',
        variant: 'destructive',
      })
      return
    }

    // Matrícula(s): cada matrícula pertence a um único profissional
    const matriculaConflito = await existeMatriculaProfissional(
      matriculasAdmissoesNormais.map((p) => p.matricula),
      editingProfissional?.id,
    )
    if (matriculaConflito) {
      toast({
        title: 'Matrícula já vinculada a outro profissional',
        description: `A matrícula "${matriculaConflito}" já está cadastrada para outro profissional.`,
        variant: 'destructive',
      })
      return
    }

    // Status do Profissional: OBRIGATÓRIO (Fixado | PS | PSS)
    const erroStatus = validarStatusProfissional(formStatus)
    if (erroStatus) {
      toast({
        title: 'Status do Profissional obrigatório',
        description: erroStatus,
        variant: 'destructive',
      })
      return
    }

    // Arquivo(s) Comprobatório(s): obrigatório quando há especialidade selecionada
    if (
      formEspecialidades.length > 0 &&
      formArquivosSalvos.length + formNovosArquivos.length === 0
    ) {
      toast({
        title: 'Arquivo(s) Comprobatório(s) obrigatório(s)',
        description:
          'Há especialidade selecionada: anexe ao menos um documento comprobatório (ex.: Histórico Escolar, Certificado de Conclusão de Curso) antes de salvar.',
        variant: 'destructive',
      })
      return
    }

    if (!formDataNascimento.trim()) {
      toast({
        title: 'Data de Nascimento obrigatória',
        description: 'Informe a Data de Nascimento do profissional.',
        variant: 'destructive',
      })
      return
    }

    if (!formClasse) {
      toast({
        title: 'Classe do Profissional obrigatória',
        description: 'Selecione a Classe do Profissional.',
        variant: 'destructive',
      })
      return
    }

    // Classificação no Concurso: obrigatória quando a Classe for "Novos na Rede",
    // opcional quando for "Antigos na Rede"
    if (formClasse === 'Novos na Rede' && !formClassificacaoConcurso.trim()) {
      toast({
        title: 'Classificação no Concurso obrigatória',
        description:
          'Para profissionais classificados como "Novos na Rede", a Classificação no Concurso é de preenchimento obrigatório.',
        variant: 'destructive',
      })
      return
    }

    if (!formUnidadeId) {
      toast({
        title: 'Unidade Escolar obrigatória',
        description: 'Selecione a unidade escolar do profissional.',
        variant: 'destructive',
      })
      return
    }

    // Inscrições no Processo Seletivo: cada linha precisa de Ano Letivo e Sim/Não, sem anos repetidos
    if (formInscricoes.some((l) => l.ano_letivo === null || l.inscrito === null)) {
      toast({
        title: 'Inscrição incompleta',
        description:
          'Informe o Ano Letivo e se o profissional está inscrito no Processo Seletivo em cada linha, ou remova a linha em branco.',
        variant: 'destructive',
      })
      return
    }

    const anosInscricao = formInscricoes.map((l) => l.ano_letivo)
    if (new Set(anosInscricao).size !== anosInscricao.length) {
      toast({
        title: 'Ano Letivo duplicado',
        description:
          'O mesmo Ano Letivo não pode aparecer mais de uma vez na inscrição do profissional.',
        variant: 'destructive',
      })
      return
    }

    // Validar duplicidade de vaga nas linhas de vínculo
    const vagasSelecionadas = formVinculos
      .map((v) => v.vaga_id)
      .filter((vId) => Boolean(vId && vId.trim()))

    const conjuntoVagas = new Set(vagasSelecionadas)
    if (conjuntoVagas.size !== vagasSelecionadas.length) {
      toast({
        title: 'Vagas duplicadas',
        description: 'A mesma vaga não pode ser selecionada mais de uma vez no mesmo profissional.',
        variant: 'destructive',
      })
      return
    }

    // Montar vínculos validados (função nunca é titular: função não tem titular, só ocupante)
    const vinculosFinal: VinculoVagaInput[] = formVinculos
      .filter((v) => Boolean(v.vaga_id && v.vaga_id.trim()))
      .map((v) => ({
        vaga_id: v.vaga_id,
        tipo_vinculo: v.tipo_vinculo,
        titular: v.tipo_vinculo === 'FUNCAO' ? false : Boolean(v.titular),
        cargo_id: v.cargo_id && v.cargo_id.trim() ? v.cargo_id : null,
      }))

    // Checar se há conflito de vagas ocupadas por outro profissional
    const conflitos: Array<{
      vagaId: string
      vagaCodigo: string
      vagaFuncao: string
      ocupanteAtualNome: string
    }> = []

    for (const vinc of vinculosFinal) {
      const vagaObj = vagasDaUnidade.find((v) => v.id === vinc.vaga_id)
      if (
        vagaObj &&
        vagaObj.status === 'OCUPADA' &&
        vagaObj.servidor_id &&
        vagaObj.servidor_id !== editingProfissional?.id
      ) {
        conflitos.push({
          vagaId: vagaObj.id,
          vagaCodigo: vagaObj.codigo || '',
          vagaFuncao: vagaObj.funcao,
          ocupanteAtualNome: vagaObj.nome_ocupante || 'Outro Profissional',
        })
      }
    }

    if (conflitos.length > 0) {
      // Exigir confirmação explícita do usuário
      setConflitosSubstituicao(conflitos)
      setModalSubstituicaoOpen(true)
      return
    }

    // Sem conflito: grava diretamente
    await executarGravacaoProfissional(vinculosFinal)
  }

  // Usuário confirmou a substituição no modal de alerta/confirmação
  const handleConfirmarSubstituicao = async () => {
    const vinculosFinal: VinculoVagaInput[] = formVinculos
      .filter((v) => Boolean(v.vaga_id && v.vaga_id.trim()))
      .map((v) => ({
        vaga_id: v.vaga_id,
        tipo_vinculo: v.tipo_vinculo,
        titular: v.tipo_vinculo === 'FUNCAO' ? false : Boolean(v.titular),
        cargo_id: v.cargo_id && v.cargo_id.trim() ? v.cargo_id : null,
      }))

    await executarGravacaoProfissional(vinculosFinal)
  }

  // Clique em "Excluir": detecta os vínculos do profissional com vagas (titular/ocupante)
  // ANTES de abrir a confirmação, para oferecer a conduta correta ao usuário.
  const handleSolicitarExclusao = async (prof: Profissional) => {
    setDeletingProfissional(prof)
    setVinculosExclusao([])
    setCarregandoVinculosExclusao(true)
    try {
      const vinculos = await detectarVinculosVagaProfissional(prof.id)
      setVinculosExclusao(vinculos)
    } catch (err: any) {
      console.error('Erro ao detectar vínculos do profissional com vagas:', err)
      toast({
        title: 'Não foi possível verificar os vínculos',
        description:
          'Não foi possível consultar as vagas vinculadas a este profissional. Tente novamente.',
        variant: 'destructive',
      })
      setDeletingProfissional(null)
    } finally {
      setCarregandoVinculosExclusao(false)
    }
  }

  // Confirmar exclusão
  const handleDeleteConfirm = async () => {
    if (!deletingProfissional) return

    try {
      setSaving(true)
      await deleteProfissional(deletingProfissional.id)
      toast({
        title: 'Removido',
        description:
          vinculosExclusao.length > 0
            ? `Profissional excluído e ${vinculosExclusao.length} vaga(s) liberada(s) (titular/ocupante), retornando ao status Aberta.`
            : 'Profissional excluído.',
      })
      setDeletingProfissional(null)
      await carregarDadosIniciais()
    } catch (err: any) {
      const msg = err?.message || ''
      const ehErroFk = msg.includes('foreign key') || msg.includes('vaga_profissional')
      toast({
        title: 'Erro ao excluir',
        description: ehErroFk
          ? 'Não foi possível liberar os vínculos deste profissional com as vagas. Verifique o Cadastro de Vagas e tente novamente.'
          : msg || 'Falha ao remover profissional.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  // Filtros e busca para listagem
  const profissionaisFiltrados = useMemo(() => {
    let lista = profissionais

    if (filtroUnidade && filtroUnidade !== 'todas') {
      lista = lista.filter((p) => p.unidade_escolar_id === filtroUnidade)
    }

    if (filtroClasse && filtroClasse !== 'todas') {
      lista = lista.filter((p) => {
        const classeEfetiva = p.classe || 'Antigos na Rede'
        return classeEfetiva === filtroClasse
      })
    }

    if (filtroClassificacao && filtroClassificacao !== 'todas') {
      lista = lista.filter((p) => {
        const val = (p.classificacao_concurso || '').trim()
        return filtroClassificacao === 'sem_classificacao' ? !val : val === filtroClassificacao
      })
    }

    if (filtroStatus && filtroStatus !== 'todos') {
      lista = lista.filter((p) => (p.status_profissional || '') === filtroStatus)
    }

    if (search.trim()) {
      const term = search.toLowerCase()
      lista = lista.filter((p) => {
        const codigo = (p.codigo || '').toLowerCase()
        const nome = (p.nome || '').toLowerCase()
        const unidadeNome = (p.unidade_escolar?.nome || '').toLowerCase()
        const classe = (p.classe || 'antigos na rede').toLowerCase()
        const classificacao = (p.classificacao_concurso || '').toLowerCase()
        return (
          codigo.includes(term) ||
          nome.includes(term) ||
          unidadeNome.includes(term) ||
          classe.includes(term) ||
          classificacao.includes(term)
        )
      })
    }

    // Filtro "Buscar nos Arquivos Comprobatórios": mantém só os profissionais
    // cujos PDFs anexados contêm as palavras buscadas (RPC tsvector pt-BR)
    if (idsBuscaArquivos !== null) {
      const ids = new Set(idsBuscaArquivos)
      lista = lista.filter((p) => ids.has(p.id))
    }

    return lista
  }, [
    profissionais,
    filtroUnidade,
    filtroClasse,
    filtroClassificacao,
    filtroStatus,
    search,
    idsBuscaArquivos,
  ])

  // Valores distintos de Classificação no Concurso para o filtro
  const classificacoesDisponiveis = useMemo(() => {
    const valores = new Set<string>()
    profissionais.forEach((p) => {
      const v = (p.classificacao_concurso || '').trim()
      if (v) valores.add(v)
    })
    return Array.from(valores).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [profissionais])

  // Paginação 10 registros por página (padrão PaginacaoTabela)
  const itensPorPagina = ITENS_POR_PAGINA_PADRAO
  const totalRegistros = profissionaisFiltrados.length
  const totalPaginas = Math.ceil(totalRegistros / itensPorPagina) || 1

  const profissionaisPaginados = useMemo(() => {
    const inicio = (paginaAtual - 1) * itensPorPagina
    return profissionaisFiltrados.slice(inicio, inicio + itensPorPagina)
  }, [profissionaisFiltrados, paginaAtual, itensPorPagina])

  // Filtro "Buscar nos Arquivos Comprobatórios": consulta a RPC
  // profissionais_busca_por_arquivos (tsvector pt-BR + GIN) e guarda os ids;
  // null = filtro inativo, [] = nenhum profissional tem as palavras nos anexos.
  useEffect(() => {
    const termo = buscaArquivos.trim()
    if (!termo) {
      setIdsBuscaArquivos(null)
      return
    }
    setBuscandoArquivos(true)
    let cancelado = false
    const timer = setTimeout(async () => {
      try {
        const ids = await buscarProfissionaisPorConteudoArquivos(termo)
        if (!cancelado) setIdsBuscaArquivos(ids)
      } catch (e) {
        if (!cancelado) setIdsBuscaArquivos([])
      } finally {
        if (!cancelado) setBuscandoArquivos(false)
      }
    }, 400)
    return () => {
      cancelado = true
      clearTimeout(timer)
    }
  }, [buscaArquivos])

  // Resetar página quando filtros mudarem
  useEffect(() => {
    setPaginaAtual(1)
  }, [search, filtroUnidade, filtroClasse, filtroClassificacao, filtroStatus, idsBuscaArquivos])

  // IDs das funções que possuem ao menos um cargo vinculado no Cadastro de Funções
  // (tabela funcao_cargos, carregada por getFuncoes)
  const idsFuncoesComCargosVinculados = useMemo(
    () => new Set(funcoes.filter((f) => (f.cargos_vinculados || []).length > 0).map((f) => f.id)),
    [funcoes],
  )

  // A vaga pertence ao cargo informado? (cargo direto da vaga ou da linha da Configuração de RH)
  const vagaPertenceAoCargo = (v: VagaReal, cargoId: string): boolean => {
    if (v.cargo_id) return v.cargo_id === cargoId
    const linha = v.configuracao_rh_linha
    if (!linha) return false
    if (linha.cargo_id) return linha.cargo_id === cargoId
    const cargosLinha = linha.cargos || []
    if (cargosLinha.length > 0) {
      return cargosLinha.some((lc) => lc.cargo_id === cargoId)
    }
    return false
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho da página */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Profissionais
            </h1>
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
              Cadastros Mestres
            </Badge>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Cadastro de profissionais, suas unidades escolares e vínculos com vagas de RH.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() =>
              exportarProfissionaisExcel(
                profissionais,
                `profissionais-${new Date().toISOString().slice(0, 10)}.csv`,
              )
            }
            className="border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-2"
            title="Exportar listagem de profissionais (Excel/CSV)"
          >
            <Download className="w-4 h-4 text-blue-600" />
            Exportar
          </Button>

          <Button
            variant="outline"
            onClick={() => setOpenAjuda(true)}
            className="border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-2"
          >
            <HelpCircle className="w-4 h-4 text-blue-600" />
            Ajuda e Regras
          </Button>

          {canEditProfissionais && (
            <Button
              onClick={handleOpenCreate}
              className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Novo Profissional
            </Button>
          )}
        </div>
      </div>

      {/* Cartão de Filtros e Busca */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="relative md:col-span-3">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Buscar por identificador (PRO-0001), nome, escola, classe ou classificação..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-white"
              />
            </div>

            <div className="relative md:col-span-3">
              <FileSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                aria-label="Buscar nos Arquivos Comprobatórios"
                placeholder="Buscar nos Arquivos Comprobatórios (palavras do PDF)..."
                value={buscaArquivos}
                onChange={(e) => setBuscaArquivos(e.target.value)}
                className="pl-9 bg-white"
              />
              {buscandoArquivos && (
                <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-blue-600" />
              )}
            </div>

            <div className="md:col-span-3">
              <Select value={filtroUnidade} onValueChange={setFiltroUnidade}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Todas as unidades escolares" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as Unidades Escolares</SelectItem>
                  {unidades.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Select value={filtroClasse} onValueChange={setFiltroClasse}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Todas as classes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as Classes</SelectItem>
                  <SelectItem value="Antigos na Rede">Antigos na Rede</SelectItem>
                  <SelectItem value="Novos na Rede">Novos na Rede</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Select value={filtroClassificacao} onValueChange={setFiltroClassificacao}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Todas as classificações" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as Classificações</SelectItem>
                  {classificacoesDisponiveis.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                  <SelectItem value="sem_classificacao">Sem Classificação no Concurso</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-2">
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="bg-white" aria-label="Filtrar por status do profissional">
                  <SelectValue placeholder="Todos os status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os Status</SelectItem>
                  {STATUS_PROFISSIONAL.map((st) => (
                    <SelectItem key={st} value={st}>
                      {rotuloStatusProfissional(st)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Listagem */}
      <Card className="border-slate-200 shadow-xs overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-200 py-3.5 px-4 sm:px-6">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-slate-800">
              Listagem de Profissionais
            </CardTitle>
            <span className="text-xs text-slate-500 font-medium">
              Total: {totalRegistros} {totalRegistros === 1 ? 'registro' : 'registros'}
            </span>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <p className="text-xs">Carregando profissionais...</p>
            </div>
          ) : totalRegistros === 0 ? (
            <div className="py-12 px-4 text-center text-slate-500">
              <p className="text-sm font-medium">Nenhum profissional encontrado.</p>
              <p className="text-xs text-slate-400 mt-1">
                {search || filtroUnidade !== 'todas'
                  ? 'Ajuste os filtros de busca para encontrar registros.'
                  : 'Clique em "+ Novo Profissional" para cadastrar o primeiro.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100/60 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4 w-28">Identificador</th>
                    <th className="py-3 px-4">Nome do Profissional</th>
                    <th className="py-3 px-4 w-36">CPF</th>
                    <th className="py-3 px-4 w-52">E-mail do Profissional</th>
                    <th className="py-3 px-4 w-36">Código SAMA</th>
                    <th className="py-3 px-4 w-32">Período de Fixação</th>
                    <th className="py-3 px-4 w-32">Dias Afastado sem Remuneração</th>
                    <th className="py-3 px-4 w-40">Matrícula(s)</th>
                    <th className="py-3 px-4 w-36">Classe</th>
                    <th className="py-3 px-4 w-44">Classificação no Concurso</th>
                    <th className="py-3 px-4">Especialidade(s)</th>
                    <th className="py-3 px-4">Unidade Escolar</th>
                    <th className="py-3 px-4">Vagas Vinculadas</th>
                    <th className="py-3 px-4 w-24 text-center">Status Profissional</th>
                    <th className="py-3 px-4 w-20 text-center">Situação</th>
                    <th className="py-3 px-4 w-28 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profissionaisPaginados.map((p) => {
                    const qtdVagas = p.vagas_vinculadas?.length || 0
                    const classeEfetiva = p.classe || 'Antigos na Rede'
                    const ehNovoNaRede = classeEfetiva === 'Novos na Rede'

                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">
                          {p.codigo || '—'}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>{p.nome}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {p.cpf ? (
                            <span className="text-xs font-mono">{formatarCpf(p.cpf)}</span>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700 max-w-[220px]">
                          {p.email_profissional ? (
                            <a
                              href={`mailto:${p.email_profissional}`}
                              className="inline-flex items-center gap-1.5 text-xs text-blue-700 hover:text-blue-900 hover:underline truncate"
                              title={p.email_profissional}
                            >
                              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{p.email_profissional}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {p.codigo_sama ? (
                            <span className="inline-flex items-center text-xs font-mono bg-slate-50 border border-slate-200 rounded-sm px-2 py-0.5">
                              {p.codigo_sama}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {p.periodo_fixacao ? (
                            <Badge
                              variant="outline"
                              className="bg-indigo-50 text-indigo-800 border-indigo-300 font-semibold text-xs"
                            >
                              {p.periodo_fixacao}
                            </Badge>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {p.dias_afastado_sem_remuneracao === null ||
                          p.dias_afastado_sem_remuneracao === undefined ? (
                            <span className="text-slate-400 italic text-xs">—</span>
                          ) : (
                            <span className="text-xs font-medium">
                              {String(p.dias_afastado_sem_remuneracao)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {(() => {
                            const pares =
                              p.matriculas_admissoes ||
                              (p.matriculas || []).map((m) => ({
                                matricula: m,
                                data_admissao: null as string | null,
                              }))
                            if (pares.length === 0) {
                              return <span className="text-slate-400 italic text-xs">—</span>
                            }
                            return (
                              <div className="flex items-center gap-1 flex-wrap">
                                {pares.slice(0, 2).map((par, idx) => (
                                  <span
                                    key={`${par.matricula}-${idx}`}
                                    className="inline-flex items-center gap-1 text-[11px] font-mono bg-slate-50 text-slate-700 border border-slate-200 rounded-sm px-2 py-0.5"
                                  >
                                    {par.matricula}
                                    {par.data_admissao && (
                                      <span className="font-sans text-[10px] text-slate-500">
                                        · {par.data_admissao.split('-').reverse().join('/')}
                                      </span>
                                    )}
                                  </span>
                                ))}
                                {pares.length > 2 && (
                                  <span className="text-[10px] text-slate-400">
                                    +{pares.length - 2} mais
                                  </span>
                                )}
                              </div>
                            )
                          })()}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            className={
                              ehNovoNaRede
                                ? 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-100 font-semibold text-xs'
                                : 'bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-100 font-semibold text-xs'
                            }
                            variant="outline"
                          >
                            {classeEfetiva}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {p.classificacao_concurso ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium bg-violet-50 text-violet-800 border border-violet-200 rounded-sm px-2 py-0.5">
                              {p.classificacao_concurso}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {(p.especialidades || []).length === 0 ? (
                            <span className="text-slate-400 italic text-xs">—</span>
                          ) : (
                            <div className="flex items-center gap-1 flex-wrap">
                              {p.especialidades!.slice(0, 2).map((esp) => (
                                <span
                                  key={esp.id || esp.especializacao_id}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium bg-teal-50 text-teal-800 border border-teal-200 rounded-sm px-2 py-0.5"
                                  title={
                                    (esp.especializacao?.classificacoes ?? []).join(', ') ||
                                    undefined
                                  }
                                >
                                  <Award className="w-3 h-3 text-teal-600 shrink-0" />
                                  {esp.especializacao?.nome || esp.especializacao_id}
                                </span>
                              ))}
                              {(p.especialidades || []).length > 2 && (
                                <span className="text-[10px] text-slate-400">
                                  +{(p.especialidades || []).length - 2} mais
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="flex items-center gap-1.5">
                            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{p.unidade_escolar?.nome || '—'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {qtdVagas === 0 ? (
                            <span className="text-slate-400 italic text-xs">Nenhuma vaga</span>
                          ) : (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge
                                variant="secondary"
                                className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold text-xs"
                              >
                                {qtdVagas} {qtdVagas === 1 ? 'vaga' : 'vagas'}
                              </Badge>
                              {p.vagas_vinculadas?.slice(0, 2).map((vin) => (
                                <span
                                  key={vin.id}
                                  className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-sm border border-slate-200 truncate max-w-[180px]"
                                  title={`${vin.vaga && determinarTipoVinculoVaga(vin.vaga) === 'FUNCAO' ? 'Função' : 'Cargo'}: ${vin.vaga?.funcao || 'Vaga'}${vin.titular ? ' (Titular)' : ' (Ocupante)'}`}
                                >
                                  {vin.vaga && determinarTipoVinculoVaga(vin.vaga) === 'FUNCAO'
                                    ? '[F] '
                                    : '[C] '}
                                  {vin.vaga?.funcao || 'Vaga'} {vin.titular ? '(Titular)' : ''}
                                </span>
                              ))}
                              {qtdVagas > 2 && (
                                <span className="text-[10px] text-slate-400">
                                  +{qtdVagas - 2} mais
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {p.status_profissional ? (
                            <Badge
                              variant="outline"
                              className={`${corBadgeStatusProfissional(p.status_profissional)} font-semibold text-xs`}
                            >
                              {rotuloStatusProfissional(p.status_profissional)}
                            </Badge>
                          ) : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {p.ativo ? (
                            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px]">
                              Ativo
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-slate-500 text-[11px]">
                              Inativo
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleOpenView(p)}
                              title="Visualizar detalhes"
                              className="h-8 w-8 text-slate-600 hover:text-slate-900"
                            >
                              <Eye className="w-4 h-4" />
                            </Button>

                            {canEditProfissionais && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleOpenEdit(p)}
                                  title="Editar profissional"
                                  className="h-8 w-8 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleSolicitarExclusao(p)}
                                  title="Excluir profissional"
                                  className="h-8 w-8 text-rose-600 hover:text-rose-800 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Paginação Padrão */}
          {totalRegistros > 0 && (
            <div className="border-t border-slate-200 p-4">
              <PaginacaoTabela
                paginaAtual={paginaAtual}
                totalRegistros={totalRegistros}
                itensPorPagina={itensPorPagina}
                onMudarPagina={setPaginaAtual}
                rotuloItens="profissionais"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Criação / Edição do Profissional */}
      <Dialog open={openDialog} onOpenChange={setOpenDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSaveProfissional}>
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-blue-600" />
                {editingProfissional ? 'Editar Profissional' : 'Novo Profissional'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preencha os dados do profissional e seus vínculos com as vagas da unidade escolar.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {/* Identificador automático */}
              {editingProfissional && (
                <div>
                  <Label className="text-xs text-slate-500">Identificador do Sistema</Label>
                  <div className="mt-1 font-mono font-bold text-sm text-blue-700 bg-blue-50 px-3 py-1.5 rounded-md border border-blue-200 inline-block">
                    {editingProfissional.codigo || 'PRO-0000'}
                  </div>
                </div>
              )}

              {/* Nome do Profissional */}
              <div>
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                  Nome do Profissional <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="nome"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder="Nome completo do profissional"
                  className="mt-1"
                  required
                />
              </div>

              {/* CPF do Profissional — OBRIGATÓRIO e ÚNICO, LOGO APÓS o Nome do Profissional */}
              <div>
                <Label htmlFor="cpf" className="text-xs font-semibold text-slate-700">
                  CPF do Profissional <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="cpf"
                  value={formCpf}
                  onChange={(e) => setFormCpf(e.target.value)}
                  onBlur={(e) => setFormCpf(formatarCpf(e.target.value))}
                  placeholder="000.000.000-00"
                  className="mt-1 bg-white"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={14}
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Campo obrigatório e único: informe os 11 dígitos do CPF — a formatação é opcional,
                  o sistema aceita 000.000.000-00 ou somente os dígitos. O dígito verificador é
                  validado (CPF com dígito que não confere, ou sequência com todos os dígitos
                  iguais, bloqueia o salvamento). Salvar sem preencher, com CPF inválido ou já
                  cadastrado para outro profissional é bloqueado com aviso amigável.
                </p>
              </div>

              {/* E-mail do Profissional — campo OPCIONAL, imediatamente abaixo do CPF */}
              <div>
                <Label
                  htmlFor="email_profissional"
                  className="text-xs font-semibold text-slate-700"
                >
                  E-mail do Profissional{' '}
                  <span className="text-slate-400 font-normal">(opcional)</span>
                </Label>
                <Input
                  id="email_profissional"
                  type="email"
                  value={formEmailProfissional}
                  onChange={(e) => setFormEmailProfissional(e.target.value)}
                  placeholder="exemplo@dominio.com"
                  className="mt-1 bg-white"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Campo opcional. Se preenchido, o formato do e-mail é validado (ex.:
                  nome@dominio.com).
                </p>
              </div>

              {/* Código do Profissional no SAMA — OBRIGATÓRIO e ÚNICO, logo após o E-mail */}
              <div>
                <Label htmlFor="codigo_sama" className="text-xs font-semibold text-slate-700">
                  Código do Profissional no SAMA <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="codigo_sama"
                  value={formCodigoSama}
                  onChange={(e) => setFormCodigoSama(e.target.value)}
                  placeholder="Ex.: 12345"
                  className="mt-1 bg-white"
                  maxLength={120}
                  autoComplete="off"
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Campo obrigatório e único: o salvamento é bloqueado se o código já pertencer a
                  outro profissional.
                </p>
              </div>

              {/* Período de Fixação — OBRIGATÓRIO (Manhã | Tarde | Integral | Noite),
                  posicionado logo após o bloco E-mail/Código SAMA */}
              <div>
                <Label htmlFor="periodo_fixacao" className="text-xs font-semibold text-slate-700">
                  Período de Fixação <span className="text-rose-500">*</span>
                </Label>
                <select
                  id="periodo_fixacao"
                  value={formPeriodoFixacao}
                  onChange={(e) => setFormPeriodoFixacao(e.target.value)}
                  className="mt-1 flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  required
                >
                  <option value="">Selecione o período de fixação</option>
                  {PERIODOS_FIXACAO.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Campo obrigatório: selecione entre Manhã, Tarde, Integral ou Noite.
                </p>
              </div>

              {/* Número de dias afastado sem remuneração — OPCIONAL, numérico */}
              <div>
                <Label
                  htmlFor="dias_afastado_sem_remuneracao"
                  className="text-xs font-semibold text-slate-700"
                >
                  Número de dias afastado sem remuneração{' '}
                  <span className="text-slate-400 font-normal">(opcional)</span>
                </Label>
                <Input
                  id="dias_afastado_sem_remuneracao"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={formDiasAfastado}
                  onChange={(e) => {
                    // Só inteiros: descarta ponto e vírgula (decimais) na digitação
                    const limpo = e.target.value.replace(/[.,]/g, '')
                    if (limpo !== e.target.value) e.target.value = limpo
                    setFormDiasAfastado(limpo)
                  }}
                  onKeyDown={(e) => {
                    // Bloqueia a digitação de ponto e vírgula (decimais)
                    if (e.key === '.' || e.key === ',') e.preventDefault()
                  }}
                  placeholder="Ex.: 10"
                  className="mt-1 bg-white"
                  autoComplete="off"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Campo opcional. Informe um número INTEIRO não negativo — decimais (ponto ou
                  vírgula) não são aceitos (vazio = sem valor).
                </p>
              </div>

              {/* Informações Complementares — card OPCIONAL: Gênero, Etnia e Estado Civil
                  (catálogos) e três telefones. Nenhum campo bloqueia o salvamento. */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <p className="text-xs font-semibold text-slate-700">
                  Informações Complementares{' '}
                  <span className="text-slate-400 font-normal">(opcional)</span>
                </p>
                <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div>
                    <Label
                      htmlFor="profissional-genero"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Gênero
                    </Label>
                    <select
                      id="profissional-genero"
                      value={formGeneroId}
                      onChange={(e) => setFormGeneroId(e.target.value)}
                      className="mt-1 flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">—</option>
                      {generos.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label
                      htmlFor="profissional-etnia"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Etnia
                    </Label>
                    <select
                      id="profissional-etnia"
                      value={formEtniaId}
                      onChange={(e) => setFormEtniaId(e.target.value)}
                      className="mt-1 flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">—</option>
                      {etnias.map((et) => (
                        <option key={et.id} value={et.id}>
                          {et.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label
                      htmlFor="profissional-estado-civil"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Estado Civil
                    </Label>
                    <select
                      id="profissional-estado-civil"
                      value={formEstadoCivilId}
                      onChange={(e) => setFormEstadoCivilId(e.target.value)}
                      className="mt-1 flex h-10 w-full rounded-md border border-input bg-white px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">—</option>
                      {estadosCivis.map((ec) => (
                        <option key={ec.id} value={ec.id}>
                          {ec.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label
                      htmlFor="profissional-fone-residencial"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Fone Residencial
                    </Label>
                    <Input
                      id="profissional-fone-residencial"
                      type="tel"
                      inputMode="tel"
                      value={formFoneResidencial}
                      onChange={(e) => setFormFoneResidencial(e.target.value)}
                      placeholder="(00) 00000-0000"
                      className="mt-1 bg-white"
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <Label
                      htmlFor="profissional-fone-celular"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Fone Celular
                    </Label>
                    <Input
                      id="profissional-fone-celular"
                      type="tel"
                      inputMode="tel"
                      value={formFoneCelular}
                      onChange={(e) => setFormFoneCelular(e.target.value)}
                      placeholder="(00) 00000-0000"
                      className="mt-1 bg-white"
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <Label
                      htmlFor="profissional-fone-recados"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Fone de Recados
                    </Label>
                    <Input
                      id="profissional-fone-recados"
                      type="tel"
                      inputMode="tel"
                      value={formFoneRecados}
                      onChange={(e) => setFormFoneRecados(e.target.value)}
                      placeholder="(00) 00000-0000"
                      className="mt-1 bg-white"
                      autoComplete="off"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  Todos os campos são opcionais. Deixar um campo vazio limpa o valor gravado; os
                  telefones são gravados exatamente como digitados.
                </p>
              </div>

              {/* Pares Matrícula + Data de Admissão — OBRIGATÓRIO, um card único:
                  cada matrícula tem a sua própria Data de Admissão, sem repetição */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <Label htmlFor="matricula-0" className="text-xs font-semibold text-slate-700">
                  Matrícula(s) e Data(s) de Admissão do Profissional{' '}
                  <span className="text-rose-500">*</span>
                </Label>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Informe ao menos uma matrícula com a sua Data de Admissão. Use &quot;Adicionar
                  matrícula&quot; quando o profissional tiver mais de uma — cada nova matrícula
                  recebe a sua própria data de admissão; matrículas repetidas são bloqueadas.
                </p>
                <div className="mt-1.5 space-y-2">
                  {formMatriculasAdmissoes.map((par, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <span className="sr-only">{`Matrícula ${index + 1}`}</span>
                        <Input
                          id={`matricula-${index}`}
                          value={par.matricula}
                          onChange={(e) => handleAlterarMatricula(index, e.target.value)}
                          placeholder={`Matrícula ${index + 1}`}
                          className="bg-white"
                          autoComplete="off"
                        />
                      </div>
                      <div className="w-40 shrink-0">
                        <span className="sr-only">{`Data de Admissão da matrícula ${index + 1}`}</span>
                        <Input
                          id={`data_admissao-${index}`}
                          type="date"
                          value={par.data_admissao || ''}
                          onChange={(e) => handleDataAdmissaoLinhaChange(index, e.target.value)}
                          className="bg-white"
                          aria-label={`Data de Admissão da matrícula ${index + 1}`}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoverMatricula(index)}
                        disabled={formMatriculasAdmissoes.length <= 1}
                        title="Remover matrícula"
                        aria-label={`Remover matrícula ${index + 1}`}
                        className="h-9 w-9 shrink-0 text-rose-600 hover:text-rose-800 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAdicionarMatricula}
                  className="mt-2 h-8 text-xs border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Adicionar matrícula
                </Button>
              </div>

              {/* Status do Profissional — OBRIGATÓRIO (Fixado | PS | PSS), logo após as Matrícula(s) */}
              <div>
                <Label
                  htmlFor="status_profissional"
                  className="text-xs font-semibold text-slate-700"
                >
                  Status do Profissional <span className="text-rose-500">*</span>
                </Label>
                <Select value={formStatus} onValueChange={setFormStatus}>
                  <SelectTrigger id="status_profissional" className="mt-1 bg-white">
                    <SelectValue placeholder="Selecione o status do profissional" />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_PROFISSIONAL.map((st) => (
                      <SelectItem key={st} value={st}>
                        {rotuloStatusProfissional(st)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Campo obrigatório: escolha entre Fixado, PS ou PSS.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Data de Nascimento (a Data de Admissão de cada matrícula
                    fica no card único de Matrícula(s) e Data(s) de Admissão) */}
                <div>
                  <Label
                    htmlFor="data_nascimento"
                    className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    Data de Nascimento <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="data_nascimento"
                    type="date"
                    value={formDataNascimento}
                    onChange={(e) => setFormDataNascimento(e.target.value)}
                    className="mt-1 bg-white"
                    required
                  />
                </div>

                {/* Classe do Profissional (classificação automática pela Data de
                    Admissão da primeira matrícula) */}
                <div>
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="classe"
                      className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      Classe do Profissional <span className="text-rose-500">*</span>
                    </Label>
                    <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                      Classificação Automática
                    </span>
                  </div>
                  <Select
                    value={formClasse}
                    onValueChange={(val: ClasseProfissional) => setFormClasse(val)}
                  >
                    <SelectTrigger id="classe" className="mt-1 bg-white">
                      <SelectValue placeholder="Selecione a classe" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Antigos na Rede">Antigos na Rede</SelectItem>
                      <SelectItem value="Novos na Rede">Novos na Rede</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {(() => {
                      const dataPrimeira = formMatriculasAdmissoes[0]?.data_admissao || ''
                      return dataPrimeira
                        ? `Calculada automaticamente: ano de admissão (${dataPrimeira.split('-')[0] || '-'}) comparado ao ano vigente (${new Date().getFullYear()}).`
                        : 'Preenchida automaticamente a partir da Data de Admissão da primeira matrícula.'
                    })()}
                  </p>
                </div>
              </div>

              {/* 4. Classificação no Concurso (logo após a Classe do Profissional).
                  Obrigatória quando a Classe for "Novos na Rede" e opcional quando for "Antigos na Rede". */}
              <div>
                <Label
                  htmlFor="classificacao_concurso"
                  className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-violet-600" />
                  Classificação no Concurso{' '}
                  {formClasse === 'Novos na Rede' ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal">(opcional)</span>
                  )}
                </Label>
                <Input
                  id="classificacao_concurso"
                  value={formClassificacaoConcurso}
                  onChange={(e) => setFormClassificacaoConcurso(e.target.value)}
                  placeholder="Ex.: 1º lugar, 15ª classificação..."
                  className="mt-1 bg-white"
                  required={formClasse === 'Novos na Rede'}
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {formClasse === 'Novos na Rede'
                    ? 'Obrigatória para profissionais "Novos na Rede": informe a classificação obtida no concurso.'
                    : 'Opcional para profissionais "Antigos na Rede": preencha somente se houver classificação em concurso.'}
                </p>
              </div>

              {/* Unidade Escolar do Profissional */}
              <div>
                <Label htmlFor="unidade" className="text-xs font-semibold text-slate-700">
                  Unidade Escolar do Profissional <span className="text-rose-500">*</span>
                </Label>
                <Select value={formUnidadeId} onValueChange={handleUnidadeChange}>
                  <SelectTrigger id="unidade" className="mt-1 bg-white">
                    <SelectValue placeholder="Selecione a Unidade Escolar" />
                  </SelectTrigger>
                  <SelectContent>
                    {unidades.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.nome} ({u.tipo_atendimento})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Ao selecionar a unidade escolar, as vagas disponíveis daquela unidade serão
                  carregadas dinamicamente.
                </p>
              </div>

              {/* Status Ativo */}
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="space-y-0.5">
                  <Label className="text-xs font-semibold text-slate-800">Cadastro Ativo</Label>
                  <p className="text-[11px] text-slate-500">
                    Define se o profissional está ativo na rede municipal.
                  </p>
                </div>
                <Switch checked={formAtivo} onCheckedChange={setFormAtivo} />
              </div>

              {/* Seção Dinâmica de Vínculo com Vagas */}
              <div className="pt-2 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-blue-600" />
                      Vagas da Unidade Escolar
                    </Label>
                    <p className="text-[11px] text-slate-500">
                      Vincule o profissional às vagas existentes da unidade escolar selecionada.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAdicionarVagaVinculo}
                    disabled={!formUnidadeId || carregandoVagasUnidade}
                    className="text-xs h-8 border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />+ Adicionar outra vaga
                  </Button>
                </div>

                {!formUnidadeId ? (
                  <div className="p-4 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    Selecione uma Unidade Escolar acima para visualizar e vincular vagas.
                  </div>
                ) : carregandoVagasUnidade ? (
                  <div className="p-4 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    Carregando vagas da unidade escolar...
                  </div>
                ) : vagasDaUnidade.length === 0 ? (
                  <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-800">
                    A unidade escolar selecionada ainda não possui vagas geradas no ano letivo
                    atual. Você pode gerar vagas no menu "Cadastro de Vagas".
                  </div>
                ) : formVinculos.length === 0 ? (
                  <div className="p-4 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-center space-y-2">
                    <p className="text-xs text-slate-600">
                      Nenhuma vaga vinculada a este profissional no momento.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAdicionarVagaVinculo}
                      className="text-xs h-8 bg-white border-blue-300 text-blue-700"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      Vincular Vaga Agora
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {formVinculos.map((item, index) => {
                      // Dependência dinâmica: a lista de vagas mostra somente opções compatíveis
                      // com o tipo escolhido (Cargo/Função), com disponibilidade e cargo/função corretos.
                      const ocupanteEfetivo = (v: VagaReal) =>
                        v.profissional_ocupante_id || v.servidor_id || null
                      const vagasFiltradasPorTipo = vagasDaUnidade.filter((v) => {
                        if (determinarTipoVinculoVaga(v) !== item.tipo_vinculo) return false
                        if (item.tipo_vinculo === 'FUNCAO') {
                          // Vaga de Função: somente ABERTAS (sem ocupante) de funções
                          // que possuem cargos vinculados no Cadastro de Funções
                          if (v.status === 'OCUPADA') return false
                          if (ocupanteEfetivo(v)) return false
                          return v.funcao_id
                            ? idsFuncoesComCargosVinculados.has(v.funcao_id)
                            : false
                        }
                        // Vaga de Cargo: disponível (titular vazio OU ocupante vazio)
                        // e do mesmo cargo escolhido no campo Ocupação
                        if (!item.cargo_id) return false
                        const titularVazio = !v.profissional_titular_id
                        const ocupanteVazio =
                          !ocupanteEfetivo(v) || ocupanteEfetivo(v) === editingProfissional?.id
                        if (!(titularVazio || ocupanteVazio)) return false
                        return vagaPertenceAoCargo(v, item.cargo_id)
                      })
                      // Mantém a vaga já vinculada visível no combobox em edições,
                      // mesmo quando ela sai do filtro atual
                      const vagaAtualForaDoFiltro =
                        item.vaga_id && !vagasFiltradasPorTipo.some((v) => v.id === item.vaga_id)
                          ? vagasDaUnidade.find((v) => v.id === item.vaga_id)
                          : null
                      const vagasOpcoes = vagaAtualForaDoFiltro
                        ? [vagaAtualForaDoFiltro, ...vagasFiltradasPorTipo]
                        : vagasFiltradasPorTipo
                      return (
                        <div
                          key={item.idTemp || index}
                          className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-3 relative"
                        >
                          <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                            <span className="text-xs font-bold text-slate-800">
                              Vínculo de Vaga #{index + 1}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoverVinculo(index)}
                              className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 h-7 px-2 text-xs"
                            >
                              <Trash2 className="w-3.5 h-3.5 mr-1" />
                              Remover vaga
                            </Button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* 1ª pergunta: a vaga a vincular é de um CARGO ou de uma FUNÇÃO? */}
                            <div className="sm:col-span-2">
                              <Label className="text-xs font-semibold text-slate-700">
                                A vaga a vincular é de um Cargo ou de uma Função?{' '}
                                <span className="text-rose-500">*</span>
                              </Label>
                              <div className="mt-1 grid grid-cols-2 rounded-md border border-slate-200 bg-slate-100 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleAlterarTipoVinculoLinha(index, 'CARGO')}
                                  className={`flex items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    item.tipo_vinculo === 'CARGO'
                                      ? 'bg-white text-blue-700 shadow-sm border border-blue-200'
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  <Layers className="w-3.5 h-3.5" />
                                  Vaga de Cargo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAlterarTipoVinculoLinha(index, 'FUNCAO')}
                                  className={`flex items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    item.tipo_vinculo === 'FUNCAO'
                                      ? 'bg-white text-violet-700 shadow-sm border border-violet-200'
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  <Briefcase className="w-3.5 h-3.5" />
                                  Vaga de Função
                                </button>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-1">
                                A escolha determina de qual cadastro virão as opções de vaga. Trocar
                                a escolha limpa a vaga selecionada.
                              </p>
                            </div>

                            {/* Ocupação (Cargo ocupado na vaga) — vem ANTES da seleção da vaga:
                                o cargo escolhido filtra a lista de vagas de cargo disponíveis */}
                            {item.tipo_vinculo === 'CARGO' && (
                              <div className="sm:col-span-2 space-y-1">
                                <Label className="text-xs font-medium text-slate-700">
                                  Ocupação (Cargo ocupado na vaga){' '}
                                  <span className="text-rose-500">*</span>
                                </Label>
                                <Select
                                  value={item.cargo_id || 'nenhum'}
                                  onValueChange={(val) =>
                                    handleAlterarCargoLinha(index, val === 'nenhum' ? '' : val)
                                  }
                                >
                                  <SelectTrigger className="bg-white">
                                    <SelectValue placeholder="Selecione o cargo..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="nenhum">Nenhum cargo específico</SelectItem>
                                    {cargos.map((cg) => (
                                      <SelectItem key={cg.id} value={cg.id}>
                                        {cg.nome}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <p className="text-[10px] text-slate-400">
                                  Escolha primeiro o cargo: a lista de vagas de cargo mostrará
                                  somente as vagas disponíveis deste cargo nesta unidade/ano.
                                </p>
                              </div>
                            )}

                            {/* Seleção da Vaga — lista SOMENTE vagas do tipo escolhido acima,
                                filtradas pela disponibilidade e pelo cargo/função */}
                            <div className="sm:col-span-2">
                              <Label className="text-xs font-medium text-slate-700">
                                Selecione a Vaga{' '}
                                {item.tipo_vinculo === 'CARGO' ? 'de Cargo' : 'de Função'}{' '}
                                <span className="text-rose-500">*</span>
                              </Label>
                              {vagasOpcoes.length === 0 ? (
                                <div className="mt-1 p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800">
                                  {item.tipo_vinculo === 'CARGO'
                                    ? !item.cargo_id
                                      ? 'Selecione primeiro a Ocupação (Cargo) acima para listar as vagas de cargo disponíveis desta unidade/ano.'
                                      : 'Nenhuma vaga de cargo disponível para este cargo nesta unidade/ano. Confirme se existem vagas do tipo CARGO geradas no Cadastro de Vagas.'
                                    : 'Nenhuma vaga de função disponível: só são listadas vagas ABERTAS (sem ocupante) de funções que possuem cargos vinculados no Cadastro de Funções.'}
                                </div>
                              ) : (
                                <Select
                                  value={item.vaga_id}
                                  onValueChange={(val) => handleAlterarVagaLinha(index, val)}
                                >
                                  <SelectTrigger className="mt-1 bg-white">
                                    <SelectValue
                                      placeholder={
                                        item.tipo_vinculo === 'CARGO'
                                          ? 'Escolha uma vaga de cargo disponível...'
                                          : 'Escolha uma vaga de função disponível...'
                                      }
                                    />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {vagasOpcoes.map((vg) => {
                                      const jaOcupada =
                                        vg.status === 'OCUPADA' &&
                                        vg.servidor_id !== editingProfissional?.id
                                      return (
                                        <SelectItem key={vg.id} value={vg.id}>
                                          {vg.codigo ? `${vg.codigo} - ` : ''}
                                          {vg.funcao}{' '}
                                          {vg.turma?.nome ? `- Turma: ${vg.turma.nome}` : ''}
                                          {vg.periodo ? ` - ${vg.periodo}` : ''})
                                          {jaOcupada
                                            ? ` [Ocupada por ${vg.nome_ocupante || 'Outro'}]`
                                            : ' [Disponível]'}
                                        </SelectItem>
                                      )
                                    })}
                                  </SelectContent>
                                </Select>
                              )}

                              {/* Alerta contextual quando a vaga selecionada nesta linha já estiver ocupada por outro profissional */}
                              {(() => {
                                if (!item.vaga_id) return null
                                const vagaSel = vagasDaUnidade.find((v) => v.id === item.vaga_id)
                                if (
                                  vagaSel &&
                                  vagaSel.status === 'OCUPADA' &&
                                  Boolean(vagaSel.servidor_id) &&
                                  vagaSel.servidor_id !== editingProfissional?.id
                                ) {
                                  return (
                                    <div className="mt-2 p-2.5 bg-amber-50 border border-amber-300 rounded-md flex items-start gap-2 text-xs text-amber-900">
                                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                      <div className="space-y-0.5">
                                        <p className="font-semibold text-amber-950">
                                          Vaga atualmente ocupada por:{' '}
                                          <span className="underline font-bold">
                                            {vagaSel.nome_ocupante || 'Outro profissional'}
                                          </span>
                                        </p>
                                        <p className="text-[11px] text-amber-800 leading-snug">
                                          A substituição exigirá sua confirmação ao salvar. O
                                          vínculo do ocupante anterior será removido e registrado na
                                          auditoria.
                                        </p>
                                      </div>
                                    </div>
                                  )
                                }
                                return null
                              })()}
                            </div>

                            {/* Pergunta: É titular da vaga?
                                FUNÇÃO não tem titular, só ocupante: o switch fica desligado e desabilitado. */}
                            <div
                              className={`p-2.5 rounded-md border flex items-center justify-between ${
                                item.tipo_vinculo === 'FUNCAO'
                                  ? 'bg-slate-100 border-slate-200 opacity-75'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <Label className="text-xs font-semibold text-slate-800">
                                  Titular da Vaga?
                                </Label>
                                <p className="text-[10px] text-slate-500">
                                  {item.tipo_vinculo === 'FUNCAO'
                                    ? 'Indisponível: função não tem titular, só ocupante'
                                    : item.titular
                                      ? 'Sim, titular desta vaga'
                                      : 'Não, suplente/outra'}
                                </p>
                              </div>
                              <Switch
                                checked={item.tipo_vinculo === 'FUNCAO' ? false : item.titular}
                                disabled={item.tipo_vinculo === 'FUNCAO'}
                                onCheckedChange={(val) => handleAlterarTitularLinha(index, val)}
                              />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Especialidade(s) do Profissional — card POR ÚLTIMO no formulário,
                  após todos os demais atributos (inclusive Classificação no Concurso).
                  Opcional e de múltipla seleção, com opções do cadastro de Especializações. */}
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-teal-600" />
                  Especialidade(s) do Profissional{' '}
                  <span className="text-slate-400 font-normal">(opcional)</span>
                </Label>
                <p className="text-[11px] text-slate-500">
                  Selecione uma ou mais especialidades — a lista vem dinamicamente do cadastro
                  &quot;Especializações&quot; (Cadastros de Apoio). Clique para adicionar ou
                  remover.
                </p>

                {especializacoes.length === 0 ? (
                  <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-800">
                    Nenhuma especialização cadastrada. Cadastre em &quot;Cadastros de Apoio ›
                    Especializações&quot; para que as opções apareçam aqui.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {especializacoes.map((esp) => {
                        const selecionada = formEspecialidades.includes(esp.id)
                        return (
                          <button
                            key={esp.id}
                            type="button"
                            onClick={() => handleToggleEspecialidade(esp.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                              selecionada
                                ? 'bg-teal-600 border-teal-600 text-white hover:bg-teal-700'
                                : 'bg-white border-slate-300 text-slate-700 hover:bg-teal-50 hover:border-teal-300'
                            }`}
                            title={
                              selecionada
                                ? 'Clique para remover esta especialidade'
                                : 'Clique para adicionar esta especialidade'
                            }
                          >
                            {selecionada ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            {esp.nome}
                            <span
                              className={`text-[10px] font-normal ${
                                selecionada ? 'text-teal-100' : 'text-slate-400'
                              }`}
                            >
                              ({(esp.classificacoes ?? []).join(', ')})
                            </span>
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {formEspecialidades.length === 0
                        ? 'Nenhuma especialidade selecionada (campo opcional).'
                        : `${formEspecialidades.length} especialidade(s) selecionada(s).`}
                    </p>
                  </>
                )}
              </div>

              {/* Arquivo(s) Comprobatório(s) de Especialidade(s) — LOGO APÓS o card Especialidade(s).
                  Obrigatório SOMENTE quando há especialidade selecionada. */}
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Paperclip className="w-3.5 h-3.5 text-orange-600" />
                  Arquivo(s) Comprobatório(s) de Especialidade(s){' '}
                  {formEspecialidades.length > 0 ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="text-slate-400 font-normal">(opcional)</span>
                  )}
                </Label>
                <p className="text-[11px] text-slate-500">
                  {formEspecialidades.length > 0
                    ? 'Obrigatório: há especialidade selecionada, anexe ao menos um documento comprobatório (ex.: Histórico Escolar, Certificado de Conclusão de Curso).'
                    : 'Opcional: anexe documentos comprobatórios somente quando desejar — tornam-se obrigatórios se uma especialidade for selecionada.'}
                </p>

                <div className="flex items-center gap-2">
                  <Input
                    id="novos-arquivos"
                    type="file"
                    multiple
                    accept="application/pdf,image/*"
                    onChange={(e) => {
                      handleAdicionarNovosArquivos(e.target.files)
                      e.currentTarget.value = ''
                    }}
                    className="bg-white text-xs file:mr-3 file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-blue-700"
                    disabled={saving || subindoArquivos}
                  />
                  {subindoArquivos && (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                  )}
                </div>

                {(formArquivosSalvos.length > 0 || formNovosArquivos.length > 0) && (
                  <ul className="space-y-1.5">
                    {formArquivosSalvos.map((arq, indice) => (
                      <li
                        key={`salvo-${arq.caminho}`}
                        className="flex items-center justify-between gap-2 p-2 bg-slate-50 rounded-md border border-slate-200 text-xs"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <button
                            type="button"
                            onClick={() => handleAbrirArquivoComprobatorio(arq.caminho)}
                            className="text-blue-700 hover:text-blue-900 hover:underline font-medium truncate text-left"
                            title="Abrir arquivo"
                          >
                            {arq.nome}
                          </button>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleAbrirArquivoComprobatorio(arq.caminho)}
                            title="Abrir arquivo"
                            aria-label={`Abrir arquivo ${arq.nome}`}
                            className="h-7 w-7 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleRemoverArquivoSalvo(indice)}
                            title="Remover arquivo"
                            aria-label={`Remover arquivo ${arq.nome}`}
                            className="h-7 w-7 text-rose-600 hover:text-rose-800 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </span>
                      </li>
                    ))}
                    {formNovosArquivos.map((arq, indice) => (
                      <li
                        key={`novo-${indice}-${arq.name}`}
                        className="flex items-center justify-between gap-2 p-2 bg-blue-50/50 rounded-md border border-blue-200 text-xs"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="font-medium truncate">{arq.name}</span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            (novo · {Math.round(arq.size / 1024)} KB)
                          </span>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoverNovoArquivo(indice)}
                          title="Remover arquivo"
                          aria-label={`Remover arquivo novo ${arq.name}`}
                          className="h-7 w-7 shrink-0 text-rose-600 hover:text-rose-800 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                {formEspecialidades.length > 0 &&
                  formArquivosSalvos.length === 0 &&
                  formNovosArquivos.length === 0 && (
                    <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-md flex items-start gap-2 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Há especialidade selecionada e nenhum arquivo comprobatório anexado: o
                        salvamento será bloqueado até que você anexe ao menos um documento.
                      </span>
                    </div>
                  )}
              </div>

              {/* Inscrição no Processo Seletivo por Ano Letivo — card POR ÚLTIMO no formulário,
                  após a Especialidade(s). Opcional e repetível. */}
              <InscricoesAnoProfissionalSection
                linhas={formInscricoes}
                onAdicionar={handleAdicionarInscricaoAno}
                onRemover={handleRemoverInscricaoAno}
                onAlterar={handleAlterarInscricaoAno}
                disabled={saving}
              />
            </div>

            <DialogFooter className="pt-4 border-t border-slate-200">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpenDialog(false)}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  'Salvar Profissional'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Visualização (Detalhe) */}
      <Dialog open={openViewDialog} onOpenChange={setOpenViewDialog}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-blue-600" />
              Detalhes do Profissional
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Informações cadastrais e vínculos de vagas registradas no sistema.
            </DialogDescription>
          </DialogHeader>

          {viewingProfissional && (
            <div className="space-y-4 py-3">
              <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Identificador
                  </span>
                  <span className="font-mono font-bold text-blue-700 text-sm">
                    {viewingProfissional.codigo || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Status
                  </span>
                  <Badge
                    className={
                      viewingProfissional.ativo
                        ? 'bg-emerald-600 text-white mt-0.5'
                        : 'bg-slate-200 text-slate-700 mt-0.5'
                    }
                  >
                    {viewingProfissional.ativo ? 'Ativo' : 'Inativo'}
                  </Badge>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Nome Completo
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {viewingProfissional.nome}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    CPF
                  </span>
                  <span className="font-mono font-semibold text-slate-800 text-sm">
                    {viewingProfissional.cpf ? formatarCpf(viewingProfissional.cpf) : '—'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    E-mail do Profissional
                  </span>
                  {viewingProfissional.email_profissional ? (
                    <a
                      href={`mailto:${viewingProfissional.email_profissional}`}
                      className="inline-flex items-center gap-1.5 text-sm text-blue-700 hover:text-blue-900 hover:underline mt-1"
                      title={viewingProfissional.email_profissional}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {viewingProfissional.email_profissional}
                    </a>
                  ) : (
                    <span className="text-slate-400 italic text-xs mt-1">Não informado</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Código do Profissional no SAMA
                  </span>
                  <span className="font-mono font-semibold text-slate-800 text-sm">
                    {viewingProfissional.codigo_sama || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Período de Fixação
                  </span>
                  {viewingProfissional.periodo_fixacao ? (
                    <Badge
                      variant="outline"
                      className="bg-indigo-50 text-indigo-800 border-indigo-300 font-semibold text-xs mt-1"
                    >
                      {viewingProfissional.periodo_fixacao}
                    </Badge>
                  ) : (
                    <span className="text-slate-400 italic text-xs mt-1">Não informado</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Dias Afastado sem Remuneração
                  </span>
                  <span className="font-medium text-slate-800 text-sm">
                    {viewingProfissional.dias_afastado_sem_remuneracao === null ||
                    viewingProfissional.dias_afastado_sem_remuneracao === undefined
                      ? 'Sem valor'
                      : String(viewingProfissional.dias_afastado_sem_remuneracao).replace('.', ',')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Status do Profissional
                  </span>
                  {viewingProfissional.status_profissional ? (
                    <Badge
                      variant="outline"
                      className={`${corBadgeStatusProfissional(viewingProfissional.status_profissional)} font-semibold text-xs mt-1`}
                    >
                      {rotuloStatusProfissional(viewingProfissional.status_profissional)}
                    </Badge>
                  ) : (
                    <span className="text-slate-400 italic text-xs mt-1">Não informado</span>
                  )}
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Matrícula(s) e Data(s) de Admissão
                  </span>
                  {(() => {
                    const pares =
                      viewingProfissional.matriculas_admissoes ||
                      (viewingProfissional.matriculas || []).map((m) => ({
                        matricula: m,
                        data_admissao: null as string | null,
                      }))
                    if (pares.length === 0) {
                      return (
                        <span className="text-slate-400 italic text-xs mt-1">Não informada</span>
                      )
                    }
                    return (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {pares.map((par, idx) => (
                          <span
                            key={`${par.matricula}-${idx}`}
                            className="inline-flex items-center gap-1 text-xs font-mono bg-slate-100 text-slate-700 border border-slate-200 rounded-sm px-2 py-0.5"
                          >
                            {par.matricula}
                            {par.data_admissao ? (
                              <span className="font-sans text-[10px] text-slate-500">
                                · admissão{' '}
                                {new Date(`${par.data_admissao}T00:00:00`).toLocaleDateString(
                                  'pt-BR',
                                )}
                              </span>
                            ) : (
                              <span className="font-sans text-[10px] text-slate-400 italic">
                                · sem data
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )
                  })()}
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Data de Nascimento
                  </span>
                  <span className="font-medium text-slate-800 text-sm">
                    {viewingProfissional.data_nascimento
                      ? new Date(
                          `${viewingProfissional.data_nascimento}T00:00:00`,
                        ).toLocaleDateString('pt-BR')
                      : 'Não informada'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Classe do Profissional
                  </span>
                  <Badge
                    className={
                      (viewingProfissional.classe || 'Antigos na Rede') === 'Novos na Rede'
                        ? 'bg-amber-100 text-amber-800 border-amber-300 font-semibold text-xs mt-1'
                        : 'bg-sky-100 text-sky-800 border-sky-300 font-semibold text-xs mt-1'
                    }
                    variant="outline"
                  >
                    {viewingProfissional.classe || 'Antigos na Rede'}
                  </Badge>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Classificação no Concurso
                  </span>
                  {viewingProfissional.classificacao_concurso ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium bg-violet-50 text-violet-800 border border-violet-200 rounded-sm px-2 py-0.5 mt-1">
                      <GraduationCap className="w-3 h-3" />
                      {viewingProfissional.classificacao_concurso}
                    </span>
                  ) : (
                    <span className="text-slate-400 italic text-xs">Não informada</span>
                  )}
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Unidade Escolar
                  </span>
                  <span className="font-medium text-slate-800">
                    {viewingProfissional.unidade_escolar?.nome || '—'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Especialidade(s) do Profissional
                  </span>
                  {(viewingProfissional.especialidades || []).length === 0 ? (
                    <span className="text-slate-400 italic text-xs">Nenhuma informada</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {viewingProfissional.especialidades!.map((esp) => (
                        <span
                          key={esp.id || esp.especializacao_id}
                          className="inline-flex items-center gap-1 text-xs font-medium bg-teal-50 text-teal-800 border border-teal-200 rounded-sm px-2 py-0.5"
                          title={(esp.especializacao?.classificacoes ?? []).join(', ') || undefined}
                        >
                          <Award className="w-3 h-3 text-teal-600" />
                          {esp.especializacao?.nome || esp.especializacao_id}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Arquivo(s) Comprobatório(s) de Especialidade(s)
                  </span>
                  {(viewingProfissional.arquivos_comprobatorios || []).length === 0 ? (
                    <span className="text-slate-400 italic text-xs mt-1">Nenhum anexado</span>
                  ) : (
                    <ul className="space-y-1 mt-1">
                      {viewingProfissional.arquivos_comprobatorios!.map((arq, idx) => (
                        <li key={`${arq.caminho}-${idx}`}>
                          <button
                            type="button"
                            onClick={() => handleAbrirArquivoComprobatorio(arq.caminho)}
                            className="inline-flex items-center gap-1.5 text-xs text-blue-700 hover:text-blue-900 hover:underline font-medium text-left"
                            title="Abrir arquivo comprobatório"
                          >
                            <Paperclip className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[320px]">{arq.nome}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-semibold text-[10px] block">
                    Inscrição no Processo Seletivo
                  </span>
                  {(viewingProfissional.inscricoes_ano || []).length === 0 ? (
                    <span className="text-slate-400 italic text-xs">Nenhuma informada</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {[...viewingProfissional.inscricoes_ano!]
                        .sort((a, b) => a.ano_letivo - b.ano_letivo)
                        .map((i) => (
                          <span
                            key={i.id || i.ano_letivo}
                            className={`inline-flex items-center gap-1 text-xs font-medium rounded-sm px-2 py-0.5 border ${
                              i.inscrito
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            Ano {i.ano_letivo}: {i.inscrito ? 'Sim' : 'Não'}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Vínculos com Vagas */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  Vagas Vinculadas ({viewingProfissional.vagas_vinculadas?.length || 0})
                </span>

                {!viewingProfissional.vagas_vinculadas ||
                viewingProfissional.vagas_vinculadas.length === 0 ? (
                  <p className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-md border border-slate-200">
                    Nenhuma vaga vinculada a este profissional.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {viewingProfissional.vagas_vinculadas.map((v, idx) => (
                      <div
                        key={v.id || idx}
                        className="p-3 bg-white rounded-lg border border-slate-200 shadow-xs text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900 flex items-center gap-1.5">
                            <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                            {v.vaga?.funcao || 'Função não identificada'}
                            {v.vaga?.codigo && (
                              <span className="font-mono text-[11px] text-slate-500 font-normal">
                                ({v.vaga.codigo})
                              </span>
                            )}
                          </span>

                          <Badge
                            className={
                              v.vaga && determinarTipoVinculoVaga(v.vaga) === 'FUNCAO'
                                ? 'bg-violet-100 text-violet-800 border-violet-200 text-[10px]'
                                : v.titular
                                  ? 'bg-blue-100 text-blue-800 border-blue-200 text-[10px]'
                                  : 'bg-slate-100 text-slate-700 text-[10px]'
                            }
                          >
                            {v.vaga && determinarTipoVinculoVaga(v.vaga) === 'FUNCAO'
                              ? 'Função · Ocupante'
                              : v.titular
                                ? 'Cargo · Titular'
                                : 'Cargo · Não Titular'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-slate-600 pt-1 text-[11px]">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Ocupação/Cargo</span>
                            <span className="font-medium text-slate-800">
                              {v.cargo?.nome || 'Não definido'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">
                              Período da Vaga
                            </span>
                            <span>{v.vaga?.periodo || '—'}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpenViewDialog(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Ajuda e Regras */}
      <Dialog open={openAjuda} onOpenChange={setOpenAjuda}>
        <DialogContent className="p-6 rounded-2xl sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
          <DialogHeader className="space-y-1.5 text-left">
            <div className="flex items-center gap-2 text-[#0B2545]">
              <div className="p-2 rounded-lg bg-blue-50">
                <HelpCircle className="w-5 h-5 text-blue-600" />
              </div>
              <DialogTitle className="text-xl font-bold text-slate-900">
                Ajuda e Regras — Cadastro de Profissionais
              </DialogTitle>
            </div>
            <DialogDescription className="text-sm text-slate-600">
              Orientações sobre os atributos do profissional, a regra de classificação automática da
              rede e o vínculo com vagas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-sm text-slate-700 leading-relaxed">
            {/* Bloco 1: Novos Atributos e Obrigatoriedade */}
            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 space-y-2">
              <h4 className="font-semibold text-blue-950 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-700" /> Atributos Cadastrais Obrigatórios
              </h4>
              <p className="text-xs text-blue-900 font-medium">
                O formulário de cadastro contempla os seguintes campos no bloco superior de
                identificação:
              </p>
              <ol className="text-xs list-decimal list-inside space-y-1.5 text-slate-700 pl-1">
                <li>
                  <strong>Identificador do Profissional (Automático):</strong> Código sequencial
                  gerado automaticamente pelo sistema (ex: <code>PRO-0001</code>), somente leitura.
                </li>
                <li>
                  <strong>Nome do Profissional:</strong> Nome completo do servidor/profissional
                  (obrigatório).
                </li>
                <li>
                  <strong>CPF do Profissional:</strong> Campo posicionado{' '}
                  <strong>imediatamente após</strong> o Nome do Profissional, de preenchimento{' '}
                  <strong>obrigatório</strong> e <strong>único</strong> entre os profissionais —
                  salvar sem CPF, com CPF inválido (diferente de 11 dígitos) ou com CPF já
                  pertencente a outro profissional é bloqueado com aviso amigável. O CPF aparece
                  formatado (000.000.000-00) na listagem, no detalhe do profissional, na exportação
                  e na Auditoria (valores antigos → novos).
                </li>
                <li>
                  <strong>E-mail do Profissional:</strong> Campo posicionado{' '}
                  <strong>imediatamente abaixo</strong> do CPF e de preenchimento{' '}
                  <strong>opcional</strong> — o cadastro pode ser salvo sem informá-lo. Quando
                  preenchido, o sistema valida o formato do e-mail (ex.:{' '}
                  <code>nome@dominio.com</code>) e bloqueia o salvamento com aviso amigável se
                  estiver inválido. O e-mail aparece na listagem, no detalhe do profissional e na
                  exportação da listagem (Excel/CSV).
                </li>
                <li>
                  <strong>Código do Profissional no SAMA:</strong> campo posicionado{' '}
                  <strong>imediatamente após</strong> o E-mail do Profissional, de preenchimento{' '}
                  <strong>obrigatório</strong> e <strong>único</strong> entre os profissionais — o
                  salvamento é bloqueado com aviso amigável se ficar vazio ou se o código já
                  pertencer a outro profissional.
                </li>
                <li>
                  <strong>Matrícula(s) e Data(s) de Admissão:</strong> card único posicionado logo
                  após o Código SAMA, de preenchimento <strong>obrigatório</strong> — cada linha tem
                  a <strong>Matrícula</strong> e a <strong>sua Data de Admissão</strong>. Aceita{' '}
                  <strong>múltiplas matrículas</strong> por profissional (botão{' '}
                  <em>"Adicionar matrícula"</em>), cada nova matrícula com a sua própria data de
                  admissão; matrículas repetidas no mesmo profissional não são aceitas, cada
                  matrícula pertence a um único profissional e salvar alguma matrícula sem a sua
                  data de admissão é bloqueado com aviso amigável.
                </li>
                <li>
                  <strong>Status do Profissional:</strong> campo posicionado logo após as
                  Matrícula(s), de preenchimento <strong>obrigatório</strong>, com as opções{' '}
                  <em>Fixado</em>, <em>PS</em> ou <em>PSS</em>. Aparece como etiqueta na listagem
                  (com filtro próprio), no detalhe do profissional e na exportação.
                </li>
                <li>
                  <strong>Data de Admissão:</strong> Data de ingresso do profissional na rede
                  municipal de ensino (obrigatório), informada <strong>por matrícula</strong> no
                  card único de Matrícula(s) e Data(s) de Admissão — a data da primeira matrícula é
                  a que aparece como Data de Admissão do profissional e define a classe
                  automaticamente.
                </li>
                <li>
                  <strong>Data de Nascimento:</strong> Data de nascimento do profissional
                  (obrigatório).
                </li>
                <li>
                  <strong>Classe do Profissional:</strong> Opção entre <em>"Antigos na Rede"</em> e{' '}
                  <em>"Novos na Rede"</em> (obrigatório), posicionada logo após a Data de
                  Nascimento.
                </li>
                <li>
                  <strong>Classificação no Concurso:</strong> Campo posicionado logo após a Classe
                  do Profissional, com obrigatoriedade <strong>condicional</strong>:
                  <ul className="list-disc list-inside pl-3 mt-1 space-y-0.5">
                    <li>
                      Classe <em>"Antigos na Rede"</em> → campo <strong>opcional</strong>.
                    </li>
                    <li>
                      Classe <em>"Novos na Rede"</em> → campo <strong>obrigatório</strong> (o
                      salvamento é bloqueado com aviso amigável se ficar vazio). A obrigatoriedade
                      se reajusta dinamicamente quando a classe muda, inclusive pela classificação
                      automática da Data de Admissão; mudar a classe para "Antigos na Rede" não
                      apaga o valor digitado, apenas deixa de exigi-lo.
                    </li>
                  </ul>
                </li>
                <li>
                  <strong>Unidade Escolar:</strong> Escola ou CMEI de lotação do profissional
                  (obrigatório).
                </li>
                <li>
                  <strong>Especialidade(s) do Profissional:</strong> Campo posicionado{' '}
                  <strong>por último</strong> no formulário (após todos os demais atributos,
                  incluindo a Classificação no Concurso), de preenchimento <strong>opcional</strong>{' '}
                  e que aceita <strong>mais de uma especialidade</strong>. As opções vêm
                  dinamicamente do cadastro <em>Especializações</em> (Cadastros de Apoio) e podem
                  ser adicionadas/removidas livremente; deixar sem nenhuma especialidade é
                  permitido. Uma especialização que esteja vinculada a algum profissional{' '}
                  <strong>não pode ser excluída</strong> no cadastro de apoio — o sistema bloqueia a
                  exclusão com aviso.
                </li>
                <li>
                  <strong>Arquivo(s) Comprobatório(s) de Especialidade(s):</strong> card posicionado{' '}
                  <strong>imediatamente após</strong> a Especialidade(s). Aceita vários arquivos
                  (PDF, PNG, JPG ou WEBP, até 10 MB cada) e é <strong>obrigatório</strong> quando há
                  especialidade selecionada — o salvamento é bloqueado com aviso até anexar ao menos
                  um documento (ex.: Histórico Escolar, Certificado de Conclusão de Curso). Arquivos
                  já salvos podem ser abertos (visualização via link assinado) ou removidos; no
                  detalhe do profissional, os nomes dos arquivos são clicáveis.
                </li>
              </ol>
            </div>

            {/* Bloco 1.1: Indexação dos Comprovantes e Busca por Palavras */}
            <div className="p-4 rounded-xl border border-orange-200 bg-orange-50/70 space-y-2">
              <h4 className="font-semibold text-orange-950 flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-orange-600" /> Indexação dos Arquivos
                Comprobatórios e Busca por Palavras
              </h4>
              <ul className="text-xs list-disc list-inside space-y-1.5 text-slate-700 pl-1">
                <li>
                  <strong>O que é indexado:</strong> ao anexar um comprovante, o{' '}
                  <strong>texto de cada PDF</strong> é extraído e gravado no índice de conteúdo do
                  sistema, até o limite de <strong>25 milhões de caracteres</strong> por
                  profissional. Imagens (PNG, JPG, WEBP) <strong>não são lidas</strong> — o sistema
                  não possui OCR — e ficam apenas armazenadas.
                </li>
                <li>
                  <strong>Filtro "Buscar nos Arquivos Comprobatórios":</strong> na listagem, digite
                  uma ou mais palavras para pesquisar <strong>dentro do conteúdo indexado</strong>{' '}
                  dos comprovantes (o texto é comparado sem acentos). A lista passa a mostrar apenas
                  os profissionais cujos arquivos contêm as palavras; com o campo vazio, o
                  comportamento da listagem é o padrão.
                </li>
                <li>
                  <strong>Auditoria da indexação:</strong> cada comprovante sobe é registrado como
                  <em> indexado</em>; um salvo que sai e outro entra no mesmo salvamento, como{' '}
                  <em>substituído</em>; um salvo removido, como <em>removido</em> — sempre com o
                  nome/código do profissional e a quantidade de caracteres indexados. Ao excluir o
                  profissional, todos os comprovantes dele são desindexados com o nome/código dele.
                </li>
              </ul>
            </div>

            {/* Bloco 2: Regra de Classificação Automática pela Data de Admissão */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 space-y-2">
              <h4 className="font-semibold text-amber-950 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-700" /> Regra de Classificação Automática da
                Classe
              </h4>
              <p className="text-xs text-amber-900 font-medium">
                A classe do profissional é determinada automaticamente a partir do ano da{' '}
                <strong>Data de Admissão</strong> em comparação ao ano vigente (
                {new Date().getFullYear()}):
              </p>
              <ul className="text-xs list-disc list-inside space-y-1.5 text-slate-700 pl-1">
                <li>
                  <strong>Antigos na Rede:</strong> Profissionais admitidos em anos{' '}
                  <strong>ANTERIORES</strong> ao ano vigente (ano da admissão &lt;{' '}
                  {new Date().getFullYear()}).
                </li>
                <li>
                  <strong>Novos na Rede:</strong> Profissionais admitidos{' '}
                  <strong>NO ANO VIGENTE</strong> (ano da admissão = {new Date().getFullYear()}).
                </li>
                <li>
                  <strong>Registros antigos sem data de admissão:</strong> Profissionais previamente
                  cadastrados sem data de admissão são classificados por padrão como{' '}
                  <em>"Antigos na Rede"</em>, garantindo que nada quebre e preservando a
                  continuidade operacional.
                </li>
                <li>
                  <strong>Derivação ao salvar:</strong> Ao preencher a data de admissão no
                  formulário, a classe é atualizada automaticamente, sendo revalidada e gravada de
                  forma consistente no salvamento.
                </li>
              </ul>
            </div>

            {/* Bloco 3: Vagas Já Ocupadas e Confirmação de Substituição */}
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/80 space-y-2">
              <h4 className="font-semibold text-amber-950 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" /> Tratamento de Vagas Já Ocupadas
              </h4>
              <p className="text-xs text-amber-900 font-medium">
                O sistema impede substituições silenciosas e protege a integridade dos vínculos:
              </p>
              <ul className="text-xs list-disc list-inside space-y-1.5 text-slate-700 pl-1">
                <li>
                  <strong>Alerta imediato:</strong> Ao selecionar uma vaga que já esteja ocupada por
                  outro profissional, o sistema emite um alerta claro informando o nome do ocupante
                  atual.
                </li>
                <li>
                  <strong>Confirmação explícita:</strong> Ao salvar o cadastro, é exibido um modal
                  de confirmação nomeando o ocupante anterior e o novo profissional. A substituição
                  só ocorre se confirmada expressamente pelo usuário; caso cancele, nada é alterado.
                </li>
                <li>
                  <strong>Limpeza de vínculo e integridade:</strong> Após confirmada a substituição,
                  o vínculo anterior é removido para que não fique órfão, a vaga recebe o novo
                  profissional como ocupante oficial (status <em>OCUPADA</em>) e a operação é
                  detalhada na Auditoria.
                </li>
              </ul>
            </div>

            {/* Bloco 3.1: Escolha Cargo ou Função antes da vaga */}
            <div className="p-4 rounded-xl border border-violet-200 bg-violet-50/60 space-y-2">
              <h4 className="font-semibold text-violet-950 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-violet-700" /> Vínculo de Vagas: Cargo ou Função
              </h4>
              <p className="text-xs text-violet-900 font-medium">
                Ao adicionar uma vaga da unidade escolar, <strong>antes de escolher a vaga</strong>{' '}
                o sistema pergunta se a vaga a vincular é de um <strong>Cargo</strong> ou de uma{' '}
                <strong>Função</strong>:
              </p>
              <ul className="text-xs list-disc list-inside space-y-1.5 text-slate-700 pl-1">
                <li>
                  <strong>Vaga de Cargo:</strong> o campo{' '}
                  <em>"Ocupação (Cargo ocupado na vaga)"</em> aparece <strong>antes</strong> da
                  seleção da vaga e <strong>filtra</strong> o combobox, que lista somente as vagas
                  do tipo <strong>Cargo</strong> da unidade/ano escolhidos que estejam{' '}
                  <strong>disponíveis</strong> (titular da vaga vazio OU ocupante vazio) e sejam{' '}
                  <strong>do mesmo cargo</strong> escolhido. Sem candidatas, uma mensagem
                  explicativa substitui o combobox.
                </li>
                <li>
                  <strong>Vaga de Função:</strong> o combobox lista somente as vagas{' '}
                  <strong>ABERTAS (sem ocupante)</strong> das funções que possuem{' '}
                  <strong>cargos vinculados</strong> no Cadastro de Funções.
                </li>
                <li>
                  <strong>Dependência dinâmica:</strong> trocar a escolha — ou o cargo — limpa a
                  vaga selecionada e recarrega as opções compatíveis; nunca é possível misturar
                  vagas de cargo com vínculo de função (e vice-versa).
                </li>
                <li>
                  <strong>Titularidade:</strong> se a escolha for <em>Função</em>, a marcação de
                  titularidade fica <strong>sempre desligada e desabilitada</strong>, porque função
                  não tem titular — <strong>só ocupante</strong>. Se a escolha for <em>Cargo</em>, a
                  titularidade continua marcável como antes (Titular/Suplente).
                </li>
                <li>
                  <strong>Vaga já ocupada:</strong> a lista ainda pode trazer vagas com titular
                  preenchido mas ocupante vazio (ou vice-versa); ao selecionar uma vaga ocupada por
                  outro profissional, o alerta e a confirmação de substituição continuam valendo.
                </li>
              </ul>
            </div>

            {/* Bloco 4: Vínculos com Vagas e Rastreabilidade */}
            <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/50 space-y-2">
              <h4 className="font-semibold text-emerald-950 flex items-center gap-2">
                <Info className="w-4 h-4 text-emerald-600" /> Vínculo de Vagas e Auditoria
              </h4>
              <ul className="text-xs list-disc list-inside space-y-1 text-slate-700 pl-1">
                <li>
                  O profissional pode ser vinculado a uma ou mais vagas da sua unidade escolar, com
                  definição de titularidade (apenas para vagas de <strong>Cargo</strong>) e cargo
                  ocupado.
                </li>
                <li>
                  A listagem e o detalhe indicam se cada vaga vinculada é de <em>Cargo</em> ou de{' '}
                  <em>Função</em>; vínculos de função aparecem sempre como <strong>Ocupante</strong>
                  .
                </li>
                <li>
                  Ao salvar a alocação, a vaga fica com o status <strong>OCUPADA</strong>, nome do
                  ocupante preenchido e cargo gravado (quando aplicável).
                </li>
                <li>
                  Ao desvincular uma vaga, a vaga retorna automaticamente ao status{' '}
                  <strong>ABERTA</strong>, com o nome do ocupante limpo.
                </li>
                <li>
                  <strong>Exclusão de profissional com vínculos em vagas:</strong> ao clicar em
                  excluir, o sistema verifica ANTES se o profissional é titular e/ou ocupante de
                  vagas e exibe uma confirmação amigável listando cada vaga e o papel (Titular,
                  Ocupante ou Titular e Ocupante). Nunca aparece o erro bruto de banco de dados.
                </li>
                <li>
                  Ao confirmar a opção <strong>"Remover Vínculos e Excluir"</strong>, os vínculos
                  são zerados (profissional titular e/ou ocupante, nome do ocupante limpo), a vaga
                  retorna ao status <strong>ABERTA</strong> pela regra de consistência
                  ocupante/status, a liberação é registrada na <strong>Auditoria</strong> (vaga,
                  papel e valores antigos → novos) e, só então, o profissional é excluído. Ao
                  cancelar, nada é alterado.
                </li>
                <li>
                  Profissional <strong>sem vínculos</strong> com vagas é excluído normalmente, com a
                  confirmação simples.
                </li>
                <li>
                  Todas as operações de criação, edição, substituição e exclusão registram na{' '}
                  <strong>Auditoria</strong> os valores completos — inclusive a{' '}
                  <strong>Classificação no Concurso</strong>, as{' '}
                  <strong>Especialidade(s) do Profissional</strong> (lista antiga → nova) e o{' '}
                  <strong>tipo da vaga (Cargo/Função)</strong> — garantindo rastreabilidade
                  histórica.
                </li>
              </ul>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100 mt-2">
            <Button
              type="button"
              onClick={() => setOpenAjuda(false)}
              className="bg-[#0B2545] hover:bg-[#133A68] text-white"
            >
              Entendido
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de Confirmação Explícita de Substituição de Ocupante de Vaga */}
      <AlertDialog
        open={modalSubstituicaoOpen}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setModalSubstituicaoOpen(false)
          }
        }}
      >
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              Confirmação de Substituição de Ocupante
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-xs text-slate-700 space-y-3 pt-2">
                <p>
                  A alocação de <strong>"{formNome.trim()}"</strong> inclui vaga(s) que já se
                  encontram <strong>ocupadas por outro profissional</strong>:
                </p>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {conflitosSubstituicao.map((conf, idx) => (
                    <div
                      key={conf.vagaId || idx}
                      className="p-3 bg-amber-50/80 rounded-lg border border-amber-300 text-xs space-y-1"
                    >
                      <div className="font-semibold text-amber-950">
                        {conf.vagaCodigo ? `${conf.vagaCodigo} - ` : ''}
                        {conf.vagaFuncao}
                      </div>
                      <div className="text-slate-700 flex items-center justify-between">
                        <span>Ocupante anterior:</span>
                        <span className="font-bold text-rose-700">{conf.ocupanteAtualNome}</span>
                      </div>
                      <div className="text-slate-700 flex items-center justify-between">
                        <span>Novo ocupante:</span>
                        <span className="font-bold text-emerald-700">{formNome.trim()}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-2.5 bg-slate-100 rounded-md border border-slate-200 text-[11px] text-slate-600 space-y-1">
                  <p className="font-semibold text-slate-800">O que acontecerá ao confirmar:</p>
                  <ul className="list-disc list-inside space-y-0.5 pl-1">
                    <li>O vínculo do profissional anterior com esta vaga será removido.</li>
                    <li>
                      A vaga passará a ter o nome de <strong>"{formNome.trim()}"</strong> como
                      ocupante oficial.
                    </li>
                    <li>A substituição será registrada no histórico da Auditoria.</li>
                  </ul>
                  <p className="text-slate-500 italic pt-1">
                    Se você cancelar, nenhuma alteração será salva no sistema.
                  </p>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={saving}
              onClick={() => {
                setModalSubstituicaoOpen(false)
              }}
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarSubstituicao}
              disabled={saving}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Substituindo...
                </>
              ) : (
                'Confirmar e Substituir'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de Exclusão */}
      <AlertDialog
        open={Boolean(deletingProfissional)}
        onOpenChange={(open) => {
          if (!open && !saving && !carregandoVinculosExclusao) setDeletingProfissional(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle
              className={`flex items-center gap-2 ${
                vinculosExclusao.length > 0 ? 'text-amber-700' : 'text-rose-600'
              }`}
            >
              {vinculosExclusao.length > 0 ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <Trash2 className="w-5 h-5" />
              )}
              {vinculosExclusao.length > 0
                ? 'Profissional Vinculado a Vagas'
                : 'Excluir Profissional?'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600 space-y-2">
              {carregandoVinculosExclusao ? (
                <p className="flex items-center gap-2 text-slate-600 py-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verificando vínculos deste profissional com vagas...
                </p>
              ) : vinculosExclusao.length > 0 ? (
                <>
                  <p>
                    Tem certeza que deseja excluir o cadastro do profissional{' '}
                    <strong>"{deletingProfissional?.nome}"</strong> ({deletingProfissional?.codigo}
                    )? Este profissional possui <strong>vínculos ativos com vagas</strong>:
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {vinculosExclusao.map((v) => (
                      <div
                        key={v.vaga_id}
                        className="p-2.5 bg-amber-50/80 rounded-md border border-amber-200 text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-800">
                          {v.vaga_codigo ? `${v.vaga_codigo} - ` : ''}
                          {v.vaga_funcao || 'Vaga'}
                        </span>
                        <span className="font-medium text-amber-800 whitespace-nowrap">
                          {rotuloPapelVinculoExclusao(v.papel)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-rose-700 bg-rose-50 p-2.5 rounded-md border border-rose-200">
                    Ao confirmar, os vínculos serão liberados (titular e/ou ocupante zerados, nome
                    do ocupante limpo), as vagas retornarão ao status <strong>Aberta</strong> — pela
                    regra de consistência ocupante/status —, a liberação será registrada na{' '}
                    <strong>Auditoria</strong> e o profissional será excluído. Ao cancelar, nada é
                    alterado.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Tem certeza que deseja excluir o cadastro do profissional{' '}
                    <strong>"{deletingProfissional?.nome}"</strong> ({deletingProfissional?.codigo}
                    )?
                  </p>
                  <p className="text-emerald-700 bg-emerald-50 p-2.5 rounded-md border border-emerald-200">
                    Este profissional não possui vínculos com vagas. A exclusão não afetará nenhuma
                    vaga.
                  </p>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving || carregandoVinculosExclusao}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={saving || carregandoVinculosExclusao}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {saving
                ? 'Excluindo...'
                : vinculosExclusao.length > 0
                  ? 'Remover Vínculos e Excluir'
                  : 'Confirmar Exclusão'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
