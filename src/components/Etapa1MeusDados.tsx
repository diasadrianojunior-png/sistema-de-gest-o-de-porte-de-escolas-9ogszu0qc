import { useEffect, useMemo, useState } from 'react'
import { Info, Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { getCargos } from '@/services/apoio'
import { getUnidadesEscolares } from '@/services/unidades-escolares'
import { getGeneros } from '@/services/generos'
import { getEtnias } from '@/services/etnias'
import { getEstadosCivis } from '@/services/estado-civil'
import { getTurmas } from '@/services/turmas'
import { getMeuProfissional, salvarMeusDados, erroMensagem } from '@/services/meus-dados-inscricao'
import { PERIODOS_VAGA } from '@/services/vagas'
import { formatarCpf, validarCpf, STATUS_PROFISSIONAL } from '@/services/profissionais'
import type {
  UnidadeEscolar,
  Cargo,
  Genero,
  Etnia,
  EstadoCivil,
  Turma,
} from '@/types/gestao-escolar'

interface Etapa1MeusDadosProps {
  /** Ano letivo alvo: ano do edital selecionado − 1 */
  anoLetivoAlvo: number | null
  /** Chamado após gravação bem-sucedida da etapa */
  onGravado: (resultado: { profissional_codigo: string | null; vaga_codigo: string | null }) => void
}

const porNome = <T extends { nome: string }>(lista: T[]) =>
  [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

/** Estado do formulário da Etapa 1 (dados do profissional + vaga do ano edital − 1) */
type FormEtapa1 = {
  nome: string
  cpf: string
  data_nascimento: string
  genero_id: string
  etnia_id: string
  estado_civil_id: string
  fone_residencial: string
  fone_celular: string
  fone_recados: string
  matricula: string
  data_admissao: string
  status_profissional: string
  classificacao_concurso: string
  vaga_unidade_escolar_id: string
  vaga_cargo_id: string
  vaga_turma_id: string
  vaga_periodo: string
}

const FORM_VAZIO: FormEtapa1 = {
  nome: '',
  cpf: '',
  data_nascimento: '',
  genero_id: '',
  etnia_id: '',
  estado_civil_id: '',
  fone_residencial: '',
  fone_celular: '',
  fone_recados: '',
  matricula: '',
  data_admissao: '',
  status_profissional: '',
  classificacao_concurso: '',
  vaga_unidade_escolar_id: '',
  vaga_cargo_id: '',
  vaga_turma_id: '',
  vaga_periodo: '',
}

/**
 * Etapa 1 do fluxo de inscrição: "Atualização dos Meus Dados".
 * O candidato vê e grava SOMENTE os próprios dados (vínculo por e-mail da conta
 * logada) referentes ao ano letivo anterior ao do edital selecionado: o registro
 * de Profissional e a vaga por ele ocupada naquele ano (unidade, função/cargo,
 * período/turma). Sem profissional ou sem vaga, são criados na gravação.
 */
export function Etapa1MeusDados({ anoLetivoAlvo, onGravado }: Etapa1MeusDadosProps) {
  const { toast } = useToast()
  // Inicia false: sem edital selecionado não há o que carregar (evita spinner eterno);
  // o efeito abaixo só ativa o spinner quando há ano letivo alvo.
  const [carregando, setCarregando] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [form, setForm] = useState<FormEtapa1>(FORM_VAZIO)

  const [unidades, setUnidades] = useState<UnidadeEscolar[]>([])
  const [cargos, setCargos] = useState<Cargo[]>([])
  const [turmas, setTurmas] = useState<Turma[]>([])
  const [generos, setGeneros] = useState<Genero[]>([])
  const [etnias, setEtnias] = useState<Etnia[]>([])
  const [estadosCivis, setEstadosCivis] = useState<EstadoCivil[]>([])

  const set = (campo: keyof FormEtapa1, valor: string) =>
    setForm((atual) => ({ ...atual, [campo]: valor }))

  useEffect(() => {
    let ativo = true
    Promise.all([
      getUnidadesEscolares(),
      getCargos(),
      getTurmas(),
      getGeneros(),
      getEtnias(),
      getEstadosCivis(),
    ])
      .then(([u, c, t, g, et, ec]) => {
        if (!ativo) return
        setUnidades(porNome(u))
        setCargos(porNome(c))
        setTurmas(porNome(t))
        setGeneros(porNome(g))
        setEtnias(porNome(et))
        setEstadosCivis(porNome(ec))
      })
      .catch((e: unknown) => {
        if (!ativo) return
        toast({
          title: 'Erro ao carregar dados da etapa',
          description: erroMensagem(e, 'Não foi possível carregar catálogos e cadastros de apoio.'),
          variant: 'destructive',
        })
      })
    return () => {
      ativo = false
    }
  }, [toast])

  // Carrega os PRÓPRIOS dados do ano alvo (edital − 1); sem profissional, abre vazio
  useEffect(() => {
    if (!anoLetivoAlvo) return
    let ativo = true
    setCarregando(true)
    getMeuProfissional(anoLetivoAlvo)
      .then((dados) => {
        if (!ativo) return
        if (!dados?.profissional) {
          setForm(FORM_VAZIO)
          return
        }
        const p = dados.profissional
        const primeiraMatricula = p.matriculas_admissoes?.[0] ?? null
        setForm({
          nome: p.nome ?? '',
          cpf: p.cpf ? formatarCpf(p.cpf) : '',
          data_nascimento: p.data_nascimento?.slice(0, 10) ?? '',
          genero_id: p.genero_id ?? '',
          etnia_id: p.etnia_id ?? '',
          estado_civil_id: p.estado_civil_id ?? '',
          fone_residencial: p.fone_residencial ?? '',
          fone_celular: p.fone_celular ?? '',
          fone_recados: p.fone_recados ?? '',
          matricula: primeiraMatricula?.matricula ?? '',
          data_admissao: primeiraMatricula?.data_admissao?.slice(0, 10) ?? '',
          status_profissional: p.status_profissional ?? '',
          classificacao_concurso: p.classificacao_concurso ?? '',
          vaga_unidade_escolar_id: dados.vaga?.unidade_escolar_id ?? '',
          vaga_cargo_id: dados.vaga?.cargo_id ?? '',
          vaga_turma_id: dados.vaga?.turma_id ?? '',
          vaga_periodo: dados.vaga?.periodo ?? '',
        })
      })
      .catch((e: unknown) => {
        if (!ativo) return
        toast({
          title: 'Erro ao carregar seus dados',
          description: erroMensagem(e, 'Não foi possível localizar seus dados.'),
          variant: 'destructive',
        })
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [anoLetivoAlvo, toast])

  const turmasDaUnidade = useMemo(
    () =>
      turmas.filter(
        (t) =>
          !form.vaga_unidade_escolar_id || t.unidade_escolar_id === form.vaga_unidade_escolar_id,
      ),
    [turmas, form.vaga_unidade_escolar_id],
  )

  const validarFormulario = (): string | null => {
    if (!form.nome.trim()) return 'Informe o seu nome completo.'
    if (!validarCpf(form.cpf))
      return 'Informe um CPF válido (11 dígitos com dígitos verificadores conferindo).'
    if (!form.matricula.trim()) return 'Informe a sua Matrícula.'
    if (!form.status_profissional) return 'Informe o seu Status do Profissional.'
    if (!form.vaga_unidade_escolar_id)
      return 'Informe a Unidade Escolar da vaga ocupada no ano letivo.'
    if (!form.vaga_cargo_id) return 'Informe o Cargo (função) da vaga ocupada no ano letivo.'
    return null
  }

  const gravar = async () => {
    if (!anoLetivoAlvo) {
      toast({
        title: 'Selecione o edital',
        description: 'O edital define o ano letivo dos seus dados (ano do edital − 1).',
        variant: 'destructive',
      })
      return
    }
    const erro = validarFormulario()
    if (erro) {
      toast({ title: 'Campos obrigatórios pendentes', description: erro, variant: 'destructive' })
      return
    }
    setGravando(true)
    try {
      const r = await salvarMeusDados(anoLetivoAlvo, {
        nome: form.nome,
        cpf: form.cpf,
        data_nascimento: form.data_nascimento || null,
        genero_id: form.genero_id || null,
        etnia_id: form.etnia_id || null,
        estado_civil_id: form.estado_civil_id || null,
        fone_residencial: form.fone_residencial || null,
        fone_celular: form.fone_celular || null,
        fone_recados: form.fone_recados || null,
        matricula: form.matricula,
        data_admissao: form.data_admissao || null,
        status_profissional: form.status_profissional,
        classificacao_concurso: form.classificacao_concurso || null,
        vaga_unidade_escolar_id: form.vaga_unidade_escolar_id,
        vaga_cargo_id: form.vaga_cargo_id,
        vaga_turma_id: form.vaga_turma_id || null,
        vaga_periodo: form.vaga_periodo || null,
      })
      toast({
        title: 'Etapa 1 gravada',
        description: `Seus dados do ano letivo ${anoLetivoAlvo} foram salvos (Profissional ${r.profissional_codigo ?? '—'}, Vaga ${r.vaga_codigo ?? '—'}).`,
      })
      onGravado({ profissional_codigo: r.profissional_codigo, vaga_codigo: r.vaga_codigo })
    } catch (e: unknown) {
      toast({
        title: 'Não foi possível gravar seus dados',
        description: erroMensagem(e, 'Erro inesperado ao gravar seus dados.'),
        variant: 'destructive',
      })
    } finally {
      setGravando(false)
    }
  }

  const classeCampo =
    'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm'

  // Sem edital selecionado não há ano letivo alvo: orienta em vez de girar eternamente
  if (!anoLetivoAlvo && !carregando) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-2 py-8 text-sm text-muted-foreground">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <Info className="h-4 w-4" /> Selecione o edital para começar
          </span>
          <p>
            Selecione o edital acima (na linha "Edital de inscrição") para definir o ano letivo dos
            seus dados — edital 2027 → dados de 2026. Após escolher o edital, o formulário carrega
            automaticamente os seus dados daquele ano.
          </p>
        </CardContent>
      </Card>
    )
  }

  if (carregando) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando seus dados…
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Etapa 1 — Atualização dos Meus Dados (Ano Letivo {anoLetivoAlvo ?? '—'})
        </CardTitle>
        <CardDescription>
          Antes de manifestar interesse, confirme seus dados do ano letivo anterior ao do edital
          (incluindo a vaga que você ocupou: unidade escolar, função/cargo e período/turma). Você
          somente pode ver e atualizar os seus próprios dados.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Dados pessoais e contatos — mesmo formulário do Módulo de Profissionais */}
        <fieldset className="space-y-4 rounded-md border p-4">
          <legend className="px-1 text-sm font-semibold">Dados Pessoais</legend>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="et1-nome">Nome completo *</Label>
              <Input
                id="et1-nome"
                value={form.nome}
                onChange={(e) => set('nome', e.target.value)}
                autoComplete="name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-cpf">CPF *</Label>
              <Input
                id="et1-cpf"
                inputMode="numeric"
                autoComplete="off"
                value={form.cpf}
                onChange={(e) => set('cpf', formatarCpf(e.target.value))}
                placeholder="000.000.000-00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-nascimento">Data de Nascimento</Label>
              <Input
                id="et1-nascimento"
                type="date"
                value={form.data_nascimento}
                onChange={(e) => set('data_nascimento', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-genero">Gênero</Label>
              <select
                id="et1-genero"
                className={classeCampo}
                value={form.genero_id}
                onChange={(e) => set('genero_id', e.target.value)}
              >
                <option value="">Selecione…</option>
                {generos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-etnia">Etnia</Label>
              <select
                id="et1-etnia"
                className={classeCampo}
                value={form.etnia_id}
                onChange={(e) => set('etnia_id', e.target.value)}
              >
                <option value="">Selecione…</option>
                {etnias.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-estadocivil">Estado Civil</Label>
              <select
                id="et1-estadocivil"
                className={classeCampo}
                value={form.estado_civil_id}
                onChange={(e) => set('estado_civil_id', e.target.value)}
              >
                <option value="">Selecione…</option>
                {estadosCivis.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4 rounded-md border p-4">
          <legend className="px-1 text-sm font-semibold">Contatos</legend>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="et1-fone-res">Telefone Residencial</Label>
              <Input
                id="et1-fone-res"
                type="tel"
                autoComplete="tel"
                value={form.fone_residencial}
                onChange={(e) => set('fone_residencial', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-fone-cel">Telefone Celular</Label>
              <Input
                id="et1-fone-cel"
                type="tel"
                autoComplete="tel"
                value={form.fone_celular}
                onChange={(e) => set('fone_celular', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-fone-rec">Telefone de Recados</Label>
              <Input
                id="et1-fone-rec"
                type="tel"
                autoComplete="off"
                value={form.fone_recados}
                onChange={(e) => set('fone_recados', e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4 rounded-md border p-4">
          <legend className="px-1 text-sm font-semibold">Matrícula e Admissão</legend>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="et1-matricula">Matrícula *</Label>
              <Input
                id="et1-matricula"
                inputMode="numeric"
                autoComplete="off"
                value={form.matricula}
                onChange={(e) => set('matricula', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-admissao">Data de Admissão</Label>
              <Input
                id="et1-admissao"
                type="date"
                value={form.data_admissao}
                onChange={(e) => set('data_admissao', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-status">Status do Profissional *</Label>
              <select
                id="et1-status"
                className={classeCampo}
                value={form.status_profissional}
                onChange={(e) => set('status_profissional', e.target.value)}
              >
                <option value="">Selecione…</option>
                {STATUS_PROFISSIONAL.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-classif">Classificação no Concurso</Label>
              <Input
                id="et1-classif"
                value={form.classificacao_concurso}
                onChange={(e) => set('classificacao_concurso', e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4 rounded-md border p-4">
          <legend className="px-1 text-sm font-semibold">
            Vaga Ocupada no Ano Letivo {anoLetivoAlvo ?? '—'} *
          </legend>
          <p className="text-xs text-muted-foreground">
            Unidade escolar, função/cargo, período e turma da vaga que você ocupou (ou ocupa) neste
            ano letivo. Se ainda não existir registro, ela será criada na gravação.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="et1-unidade">Unidade Escolar *</Label>
              <select
                id="et1-unidade"
                className={classeCampo}
                value={form.vaga_unidade_escolar_id}
                onChange={(e) => {
                  set('vaga_unidade_escolar_id', e.target.value)
                  set('vaga_turma_id', '')
                }}
              >
                <option value="">Selecione…</option>
                {unidades.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-cargo">Cargo (Função) *</Label>
              <select
                id="et1-cargo"
                className={classeCampo}
                value={form.vaga_cargo_id}
                onChange={(e) => set('vaga_cargo_id', e.target.value)}
              >
                <option value="">Selecione…</option>
                {cargos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-periodo">Período</Label>
              <select
                id="et1-periodo"
                className={classeCampo}
                value={form.vaga_periodo}
                onChange={(e) => set('vaga_periodo', e.target.value)}
              >
                <option value="">Sem período (Geral)</option>
                {PERIODOS_VAGA.filter((p) => p.valor !== 'SEM').map((p) => (
                  <option key={p.valor} value={p.valor}>
                    {p.rotulo}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="et1-turma">Turma</Label>
              <select
                id="et1-turma"
                className={classeCampo}
                value={form.vaga_turma_id}
                onChange={(e) => set('vaga_turma_id', e.target.value)}
              >
                <option value="">Sem turma</option>
                {turmasDaUnidade.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>

        <div className="flex justify-end">
          <Button onClick={gravar} disabled={gravando || !anoLetivoAlvo}>
            {gravando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Gravar Meus Dados
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
