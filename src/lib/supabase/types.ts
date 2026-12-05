// AVOID UPDATING THIS FILE DIRECTLY. It is automatically generated.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      anos_series: {
        Row: {
          ano_letivo: number
          codigo: string | null
          created_at: string
          etapa_id: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          codigo?: string | null
          created_at?: string
          etapa_id?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          codigo?: string | null
          created_at?: string
          etapa_id?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "anos_series_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "etapas"
            referencedColumns: ["id"]
          },
        ]
      }
      auditoria: {
        Row: {
          acao: string
          codigo: string | null
          created_at: string
          descricao: string
          detalhes: Json | null
          entidade: string
          id: string
          registro_codigo: string | null
          usuario_email: string
          usuario_id: string | null
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          codigo?: string | null
          created_at?: string
          descricao: string
          detalhes?: Json | null
          entidade: string
          id?: string
          registro_codigo?: string | null
          usuario_email?: string
          usuario_id?: string | null
          usuario_nome?: string
        }
        Update: {
          acao?: string
          codigo?: string | null
          created_at?: string
          descricao?: string
          detalhes?: Json | null
          entidade?: string
          id?: string
          registro_codigo?: string | null
          usuario_email?: string
          usuario_id?: string | null
          usuario_nome?: string
        }
        Relationships: []
      }
      cargos: {
        Row: {
          ativo: boolean | null
          carga_horaria: string | null
          codigo: string | null
          created_at: string
          docente: boolean | null
          id: string
          natureza: string | null
          nome: string
          permite_migracao_profissionais: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          carga_horaria?: string | null
          codigo?: string | null
          created_at?: string
          docente?: boolean | null
          id?: string
          natureza?: string | null
          nome: string
          permite_migracao_profissionais?: boolean
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          carga_horaria?: string | null
          codigo?: string | null
          created_at?: string
          docente?: boolean | null
          id?: string
          natureza?: string | null
          nome?: string
          permite_migracao_profissionais?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      configuracao_rh: {
        Row: {
          ano_letivo: number
          codigo: string | null
          created_at: string
          id: string
          observacao: string | null
          status: string
          tipo_atendimento: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          codigo?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          status?: string
          tipo_atendimento: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          codigo?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          status?: string
          tipo_atendimento?: string
          updated_at?: string
        }
        Relationships: []
      }
      configuracao_rh_linha: {
        Row: {
          base_calculo: string
          cargo_id: string | null
          codigo: string | null
          configuracao_rh_id: string
          created_at: string
          etapas_filtro: Json | null
          funcao_id: string | null
          id: string
          observacao: string | null
          ordem: number
          tipo_linha: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_calculo: string
          cargo_id?: string | null
          codigo?: string | null
          configuracao_rh_id: string
          created_at?: string
          etapas_filtro?: Json | null
          funcao_id?: string | null
          id?: string
          observacao?: string | null
          ordem?: number
          tipo_linha?: string
          updated_at?: string
        }
        Update: {
          base_calculo?: string
          cargo_id?: string | null
          codigo?: string | null
          configuracao_rh_id?: string
          created_at?: string
          etapas_filtro?: Json | null
          funcao_id?: string | null
          id?: string
          observacao?: string | null
          ordem?: number
          tipo_linha?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "configuracao_rh_linha_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "configuracao_rh_linha_configuracao_rh_id_fkey"
            columns: ["configuracao_rh_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "configuracao_rh_linha_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracao_rh_linha_cargo: {
        Row: {
          cargo_id: string
          condicao: string
          created_at: string
          id: string
          linha_id: string
        }
        ComputedFields: never
        Insert: {
          cargo_id: string
          condicao?: string
          created_at?: string
          id?: string
          linha_id: string
        }
        Update: {
          cargo_id?: string
          condicao?: string
          created_at?: string
          id?: string
          linha_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "configuracao_rh_linha_cargo_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "configuracao_rh_linha_cargo_linha_id_fkey"
            columns: ["linha_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh_linha"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracao_rh_nivel: {
        Row: {
          codigo: string | null
          codigo_nivel: string
          configuracao_rh_id: string
          created_at: string
          id: string
          max_alunos: number | null
          min_alunos: number
          observacao: string | null
          ordem: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          codigo_nivel: string
          configuracao_rh_id: string
          created_at?: string
          id?: string
          max_alunos?: number | null
          min_alunos?: number
          observacao?: string | null
          ordem?: number
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          codigo_nivel?: string
          configuracao_rh_id?: string
          created_at?: string
          id?: string
          max_alunos?: number | null
          min_alunos?: number
          observacao?: string | null
          ordem?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "configuracao_rh_nivel_configuracao_rh_id_fkey"
            columns: ["configuracao_rh_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracao_rh_vaga: {
        Row: {
          codigo: string | null
          created_at: string
          dias_semana: number | null
          id: string
          linha_id: string
          modalidade: string
          nivel_id: string
          quantidade: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          dias_semana?: number | null
          id?: string
          linha_id: string
          modalidade?: string
          nivel_id: string
          quantidade?: number
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          dias_semana?: number | null
          id?: string
          linha_id?: string
          modalidade?: string
          nivel_id?: string
          quantidade?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "configuracao_rh_vaga_linha_id_fkey"
            columns: ["linha_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh_linha"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "configuracao_rh_vaga_nivel_id_fkey"
            columns: ["nivel_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh_nivel"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_email: {
        Row: {
          ativa: boolean
          codigo: string | null
          created_at: string
          criptografia: string
          descricao: string
          email_from: string
          host: string
          id: string
          limite_diario: number | null
          nome_from: string
          porta: number
          reply_to: string | null
          senha_smtp_encrypted: string | null
          updated_at: string
          usuario_smtp: string
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          codigo?: string | null
          created_at?: string
          criptografia?: string
          descricao: string
          email_from: string
          host: string
          id?: string
          limite_diario?: number | null
          nome_from: string
          porta?: number
          reply_to?: string | null
          senha_smtp_encrypted?: string | null
          updated_at?: string
          usuario_smtp: string
        }
        Update: {
          ativa?: boolean
          codigo?: string | null
          created_at?: string
          criptografia?: string
          descricao?: string
          email_from?: string
          host?: string
          id?: string
          limite_diario?: number | null
          nome_from?: string
          porta?: number
          reply_to?: string | null
          senha_smtp_encrypted?: string | null
          updated_at?: string
          usuario_smtp?: string
        }
        Relationships: []
      }
      distribuicao: {
        Row: {
          ano_letivo: number
          created_at: string
          id: string
          identificador: string
          profissional_id: string
          updated_at: string
          vaga_id: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          created_at?: string
          id?: string
          identificador: string
          profissional_id: string
          updated_at?: string
          vaga_id: string
        }
        Update: {
          ano_letivo?: number
          created_at?: string
          id?: string
          identificador?: string
          profissional_id?: string
          updated_at?: string
          vaga_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "distribuicao_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distribuicao_vaga_id_fkey"
            columns: ["vaga_id"]
            isOneToOne: false
            referencedRelation: "vaga"
            referencedColumns: ["id"]
          },
        ]
      }
      editais_arquivos_indice: {
        Row: {
          busca: unknown
          caminho: string
          caracteres_indexados: number
          created_at: string
          edital_id: string
          id: string
          indexado_em: string
          nome_arquivo: string
          texto_indexado: string
          tipo_arquivo: string
        }
        ComputedFields: never
        Insert: {
          busca?: never
          caminho: string
          caracteres_indexados?: number
          created_at?: string
          edital_id: string
          id?: string
          indexado_em?: string
          nome_arquivo: string
          texto_indexado?: string
          tipo_arquivo: string
        }
        Update: {
          busca?: never
          caminho?: string
          caracteres_indexados?: number
          created_at?: string
          edital_id?: string
          id?: string
          indexado_em?: string
          nome_arquivo?: string
          texto_indexado?: string
          tipo_arquivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "editais_arquivos_indice_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "editais_movimentacao"
            referencedColumns: ["id"]
          },
        ]
      }
      editais_movimentacao: {
        Row: {
          ano_letivo: number
          arquivo_nome: string | null
          arquivo_path: string | null
          arquivo_tamanho_bytes: number | null
          created_at: string
          data_inicio_inscricao_educacao_especial: string
          data_inicio_inscricao_geral: string
          data_termino_inscricao_educacao_especial: string
          data_termino_inscricao_geral: string
          id: string
          identificador: string
          numero_edital: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          arquivo_nome?: string | null
          arquivo_path?: string | null
          arquivo_tamanho_bytes?: number | null
          created_at?: string
          data_inicio_inscricao_educacao_especial: string
          data_inicio_inscricao_geral: string
          data_termino_inscricao_educacao_especial: string
          data_termino_inscricao_geral: string
          id?: string
          identificador: string
          numero_edital: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          arquivo_nome?: string | null
          arquivo_path?: string | null
          arquivo_tamanho_bytes?: number | null
          created_at?: string
          data_inicio_inscricao_educacao_especial?: string
          data_inicio_inscricao_geral?: string
          data_termino_inscricao_educacao_especial?: string
          data_termino_inscricao_geral?: string
          id?: string
          identificador?: string
          numero_edital?: string
          updated_at?: string
        }
        Relationships: []
      }
      editais_movimentacao_cargos: {
        Row: {
          cargo_id: string
          created_at: string
          edital_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          cargo_id: string
          created_at?: string
          edital_id: string
          id?: string
        }
        Update: {
          cargo_id?: string
          created_at?: string
          edital_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "editais_movimentacao_cargos_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "editais_movimentacao_cargos_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "editais_movimentacao"
            referencedColumns: ["id"]
          },
        ]
      }
      editais_ocupacao_funcoes: {
        Row: {
          ano_letivo: number
          created_at: string
          data_inicio_inscricao: string
          data_termino_inscricao: string
          id: string
          identificador: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          created_at?: string
          data_inicio_inscricao: string
          data_termino_inscricao: string
          id?: string
          identificador?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          created_at?: string
          data_inicio_inscricao?: string
          data_termino_inscricao?: string
          id?: string
          identificador?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      editais_ocupacao_funcoes_vinculos: {
        Row: {
          created_at: string
          edital_id: string
          funcao_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edital_id: string
          funcao_id: string
          id?: string
        }
        Update: {
          created_at?: string
          edital_id?: string
          funcao_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "editais_ocupacao_funcoes_vinculos_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "editais_ocupacao_funcoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "editais_ocupacao_funcoes_vinculos_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      escolas: {
        Row: {
          codigo: string | null
          created_at: string
          endereco: string
          id: string
          municipio_id: string | null
          nome: string
          numero_alunos: number
          numero_servidores: number
          tipo_escola_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          endereco?: string
          id?: string
          municipio_id?: string | null
          nome: string
          numero_alunos?: number
          numero_servidores?: number
          tipo_escola_id?: string | null
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          endereco?: string
          id?: string
          municipio_id?: string | null
          nome?: string
          numero_alunos?: number
          numero_servidores?: number
          tipo_escola_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "escolas_municipio_id_fkey"
            columns: ["municipio_id"]
            isOneToOne: false
            referencedRelation: "municipios_rede"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escolas_tipo_escola_id_fkey"
            columns: ["tipo_escola_id"]
            isOneToOne: false
            referencedRelation: "tipos_escola"
            referencedColumns: ["id"]
          },
        ]
      }
      especializacoes: {
        Row: {
          classificacoes: string[] | null
          codigo: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          classificacoes?: string[] | null
          codigo?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          classificacoes?: string[] | null
          codigo?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      estados_civis: {
        Row: {
          codigo: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      etapas: {
        Row: {
          ano_letivo: number
          codigo: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          codigo?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          codigo?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      etnias: {
        Row: {
          codigo: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      excedentes_distribuicao: {
        Row: {
          ano_letivo: number
          created_at: string
          id: string
          identificador: string
          profissional_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          created_at?: string
          id?: string
          identificador: string
          profissional_id: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          created_at?: string
          id?: string
          identificador?: string
          profissional_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "excedentes_distribuicao_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
        ]
      }
      funcao_cargos: {
        Row: {
          cargo_id: string
          created_at: string
          funcao_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          cargo_id: string
          created_at?: string
          funcao_id: string
          id?: string
        }
        Update: {
          cargo_id?: string
          created_at?: string
          funcao_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funcao_cargos_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funcao_cargos_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      funcoes: {
        Row: {
          ativo: boolean | null
          codigo: string | null
          created_at: string
          descricao: string | null
          exige_autorizacao_semed: boolean | null
          id: string
          nome: string
          processo_ocupacao:
            | Database["public"]["Enums"]["processo_ocupacao_funcao"]
            | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo?: string | null
          created_at?: string
          descricao?: string | null
          exige_autorizacao_semed?: boolean | null
          id?: string
          nome: string
          processo_ocupacao?:
            | Database["public"]["Enums"]["processo_ocupacao_funcao"]
            | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          codigo?: string | null
          created_at?: string
          descricao?: string | null
          exige_autorizacao_semed?: boolean | null
          id?: string
          nome?: string
          processo_ocupacao?:
            | Database["public"]["Enums"]["processo_ocupacao_funcao"]
            | null
          updated_at?: string
        }
        Relationships: []
      }
      funcoes_tipos_documento: {
        Row: {
          created_at: string
          funcao_id: string
          tipo_documento_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          funcao_id: string
          tipo_documento_id: string
        }
        Update: {
          created_at?: string
          funcao_id?: string
          tipo_documento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "funcoes_tipos_documento_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "funcoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funcoes_tipos_documento_tipo_documento_id_fkey"
            columns: ["tipo_documento_id"]
            isOneToOne: false
            referencedRelation: "tipos_documento"
            referencedColumns: ["id"]
          },
        ]
      }
      generos: {
        Row: {
          codigo: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      importacoes_profissionais_catalogo: {
        Row: {
          catalogo_id: string
          created_at: string
          id: string
          importacao_lote_id: string
          tabela: string
        }
        ComputedFields: never
        Insert: {
          catalogo_id: string
          created_at?: string
          id?: string
          importacao_lote_id: string
          tabela: string
        }
        Update: {
          catalogo_id?: string
          created_at?: string
          id?: string
          importacao_lote_id?: string
          tabela?: string
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_profissionais_catalogo_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_profissionais_lote"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes_profissionais_especializacoes: {
        Row: {
          created_at: string
          especializacao_id: string
          id: string
          importacao_lote_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          especializacao_id: string
          id?: string
          importacao_lote_id: string
        }
        Update: {
          created_at?: string
          especializacao_id?: string
          id?: string
          importacao_lote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_profissionais_especializaco_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_profissionais_lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "importacoes_profissionais_especializacoe_especializacao_id_fkey"
            columns: ["especializacao_id"]
            isOneToOne: false
            referencedRelation: "especializacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes_profissionais_excecoes: {
        Row: {
          created_at: string
          email_profissional: string | null
          especialidade_nome_corrigida: string | null
          id: string
          importacao_lote_id: string
          motivo: string
          nome_profissional: string | null
          original: string
          resolvido: boolean
          titulo_corrigido: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_profissional?: string | null
          especialidade_nome_corrigida?: string | null
          id?: string
          importacao_lote_id: string
          motivo?: string
          nome_profissional?: string | null
          original: string
          resolvido?: boolean
          titulo_corrigido?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email_profissional?: string | null
          especialidade_nome_corrigida?: string | null
          id?: string
          importacao_lote_id?: string
          motivo?: string
          nome_profissional?: string | null
          original?: string
          resolvido?: boolean
          titulo_corrigido?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_profissionais_excecoes_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_profissionais_lote"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes_profissionais_itens: {
        Row: {
          created_at: string
          criado: boolean
          id: string
          importacao_lote_id: string
          profissional_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado?: boolean
          id?: string
          importacao_lote_id: string
          profissional_id: string
        }
        Update: {
          created_at?: string
          criado?: boolean
          id?: string
          importacao_lote_id?: string
          profissional_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_profissionais_itens_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_profissionais_lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "importacoes_profissionais_itens_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes_profissionais_lote: {
        Row: {
          arquivo_nome: string
          codigo: string | null
          created_at: string
          especialidades_atribuidas: number
          excecoes: number
          formacoes_atualizadas: number
          formacoes_criadas: number
          id: string
          profissionais_atualizados: number
          profissionais_novos: number
          status: string
          total_linhas: number
          updated_at: string
          usuario_email: string | null
          usuario_nome: string | null
        }
        ComputedFields: never
        Insert: {
          arquivo_nome: string
          codigo?: string | null
          created_at?: string
          especialidades_atribuidas?: number
          excecoes?: number
          formacoes_atualizadas?: number
          formacoes_criadas?: number
          id?: string
          profissionais_atualizados?: number
          profissionais_novos?: number
          status?: string
          total_linhas?: number
          updated_at?: string
          usuario_email?: string | null
          usuario_nome?: string | null
        }
        Update: {
          arquivo_nome?: string
          codigo?: string | null
          created_at?: string
          especialidades_atribuidas?: number
          excecoes?: number
          formacoes_atualizadas?: number
          formacoes_criadas?: number
          id?: string
          profissionais_atualizados?: number
          profissionais_novos?: number
          status?: string
          total_linhas?: number
          updated_at?: string
          usuario_email?: string | null
          usuario_nome?: string | null
        }
        Relationships: []
      }
      importacoes_vagas_excecoes: {
        Row: {
          campo: string
          codigo_origem: string | null
          created_at: string
          id: string
          importacao_lote_id: string
          linha: number | null
          motivo: string
          original: string
          resolvido: boolean
          unidade_nome: string | null
        }
        ComputedFields: never
        Insert: {
          campo?: string
          codigo_origem?: string | null
          created_at?: string
          id?: string
          importacao_lote_id: string
          linha?: number | null
          motivo?: string
          original?: string
          resolvido?: boolean
          unidade_nome?: string | null
        }
        Update: {
          campo?: string
          codigo_origem?: string | null
          created_at?: string
          id?: string
          importacao_lote_id?: string
          linha?: number | null
          motivo?: string
          original?: string
          resolvido?: boolean
          unidade_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_vagas_excecoes_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_vagas_lote"
            referencedColumns: ["id"]
          },
        ]
      }
      importacoes_vagas_lote: {
        Row: {
          arquivo_nome: string
          codigo: string | null
          created_at: string
          excecoes: number
          id: string
          sem_funcao: number
          sem_profissional: number
          status: string
          total_linhas: number
          updated_at: string
          usuario_email: string | null
          usuario_nome: string | null
          vagas_atualizadas: number
          vagas_novas: number
        }
        ComputedFields: never
        Insert: {
          arquivo_nome: string
          codigo?: string | null
          created_at?: string
          excecoes?: number
          id?: string
          sem_funcao?: number
          sem_profissional?: number
          status?: string
          total_linhas?: number
          updated_at?: string
          usuario_email?: string | null
          usuario_nome?: string | null
          vagas_atualizadas?: number
          vagas_novas?: number
        }
        Update: {
          arquivo_nome?: string
          codigo?: string | null
          created_at?: string
          excecoes?: number
          id?: string
          sem_funcao?: number
          sem_profissional?: number
          status?: string
          total_linhas?: number
          updated_at?: string
          usuario_email?: string | null
          usuario_nome?: string | null
          vagas_atualizadas?: number
          vagas_novas?: number
        }
        Relationships: []
      }
      inscricoes_movimentacao: {
        Row: {
          concordou_termos: boolean
          created_at: string
          edital_id: string
          fase: string
          id: string
          identificador: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          concordou_termos?: boolean
          created_at?: string
          edital_id: string
          fase: string
          id?: string
          identificador: string
          user_id: string
        }
        Update: {
          concordou_termos?: boolean
          created_at?: string
          edital_id?: string
          fase?: string
          id?: string
          identificador?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inscricoes_movimentacao_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "editais_movimentacao"
            referencedColumns: ["id"]
          },
        ]
      }
      inscricoes_ocupacao_anexos: {
        Row: {
          caminho: string
          created_at: string
          id: string
          inscricao_id: string
          nome: string
          tamanho_bytes: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          caminho: string
          created_at?: string
          id?: string
          inscricao_id: string
          nome: string
          tamanho_bytes?: number
          tipo: string
        }
        Update: {
          caminho?: string
          created_at?: string
          id?: string
          inscricao_id?: string
          nome?: string
          tamanho_bytes?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "inscricoes_ocupacao_anexos_inscricao_id_fkey"
            columns: ["inscricao_id"]
            isOneToOne: false
            referencedRelation: "inscricoes_ocupacao_funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      inscricoes_ocupacao_funcoes: {
        Row: {
          carga_horaria_pos_eja: number | null
          created_at: string
          edital_id: string
          faltas_injustificadas_ano: number | null
          id: string
          identificador: string | null
          instituicao_credenciada_mec: string | null
          justificativa_exclusao: string | null
          nota_ficha_avaliacao: number | null
          pos_graduacao_eja: boolean
          regime_adaptacao: boolean
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carga_horaria_pos_eja?: number | null
          created_at?: string
          edital_id: string
          faltas_injustificadas_ano?: number | null
          id?: string
          identificador?: string | null
          instituicao_credenciada_mec?: string | null
          justificativa_exclusao?: string | null
          nota_ficha_avaliacao?: number | null
          pos_graduacao_eja?: boolean
          regime_adaptacao?: boolean
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          carga_horaria_pos_eja?: number | null
          created_at?: string
          edital_id?: string
          faltas_injustificadas_ano?: number | null
          id?: string
          identificador?: string | null
          instituicao_credenciada_mec?: string | null
          justificativa_exclusao?: string | null
          nota_ficha_avaliacao?: number | null
          pos_graduacao_eja?: boolean
          regime_adaptacao?: boolean
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inscricoes_ocupacao_funcoes_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "editais_ocupacao_funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      inscricoes_ocupacao_funcoes_escolhidas: {
        Row: {
          created_at: string
          funcao_id: string
          id: string
          inscricao_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          funcao_id: string
          id?: string
          inscricao_id: string
        }
        Update: {
          created_at?: string
          funcao_id?: string
          id?: string
          inscricao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inscricoes_ocupacao_funcoes_escolhidas_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "funcoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inscricoes_ocupacao_funcoes_escolhidas_inscricao_id_fkey"
            columns: ["inscricao_id"]
            isOneToOne: false
            referencedRelation: "inscricoes_ocupacao_funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      inscricoes_ocupacao_processos: {
        Row: {
          created_at: string
          id: string
          inscricao_id: string
          processo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inscricao_id: string
          processo: string
        }
        Update: {
          created_at?: string
          id?: string
          inscricao_id?: string
          processo?: string
        }
        Relationships: [
          {
            foreignKeyName: "inscricoes_ocupacao_processos_inscricao_id_fkey"
            columns: ["inscricao_id"]
            isOneToOne: false
            referencedRelation: "inscricoes_ocupacao_funcoes"
            referencedColumns: ["id"]
          },
        ]
      }
      manifestacao_interesse: {
        Row: {
          created_at: string
          edital_id: string
          id: string
          identificador: string
          prioridade: number
          updated_at: string
          usuario_id: string
          vaga_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edital_id: string
          id?: string
          identificador: string
          prioridade: number
          updated_at?: string
          usuario_id: string
          vaga_id: string
        }
        Update: {
          created_at?: string
          edital_id?: string
          id?: string
          identificador?: string
          prioridade?: number
          updated_at?: string
          usuario_id?: string
          vaga_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "manifestacao_interesse_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "editais_movimentacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manifestacao_interesse_vaga_id_fkey"
            columns: ["vaga_id"]
            isOneToOne: false
            referencedRelation: "vaga"
            referencedColumns: ["id"]
          },
        ]
      }
      municipios_rede: {
        Row: {
          codigo: string | null
          created_at: string
          esfera: string
          id: string
          nome: string
          uf: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          esfera?: string
          id?: string
          nome: string
          uf?: string
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          esfera?: string
          id?: string
          nome?: string
          uf?: string
          updated_at?: string
        }
        Relationships: []
      }
      permissoes_perfil: {
        Row: {
          codigo: string | null
          created_at: string
          id: string
          menu_key: string
          menu_label: string
          ordem: number
          perfil: string
          pode_editar: boolean
          pode_ver: boolean
          suporta_edicao: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          id?: string
          menu_key: string
          menu_label: string
          ordem?: number
          perfil: string
          pode_editar?: boolean
          pode_ver?: boolean
          suporta_edicao?: boolean
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          id?: string
          menu_key?: string
          menu_label?: string
          ordem?: number
          perfil?: string
          pode_editar?: boolean
          pode_ver?: boolean
          suporta_edicao?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      permissoes_usuario: {
        Row: {
          codigo: string | null
          created_at: string
          id: string
          menu_key: string
          menu_label: string
          ordem: number
          pode_editar: boolean
          pode_ver: boolean
          suporta_edicao: boolean
          updated_at: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          id?: string
          menu_key: string
          menu_label: string
          ordem?: number
          pode_editar?: boolean
          pode_ver?: boolean
          suporta_edicao?: boolean
          updated_at?: string
          usuario_id: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          id?: string
          menu_key?: string
          menu_label?: string
          ordem?: number
          pode_editar?: boolean
          pode_ver?: boolean
          suporta_edicao?: boolean
          updated_at?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissoes_usuario_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios_sistema"
            referencedColumns: ["id"]
          },
        ]
      }
      porte_escola_ano: {
        Row: {
          ano_letivo: number
          codigo: string | null
          created_at: string
          id: string
          justificativa_mudanca: string | null
          nivel_faixa: string
          nivel_sugerido: string | null
          quantidade_alunos: number
          unidade_escolar_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          codigo?: string | null
          created_at?: string
          id?: string
          justificativa_mudanca?: string | null
          nivel_faixa: string
          nivel_sugerido?: string | null
          quantidade_alunos?: number
          unidade_escolar_id: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          codigo?: string | null
          created_at?: string
          id?: string
          justificativa_mudanca?: string | null
          nivel_faixa?: string
          nivel_sugerido?: string | null
          quantidade_alunos?: number
          unidade_escolar_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "porte_escola_ano_unidade_escolar_id_fkey"
            columns: ["unidade_escolar_id"]
            isOneToOne: false
            referencedRelation: "unidades_escolares"
            referencedColumns: ["id"]
          },
        ]
      }
      profissionais: {
        Row: {
          arquivos_comprobatorios: NonNullable<Json>
          ativo: boolean
          classe: string | null
          classificacao_concurso: string | null
          codigo: string | null
          codigo_sama: string
          cpf: string | null
          created_at: string
          data_admissao: string | null
          data_nascimento: string | null
          dias_afastado_sem_remuneracao: number | null
          email_profissional: string | null
          estado_civil_id: string | null
          etnia_id: string | null
          fone_celular: string | null
          fone_recados: string | null
          fone_residencial: string | null
          genero_id: string | null
          id: string
          matriculas: string[]
          matriculas_admissoes: NonNullable<Json>
          nome: string
          periodo_fixacao: string | null
          status_profissional: string
          unidade_escolar_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arquivos_comprobatorios?: NonNullable<Json>
          ativo?: boolean
          classe?: string | null
          classificacao_concurso?: string | null
          codigo?: string | null
          codigo_sama: string
          cpf?: string | null
          created_at?: string
          data_admissao?: string | null
          data_nascimento?: string | null
          dias_afastado_sem_remuneracao?: number | null
          email_profissional?: string | null
          estado_civil_id?: string | null
          etnia_id?: string | null
          fone_celular?: string | null
          fone_recados?: string | null
          fone_residencial?: string | null
          genero_id?: string | null
          id?: string
          matriculas?: string[]
          matriculas_admissoes?: NonNullable<Json>
          nome: string
          periodo_fixacao?: string | null
          status_profissional: string
          unidade_escolar_id: string
          updated_at?: string
        }
        Update: {
          arquivos_comprobatorios?: NonNullable<Json>
          ativo?: boolean
          classe?: string | null
          classificacao_concurso?: string | null
          codigo?: string | null
          codigo_sama?: string
          cpf?: string | null
          created_at?: string
          data_admissao?: string | null
          data_nascimento?: string | null
          dias_afastado_sem_remuneracao?: number | null
          email_profissional?: string | null
          estado_civil_id?: string | null
          etnia_id?: string | null
          fone_celular?: string | null
          fone_recados?: string | null
          fone_residencial?: string | null
          genero_id?: string | null
          id?: string
          matriculas?: string[]
          matriculas_admissoes?: NonNullable<Json>
          nome?: string
          periodo_fixacao?: string | null
          status_profissional?: string
          unidade_escolar_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profissionais_estado_civil_id_fkey"
            columns: ["estado_civil_id"]
            isOneToOne: false
            referencedRelation: "estados_civis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissionais_etnia_id_fkey"
            columns: ["etnia_id"]
            isOneToOne: false
            referencedRelation: "etnias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissionais_genero_id_fkey"
            columns: ["genero_id"]
            isOneToOne: false
            referencedRelation: "generos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissionais_unidade_escolar_id_fkey"
            columns: ["unidade_escolar_id"]
            isOneToOne: false
            referencedRelation: "unidades_escolares"
            referencedColumns: ["id"]
          },
        ]
      }
      profissionais_arquivos_indice: {
        Row: {
          busca: unknown
          caminho: string
          caracteres_indexados: number
          created_at: string
          id: string
          indexado_em: string
          nome_arquivo: string
          profissional_id: string
          texto_indexado: string
          tipo_arquivo: string
        }
        ComputedFields: never
        Insert: {
          busca?: never
          caminho: string
          caracteres_indexados?: number
          created_at?: string
          id?: string
          indexado_em?: string
          nome_arquivo: string
          profissional_id: string
          texto_indexado?: string
          tipo_arquivo?: string
        }
        Update: {
          busca?: never
          caminho?: string
          caracteres_indexados?: number
          created_at?: string
          id?: string
          indexado_em?: string
          nome_arquivo?: string
          profissional_id?: string
          texto_indexado?: string
          tipo_arquivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "profissionais_arquivos_indice_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
        ]
      }
      profissional_ano_inscricoes: {
        Row: {
          ano_letivo: number
          created_at: string
          id: string
          inscrito: boolean
          profissional_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          created_at?: string
          id?: string
          inscrito?: boolean
          profissional_id: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          created_at?: string
          id?: string
          inscrito?: boolean
          profissional_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profissional_ano_inscricoes_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
        ]
      }
      profissional_especializacoes: {
        Row: {
          created_at: string
          especializacao_id: string
          id: string
          profissional_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          especializacao_id: string
          id?: string
          profissional_id: string
        }
        Update: {
          created_at?: string
          especializacao_id?: string
          id?: string
          profissional_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profissional_especializacoes_especializacao_id_fkey"
            columns: ["especializacao_id"]
            isOneToOne: false
            referencedRelation: "especializacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissional_especializacoes_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
        ]
      }
      profissional_formacoes: {
        Row: {
          created_at: string
          horas: number | null
          id: string
          importacao_lote_id: string | null
          observacao: string | null
          ordem: number
          original: string | null
          profissional_id: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          horas?: number | null
          id?: string
          importacao_lote_id?: string | null
          observacao?: string | null
          ordem: number
          original?: string | null
          profissional_id: string
          titulo: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          horas?: number | null
          id?: string
          importacao_lote_id?: string | null
          observacao?: string | null
          ordem?: number
          original?: string | null
          profissional_id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profissional_formacoes_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_profissionais_lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissional_formacoes_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
        ]
      }
      profissional_vagas: {
        Row: {
          cargo_id: string | null
          created_at: string
          id: string
          profissional_id: string
          titular: boolean
          updated_at: string
          vaga_id: string
        }
        ComputedFields: never
        Insert: {
          cargo_id?: string | null
          created_at?: string
          id?: string
          profissional_id: string
          titular?: boolean
          updated_at?: string
          vaga_id: string
        }
        Update: {
          cargo_id?: string | null
          created_at?: string
          id?: string
          profissional_id?: string
          titular?: boolean
          updated_at?: string
          vaga_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profissional_vagas_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissional_vagas_profissional_id_fkey"
            columns: ["profissional_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profissional_vagas_vaga_id_fkey"
            columns: ["vaga_id"]
            isOneToOne: false
            referencedRelation: "vaga"
            referencedColumns: ["id"]
          },
        ]
      }
      tipos_documento: {
        Row: {
          codigo: string | null
          created_at: string
          emprego: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          emprego?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          emprego?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      tipos_escola: {
        Row: {
          codigo: string | null
          created_at: string
          descricao: string | null
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          codigo?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      turmas: {
        Row: {
          ano_letivo: number
          ano_serie_id: string | null
          codigo: string | null
          created_at: string
          etapa_id: string | null
          id: string
          nome: string
          unidade_escolar_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          ano_serie_id?: string | null
          codigo?: string | null
          created_at?: string
          etapa_id?: string | null
          id?: string
          nome: string
          unidade_escolar_id?: string | null
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          ano_serie_id?: string | null
          codigo?: string | null
          created_at?: string
          etapa_id?: string | null
          id?: string
          nome?: string
          unidade_escolar_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "turmas_ano_serie_id_fkey"
            columns: ["ano_serie_id"]
            isOneToOne: false
            referencedRelation: "anos_series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turmas_etapa_id_fkey"
            columns: ["etapa_id"]
            isOneToOne: false
            referencedRelation: "etapas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turmas_unidade_escolar_id_fkey"
            columns: ["unidade_escolar_id"]
            isOneToOne: false
            referencedRelation: "unidades_escolares"
            referencedColumns: ["id"]
          },
        ]
      }
      unidade_escolar_ano: {
        Row: {
          ano_letivo: number
          codigo: string | null
          configuracao_rh_id: string | null
          created_at: string
          data_ultima_geracao: string | null
          id: string
          nivel_calculado: string | null
          observacao: string | null
          periodos: NonNullable<Json>
          qtd_alunos: number
          qtd_turmas: number
          turmas_por_etapa: Json | null
          unidade_escolar_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          codigo?: string | null
          configuracao_rh_id?: string | null
          created_at?: string
          data_ultima_geracao?: string | null
          id?: string
          nivel_calculado?: string | null
          observacao?: string | null
          periodos?: NonNullable<Json>
          qtd_alunos?: number
          qtd_turmas?: number
          turmas_por_etapa?: Json | null
          unidade_escolar_id: string
          updated_at?: string
        }
        Update: {
          ano_letivo?: number
          codigo?: string | null
          configuracao_rh_id?: string | null
          created_at?: string
          data_ultima_geracao?: string | null
          id?: string
          nivel_calculado?: string | null
          observacao?: string | null
          periodos?: NonNullable<Json>
          qtd_alunos?: number
          qtd_turmas?: number
          turmas_por_etapa?: Json | null
          unidade_escolar_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unidade_escolar_ano_configuracao_rh_id_fkey"
            columns: ["configuracao_rh_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unidade_escolar_ano_unidade_escolar_id_fkey"
            columns: ["unidade_escolar_id"]
            isOneToOne: false
            referencedRelation: "unidades_escolares"
            referencedColumns: ["id"]
          },
        ]
      }
      unidades_escolares: {
        Row: {
          ativo: boolean
          bairro: string | null
          cep: string | null
          cidade: string | null
          codigo: string | null
          created_at: string
          estado_uf: string | null
          id: string
          latitude: number | null
          localizacao: string
          logradouro: string | null
          longitude: number | null
          nivel_porte: string
          nome: string
          numero: string | null
          tipo_atendimento: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          codigo?: string | null
          created_at?: string
          estado_uf?: string | null
          id?: string
          latitude?: number | null
          localizacao: string
          logradouro?: string | null
          longitude?: number | null
          nivel_porte: string
          nome: string
          numero?: string | null
          tipo_atendimento: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          codigo?: string | null
          created_at?: string
          estado_uf?: string | null
          id?: string
          latitude?: number | null
          localizacao?: string
          logradouro?: string | null
          longitude?: number | null
          nivel_porte?: string
          nome?: string
          numero?: string | null
          tipo_atendimento?: string
          updated_at?: string
        }
        Relationships: []
      }
      usuario_unidade_escolar: {
        Row: {
          created_at: string
          id: string
          identificador: string
          unidade_escolar_id: string
          updated_at: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          identificador: string
          unidade_escolar_id: string
          updated_at?: string
          usuario_id: string
        }
        Update: {
          created_at?: string
          id?: string
          identificador?: string
          unidade_escolar_id?: string
          updated_at?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_unidade_escolar_unidade_escolar_id_fkey"
            columns: ["unidade_escolar_id"]
            isOneToOne: false
            referencedRelation: "unidades_escolares"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_unidade_escolar_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "usuarios_sistema"
            referencedColumns: ["id"]
          },
        ]
      }
      usuarios_sistema: {
        Row: {
          codigo: string | null
          created_at: string
          email: string
          estado: string
          id: string
          nome_completo: string
          perfil: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          created_at?: string
          email: string
          estado?: string
          id?: string
          nome_completo: string
          perfil?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          codigo?: string | null
          created_at?: string
          email?: string
          estado?: string
          id?: string
          nome_completo?: string
          perfil?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      vaga: {
        Row: {
          ano_letivo: number
          cargo_id: string | null
          codigo: string | null
          codigo_origem: string | null
          configuracao_rh_id: string | null
          configuracao_rh_linha_id: string | null
          created_at: string
          dias_semana: number | null
          funcao: string
          funcao_id: string | null
          id: string
          importacao_lote_id: string | null
          modalidade: string
          nome_ocupante: string | null
          observacao: string | null
          periodo: string | null
          profissional_ocupante_id: string | null
          profissional_titular_id: string | null
          servidor_id: string | null
          status: string
          tipo_vinculo: string
          turma_id: string | null
          unidade_escolar_id: string
          updated_at: string
          vaga_excedente: boolean
        }
        ComputedFields: never
        Insert: {
          ano_letivo: number
          cargo_id?: string | null
          codigo?: string | null
          codigo_origem?: string | null
          configuracao_rh_id?: string | null
          configuracao_rh_linha_id?: string | null
          created_at?: string
          dias_semana?: number | null
          funcao: string
          funcao_id?: string | null
          id?: string
          importacao_lote_id?: string | null
          modalidade?: string
          nome_ocupante?: string | null
          observacao?: string | null
          periodo?: string | null
          profissional_ocupante_id?: string | null
          profissional_titular_id?: string | null
          servidor_id?: string | null
          status?: string
          tipo_vinculo?: string
          turma_id?: string | null
          unidade_escolar_id: string
          updated_at?: string
          vaga_excedente?: boolean
        }
        Update: {
          ano_letivo?: number
          cargo_id?: string | null
          codigo?: string | null
          codigo_origem?: string | null
          configuracao_rh_id?: string | null
          configuracao_rh_linha_id?: string | null
          created_at?: string
          dias_semana?: number | null
          funcao?: string
          funcao_id?: string | null
          id?: string
          importacao_lote_id?: string | null
          modalidade?: string
          nome_ocupante?: string | null
          observacao?: string | null
          periodo?: string | null
          profissional_ocupante_id?: string | null
          profissional_titular_id?: string | null
          servidor_id?: string | null
          status?: string
          tipo_vinculo?: string
          turma_id?: string | null
          unidade_escolar_id?: string
          updated_at?: string
          vaga_excedente?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "vaga_cargo_id_fkey"
            columns: ["cargo_id"]
            isOneToOne: false
            referencedRelation: "cargos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_configuracao_rh_id_fkey"
            columns: ["configuracao_rh_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_configuracao_rh_linha_id_fkey"
            columns: ["configuracao_rh_linha_id"]
            isOneToOne: false
            referencedRelation: "configuracao_rh_linha"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_funcao_id_fkey"
            columns: ["funcao_id"]
            isOneToOne: false
            referencedRelation: "funcoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_importacao_lote_id_fkey"
            columns: ["importacao_lote_id"]
            isOneToOne: false
            referencedRelation: "importacoes_vagas_lote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_profissional_ocupante_id_fkey"
            columns: ["profissional_ocupante_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_profissional_titular_id_fkey"
            columns: ["profissional_titular_id"]
            isOneToOne: false
            referencedRelation: "profissionais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_turma_id_fkey"
            columns: ["turma_id"]
            isOneToOne: false
            referencedRelation: "turmas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vaga_unidade_escolar_id_fkey"
            columns: ["unidade_escolar_id"]
            isOneToOne: false
            referencedRelation: "unidades_escolares"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      eh_admin_sistema: { Args: Record<PropertyKey, never>; Returns: boolean }
      executar_limpeza_banco: {
        Args: {
          p_preservar_auditoria: boolean
          p_preservar_cargos_funcoes: boolean
          p_usuario_email?: string
          p_usuario_nome?: string
        }
        Returns: Json
      }
      fn_cpf_dv_valido: { Args: { p_cpf_dig: string }; Returns: boolean }
      fn_formatar_cpf_importacao: {
        Args: { p_cpf_dig: string }
        Returns: string
      }
      fn_import_fold_text: { Args: { p_txt: string }; Returns: string }
      fn_normaliza_vagas: { Args: { t: string }; Returns: string }
      importar_profissionais_lote: {
        Args: {
          p_arquivo_nome: string
          p_linhas: Json
          p_usuario_email: string
          p_usuario_nome: string
        }
        Returns: Json
      }
      importar_vagas_lote: {
        Args: {
          p_arquivo_nome: string
          p_linhas: Json
          p_usuario_email: string
          p_usuario_nome: string
        }
        Returns: Json
      }
      inscrever_em_edital: {
        Args: { p_edital_id: string; p_fase: string }
        Returns: {
          erro: string
          identificador: string
          inscricao_id: string
          sucesso: boolean
        }[]
      }
      listar_inscricoes_ocupacao_gestao: {
        Args: Record<PropertyKey, never>
        Returns: {
          carga_horaria_pos_eja: number
          data_inscricao: string
          edital_id: string
          edital_identificador: string
          edital_titulo: string
          email: string
          faltas_injustificadas_ano: number
          funcoes_escolhidas: string[]
          funcoes_escolhidas_ids: string[]
          id: string
          identificador: string
          instituicao_credenciada_mec: string
          justificativa_exclusao: string
          nome: string
          nota_ficha_avaliacao: number
          pos_graduacao_eja: boolean
          processos: string[]
          regime_adaptacao: boolean
          status: string
          user_id: string
        }[]
      }
      migrar_vagas_ano_letivo: {
        Args: {
          p_ano_destino: number
          p_ano_origem: number
          p_usuario_email?: string
          p_usuario_nome?: string
        }
        Returns: Json
      }
      obter_conta_smtp_ativa: {
        Args: { p_encryption_key?: string }
        Returns: {
          codigo: string
          criptografia: string
          descricao: string
          email_from: string
          host: string
          id: string
          limite_diario: number
          nome_from: string
          porta: number
          reply_to: string
          senha_smtp: string
          usuario_smtp: string
        }[]
      }
      obter_meus_dados_profissional: {
        Args: { p_ano_letivo?: number; p_email: string }
        Returns: Json
      }
      profissionais_busca_por_arquivos: {
        Args: { p_busca: string }
        Returns: string[]
      }
      reverter_importacao_profissionais: {
        Args: {
          p_lote_id: string
          p_usuario_email: string
          p_usuario_nome: string
        }
        Returns: Json
      }
      reverter_importacao_vagas: {
        Args: {
          p_lote_id: string
          p_usuario_email: string
          p_usuario_nome: string
        }
        Returns: Json
      }
      salvar_conta_email: {
        Args: {
          p_ativa: boolean
          p_criptografia: string
          p_descricao: string
          p_email_from: string
          p_encryption_key?: string
          p_host: string
          p_id: string
          p_limite_diario: number
          p_nome_from: string
          p_porta: number
          p_reply_to: string
          p_senha_smtp: string
          p_usuario_smtp: string
        }
        Returns: {
          ativa: boolean
          codigo: string | null
          created_at: string
          criptografia: string
          descricao: string
          email_from: string
          host: string
          id: string
          limite_diario: number | null
          nome_from: string
          porta: number
          reply_to: string | null
          senha_smtp_encrypted: string | null
          updated_at: string
          usuario_smtp: string
        }
        SetofOptions: {
          from: "*"
          to: "contas_email"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      salvar_meus_dados_profissional: {
        Args: {
          p_ano_letivo: number
          p_classificacao_concurso: string
          p_codigo_sama: string
          p_cpf: string
          p_data_admissao: string
          p_data_nascimento: string
          p_email: string
          p_estado_civil_id: string
          p_etnia_id: string
          p_fone_celular: string
          p_fone_recados: string
          p_fone_residencial: string
          p_genero_id: string
          p_matricula: string
          p_nome: string
          p_status_profissional: string
          p_vaga_cargo_id: string
          p_vaga_periodo: string
          p_vaga_turma_id: string
          p_vaga_unidade_escolar_id: string
        }
        Returns: Json
      }
      sincronizar_inscricao_profissional: {
        Args: { p_ano_letivo: number; p_inscrito: boolean }
        Returns: {
          profissional_codigo: string
          profissional_nome: string
          sincronizado: boolean
        }[]
      }
    }
    Enums: {
      processo_ocupacao_funcao:
        | "EJA"
        | "SRM"
        | "CLASSE_ESPECIAL"
        | "NAEE"
        | "APOIO_PEDAGOGICO"
        | "READAPTADO"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      processo_ocupacao_funcao: [
        "EJA",
        "SRM",
        "CLASSE_ESPECIAL",
        "NAEE",
        "APOIO_PEDAGOGICO",
        "READAPTADO",
      ],
    },
  },
} as const

