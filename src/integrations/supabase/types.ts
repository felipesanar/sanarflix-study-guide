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
    PostgrestVersion: "12.2.12"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          id: string
          metadata: Json | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      admin_import_batches: {
        Row: {
          conflict_mode: string
          created_at: string
          created_by: string
          failed_count: number
          finished_at: string | null
          id: string
          imported_count: number
          replaced_count: number
          simulado_id: string
          skipped_count: number
          source_label: string
          status: string
          total_rows: number
        }
        ComputedFields: never
        Insert: {
          conflict_mode: string
          created_at?: string
          created_by: string
          failed_count?: number
          finished_at?: string | null
          id?: string
          imported_count?: number
          replaced_count?: number
          simulado_id: string
          skipped_count?: number
          source_label: string
          status?: string
          total_rows?: number
        }
        Update: {
          conflict_mode?: string
          created_at?: string
          created_by?: string
          failed_count?: number
          finished_at?: string | null
          id?: string
          imported_count?: number
          replaced_count?: number
          simulado_id?: string
          skipped_count?: number
          source_label?: string
          status?: string
          total_rows?: number
        }
        Relationships: []
      }
      admin_import_records: {
        Row: {
          batch_id: string
          created_at: string
          finalizacao_id: string | null
          id: string
          reason: string | null
          simulado_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          finalizacao_id?: string | null
          id?: string
          reason?: string | null
          simulado_id: string
          status: string
          user_id: string
        }
        Update: {
          batch_id?: string
          created_at?: string
          finalizacao_id?: string | null
          id?: string
          reason?: string | null
          simulado_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_import_records_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "admin_import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_response_cache: {
        Row: {
          cache_key: string
          created_at: string
          expires_at: string
          fn: string
          model: string | null
          modo: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          expires_at: string
          fn: string
          model?: string | null
          modo: string
          payload: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          created_at?: string
          expires_at?: string
          fn?: string
          model?: string | null
          modo?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      aluno_vinculo_historico: {
        Row: {
          criado_em: string
          id: number
          id_ies: string | null
          origem: string
          semestre: number | null
          status: string | null
          user_id: string
          vigente_ate: string | null
          vigente_de: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: never
          id_ies?: string | null
          origem: string
          semestre?: number | null
          status?: string | null
          user_id: string
          vigente_ate?: string | null
          vigente_de: string
        }
        Update: {
          criado_em?: string
          id?: never
          id_ies?: string | null
          origem?: string
          semestre?: number | null
          status?: string | null
          user_id?: string
          vigente_ate?: string | null
          vigente_de?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          event_category: string
          event_data: Json | null
          event_name: string
          id: string
          ies_id: string | null
          page_path: string | null
          session_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_category?: string
          event_data?: Json | null
          event_name: string
          id?: string
          ies_id?: string | null
          page_path?: string | null
          session_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_category?: string
          event_data?: Json | null
          event_name?: string
          id?: string
          ies_id?: string | null
          page_path?: string | null
          session_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      announcements: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          data_expiracao: string | null
          descricao: string
          id: string
          ies_excluidas: string[] | null
          ies_selecionadas: string[] | null
          link_botao: string | null
          paleta_cores: string
          prioridade: string
          publico_alvo: string[]
          semestre_destino: number | null
          texto_botao: string
          titulo: string
          updated_at: string
          visibilidade: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          data_expiracao?: string | null
          descricao: string
          id?: string
          ies_excluidas?: string[] | null
          ies_selecionadas?: string[] | null
          link_botao?: string | null
          paleta_cores?: string
          prioridade?: string
          publico_alvo?: string[]
          semestre_destino?: number | null
          texto_botao?: string
          titulo: string
          updated_at?: string
          visibilidade?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          data_expiracao?: string | null
          descricao?: string
          id?: string
          ies_excluidas?: string[] | null
          ies_selecionadas?: string[] | null
          link_botao?: string | null
          paleta_cores?: string
          prioridade?: string
          publico_alvo?: string[]
          semestre_destino?: number | null
          texto_botao?: string
          titulo?: string
          updated_at?: string
          visibilidade?: string
        }
        Relationships: []
      }
      announcements_viewed: {
        Row: {
          announcement_id: string
          id: string
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          id?: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          announcement_id?: string
          id?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_viewed_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      answer_progress: {
        Row: {
          answer_id: string
          correct: boolean
          question_id: string
          "respondida?": boolean | null
          resposta_usuario: string | null
          simulado: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answer_id?: string
          correct: boolean
          question_id: string
          "respondida?"?: boolean | null
          resposta_usuario?: string | null
          simulado: string
          user_id?: string | null
        }
        Update: {
          answer_id?: string
          correct?: boolean
          question_id?: string
          "respondida?"?: boolean | null
          resposta_usuario?: string | null
          simulado?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "answer_progress_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questoes_simulado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answer_progress_user_id_users_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_answer_progress_simulado"
            columns: ["simulado"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      answer_progress_historico: {
        Row: {
          answer_id: string
          correct: boolean
          created_at: string
          finalizacao_original_id: string
          id: string
          question_id: string
          "respondida?": boolean | null
          resposta_usuario: string | null
          simulado: string
          substituida_em: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_id: string
          correct: boolean
          created_at?: string
          finalizacao_original_id: string
          id?: string
          question_id: string
          "respondida?"?: boolean | null
          resposta_usuario?: string | null
          simulado: string
          substituida_em?: string
          user_id: string
        }
        Update: {
          answer_id?: string
          correct?: boolean
          created_at?: string
          finalizacao_original_id?: string
          id?: string
          question_id?: string
          "respondida?"?: boolean | null
          resposta_usuario?: string | null
          simulado?: string
          substituida_em?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "answer_progress_historico_finalizacao_original_id_fkey"
            columns: ["finalizacao_original_id"]
            isOneToOne: false
            referencedRelation: "simulados_finalizados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answer_progress_historico_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questoes_simulado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answer_progress_historico_simulado_fkey"
            columns: ["simulado"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answer_progress_historico_user_id_users_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      aula_views: {
        Row: {
          conteudo_id: string
          created_at: string
          id: string
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          conteudo_id: string
          created_at?: string
          id?: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          conteudo_id?: string
          created_at?: string
          id?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aula_views_conteudo_id_fkey"
            columns: ["conteudo_id"]
            isOneToOne: false
            referencedRelation: "conteudos"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_question_access_intervals: {
        Row: {
          sanarflix_user_id: string
          valid_from: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          sanarflix_user_id: string
          valid_from: string
          valid_until: string
        }
        Update: {
          sanarflix_user_id?: string
          valid_from?: string
          valid_until?: string
        }
        Relationships: []
      }
      b2b_questions_access_recovery: {
        Row: {
          id: number
          replay_from: string
          replay_until: string
          sanarflix_user_id: string
          updated_at: string
          valid_from: string
          valid_until: string
          version: number
          watermark: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          replay_from: string
          replay_until: string
          sanarflix_user_id: string
          updated_at?: string
          valid_from: string
          valid_until: string
          version?: number
          watermark: string
        }
        Update: {
          id?: never
          replay_from?: string
          replay_until?: string
          sanarflix_user_id?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string
          version?: number
          watermark?: string
        }
        Relationships: []
      }
      b2b_questions_cohort_state: {
        Row: {
          published_at: string
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          published_at: string
          singleton: boolean
        }
        Update: {
          published_at?: string
          singleton?: boolean
        }
        Relationships: []
      }
      b2b_questions_sync_state: {
        Row: {
          pipeline: string
          updated_at: string
          watermark: string
        }
        ComputedFields: never
        Insert: {
          pipeline: string
          updated_at?: string
          watermark: string
        }
        Update: {
          pipeline?: string
          updated_at?: string
          watermark?: string
        }
        Relationships: []
      }
      b2c_alternativas: {
        Row: {
          correta: boolean
          id: string
          label: string
          questao_id: string
          texto: string | null
        }
        ComputedFields: never
        Insert: {
          correta?: boolean
          id: string
          label: string
          questao_id: string
          texto?: string | null
        }
        Update: {
          correta?: boolean
          id?: string
          label?: string
          questao_id?: string
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "b2c_alternativas_questao_id_fkey"
            columns: ["questao_id"]
            isOneToOne: false
            referencedRelation: "b2c_questoes"
            referencedColumns: ["id"]
          },
        ]
      }
      b2c_alunos: {
        Row: {
          alvos: NonNullable<Json>
          corte_mais_dificil: number | null
          email: string
          especialidade_id: string | null
          especialidade_nome: string | null
          nome: string | null
          segment: string | null
          sincronizado_em: string
        }
        ComputedFields: never
        Insert: {
          alvos?: NonNullable<Json>
          corte_mais_dificil?: number | null
          email: string
          especialidade_id?: string | null
          especialidade_nome?: string | null
          nome?: string | null
          segment?: string | null
          sincronizado_em?: string
        }
        Update: {
          alvos?: NonNullable<Json>
          corte_mais_dificil?: number | null
          email?: string
          especialidade_id?: string | null
          especialidade_nome?: string | null
          nome?: string | null
          segment?: string | null
          sincronizado_em?: string
        }
        Relationships: []
      }
      b2c_area_mapa: {
        Row: {
          area_origem: string
          especialidade: string | null
          grande_area: string
        }
        ComputedFields: never
        Insert: {
          area_origem: string
          especialidade?: string | null
          grande_area: string
        }
        Update: {
          area_origem?: string
          especialidade?: string | null
          grande_area?: string
        }
        Relationships: []
      }
      b2c_questoes: {
        Row: {
          correta_label: string | null
          dificuldade: string | null
          enunciado: string | null
          explicacao: string | null
          explicacao_imagem_url: string | null
          grande_area: string | null
          id: string
          imagem_url: string | null
          imagem_url_2: string | null
          numero: number
          simulado_id: string
          tema: string | null
        }
        ComputedFields: never
        Insert: {
          correta_label?: string | null
          dificuldade?: string | null
          enunciado?: string | null
          explicacao?: string | null
          explicacao_imagem_url?: string | null
          grande_area?: string | null
          id: string
          imagem_url?: string | null
          imagem_url_2?: string | null
          numero: number
          simulado_id: string
          tema?: string | null
        }
        Update: {
          correta_label?: string | null
          dificuldade?: string | null
          enunciado?: string | null
          explicacao?: string | null
          explicacao_imagem_url?: string | null
          grande_area?: string | null
          id?: string
          imagem_url?: string | null
          imagem_url_2?: string | null
          numero?: number
          simulado_id?: string
          tema?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "b2c_questoes_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "b2c_simulados"
            referencedColumns: ["id"]
          },
        ]
      }
      b2c_respostas: {
        Row: {
          correta: boolean | null
          marcada_label: string | null
          questao_id: string
          respondida: boolean
          tentativa_id: string
        }
        ComputedFields: never
        Insert: {
          correta?: boolean | null
          marcada_label?: string | null
          questao_id: string
          respondida: boolean
          tentativa_id: string
        }
        Update: {
          correta?: boolean | null
          marcada_label?: string | null
          questao_id?: string
          respondida?: boolean
          tentativa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2c_respostas_questao_id_fkey"
            columns: ["questao_id"]
            isOneToOne: false
            referencedRelation: "b2c_questoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2c_respostas_tentativa_id_fkey"
            columns: ["tentativa_id"]
            isOneToOne: false
            referencedRelation: "b2c_tentativas"
            referencedColumns: ["id"]
          },
        ]
      }
      b2c_simulados: {
        Row: {
          id: string
          janela_fim: string | null
          janela_inicio: string | null
          questoes: number | null
          resultado_liberado_em: string | null
          sequence_number: number
          sincronizado_em: string
          status: string | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          id: string
          janela_fim?: string | null
          janela_inicio?: string | null
          questoes?: number | null
          resultado_liberado_em?: string | null
          sequence_number: number
          sincronizado_em?: string
          status?: string | null
          titulo: string
        }
        Update: {
          id?: string
          janela_fim?: string | null
          janela_inicio?: string | null
          questoes?: number | null
          resultado_liberado_em?: string | null
          sequence_number?: number
          sincronizado_em?: string
          status?: string | null
          titulo?: string
        }
        Relationships: []
      }
      b2c_sync_execucoes: {
        Row: {
          alunos: number | null
          erro: string | null
          id: number
          iniciado_em: string
          respostas: number | null
          tentativas: number | null
          terminado_em: string | null
        }
        ComputedFields: never
        Insert: {
          alunos?: number | null
          erro?: string | null
          id?: number
          iniciado_em?: string
          respostas?: number | null
          tentativas?: number | null
          terminado_em?: string | null
        }
        Update: {
          alunos?: number | null
          erro?: string | null
          id?: number
          iniciado_em?: string
          respostas?: number | null
          tentativas?: number | null
          terminado_em?: string | null
        }
        Relationships: []
      }
      b2c_tentativas: {
        Row: {
          acerto_pct: number
          acertos: number | null
          dentro_janela: boolean | null
          email: string
          finalizada_em: string
          id: string
          modalidade: string | null
          participantes: number | null
          percentil: number | null
          posicao: number | null
          respondidas: number | null
          simulado_id: string
        }
        ComputedFields: never
        Insert: {
          acerto_pct: number
          acertos?: number | null
          dentro_janela?: boolean | null
          email: string
          finalizada_em: string
          id: string
          modalidade?: string | null
          participantes?: number | null
          percentil?: number | null
          posicao?: number | null
          respondidas?: number | null
          simulado_id: string
        }
        Update: {
          acerto_pct?: number
          acertos?: number | null
          dentro_janela?: boolean | null
          email?: string
          finalizada_em?: string
          id?: string
          modalidade?: string | null
          participantes?: number | null
          percentil?: number | null
          posicao?: number | null
          respondidas?: number | null
          simulado_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2c_tentativas_email_fkey"
            columns: ["email"]
            isOneToOne: false
            referencedRelation: "b2c_alunos"
            referencedColumns: ["email"]
          },
          {
            foreignKeyName: "b2c_tentativas_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "b2c_simulados"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_arrangements: {
        Row: {
          created_at: string
          day: string
          id: string
          item_key: string
          position: number
          updated_at: string
          user_id: string
          week: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          item_key: string
          position: number
          updated_at?: string
          user_id: string
          week: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          item_key?: string
          position?: number
          updated_at?: string
          user_id?: string
          week?: string
        }
        Relationships: []
      }
      calendar_subjects: {
        Row: {
          color: string
          created_at: string
          day_of_week: number
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: string
          created_at?: string
          day_of_week: number
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          day_of_week?: number
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cartao_leitura_paginas: {
        Row: {
          created_at: string
          descartada: boolean
          destino: string
          duvidas: NonNullable<Json>
          id: string
          identificacao: string | null
          identificacao_manual: string | null
          imagem: string | null
          layout: string | null
          leitura_id: string
          motivo: string
          pagina: number
          pendencias: NonNullable<Json>
          respostas: NonNullable<Json>
          respostas_manual: NonNullable<Json>
          revisado_em: string | null
          revisado_por: string | null
          status: string
          via: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descartada?: boolean
          destino: string
          duvidas?: NonNullable<Json>
          id?: string
          identificacao?: string | null
          identificacao_manual?: string | null
          imagem?: string | null
          layout?: string | null
          leitura_id: string
          motivo?: string
          pagina: number
          pendencias?: NonNullable<Json>
          respostas?: NonNullable<Json>
          respostas_manual?: NonNullable<Json>
          revisado_em?: string | null
          revisado_por?: string | null
          status: string
          via?: string | null
        }
        Update: {
          created_at?: string
          descartada?: boolean
          destino?: string
          duvidas?: NonNullable<Json>
          id?: string
          identificacao?: string | null
          identificacao_manual?: string | null
          imagem?: string | null
          layout?: string | null
          leitura_id?: string
          motivo?: string
          pagina?: number
          pendencias?: NonNullable<Json>
          respostas?: NonNullable<Json>
          respostas_manual?: NonNullable<Json>
          revisado_em?: string | null
          revisado_por?: string | null
          status?: string
          via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cartao_leitura_paginas_leitura_id_fkey"
            columns: ["leitura_id"]
            isOneToOne: false
            referencedRelation: "cartao_leituras"
            referencedColumns: ["id"]
          },
        ]
      }
      cartao_leituras: {
        Row: {
          arquivo_bytes: number | null
          arquivo_nome: string
          arquivo_path: string
          arquivos_apagados_em: string | null
          concluido_em: string | null
          created_at: string
          criado_por: string
          disparado_em: string | null
          erro: string | null
          github_run_url: string | null
          id: string
          import_batch_id: string | null
          importado_em: string | null
          iniciado_em: string | null
          resumo: Json | null
          simulado_id: string
          status: string
          total_questoes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arquivo_bytes?: number | null
          arquivo_nome: string
          arquivo_path: string
          arquivos_apagados_em?: string | null
          concluido_em?: string | null
          created_at?: string
          criado_por?: string
          disparado_em?: string | null
          erro?: string | null
          github_run_url?: string | null
          id?: string
          import_batch_id?: string | null
          importado_em?: string | null
          iniciado_em?: string | null
          resumo?: Json | null
          simulado_id: string
          status?: string
          total_questoes: number
          updated_at?: string
        }
        Update: {
          arquivo_bytes?: number | null
          arquivo_nome?: string
          arquivo_path?: string
          arquivos_apagados_em?: string | null
          concluido_em?: string | null
          created_at?: string
          criado_por?: string
          disparado_em?: string | null
          erro?: string | null
          github_run_url?: string | null
          id?: string
          import_batch_id?: string | null
          importado_em?: string | null
          iniciado_em?: string | null
          resumo?: Json | null
          simulado_id?: string
          status?: string
          total_questoes?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cartao_leituras_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "admin_import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cartao_leituras_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      consumo_metabase: {
        Row: {
          documentos_lidos: number | null
          id: string
          questoes_respondidas: number | null
          videos_assistidos: number
        }
        ComputedFields: never
        Insert: {
          documentos_lidos?: number | null
          id: string
          questoes_respondidas?: number | null
          videos_assistidos: number
        }
        Update: {
          documentos_lidos?: number | null
          id?: string
          questoes_respondidas?: number | null
          videos_assistidos?: number
        }
        Relationships: [
          {
            foreignKeyName: "consumo_metabase_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "supabase_to_metabase"
            referencedColumns: ["user_id_metabase"]
          },
        ]
      }
      conteudos: {
        Row: {
          aula: string | null
          id: string
          id_ies: string
          link_aula: string | null
          link_pdf: string | null
          link_quiz: string | null
          materia: string
          semestre: string
          subtema: string | null
          tema: string | null
        }
        ComputedFields: never
        Insert: {
          aula?: string | null
          id?: string
          id_ies: string
          link_aula?: string | null
          link_pdf?: string | null
          link_quiz?: string | null
          materia: string
          semestre: string
          subtema?: string | null
          tema?: string | null
        }
        Update: {
          aula?: string | null
          id?: string
          id_ies?: string
          link_aula?: string | null
          link_pdf?: string | null
          link_quiz?: string | null
          materia?: string
          semestre?: string
          subtema?: string | null
          tema?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_ies"
            columns: ["id_ies"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      dados_meu_semestre: {
        Row: {
          conteudo: string | null
          curso: string | null
          id: string
          id_ies: string
          link_acesso: string | null
          modulo: string | null
          semestre: number
          tipo_conteudo: string | null
          total_acessos: number | null
        }
        ComputedFields: never
        Insert: {
          conteudo?: string | null
          curso?: string | null
          id?: string
          id_ies: string
          link_acesso?: string | null
          modulo?: string | null
          semestre: number
          tipo_conteudo?: string | null
          total_acessos?: number | null
        }
        Update: {
          conteudo?: string | null
          curso?: string | null
          id?: string
          id_ies?: string
          link_acesso?: string | null
          modulo?: string | null
          semestre?: number
          tipo_conteudo?: string | null
          total_acessos?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "dados_meu_semestre_id_ies_fkey"
            columns: ["id_ies"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      dim_aluno_b2b: {
        Row: {
          academy_user_id: string | null
          email_normalizado: string
          expiration_date: string | null
          final_date: string | null
          grupos_no_lake: number
          id_ies: string
          match_metodo: string | null
          nome: string | null
          nome_universidade_origem: string | null
          perfil: string | null
          sanarflix_user_id: string
          semestre_atual: number | null
          sincronizado_em: string
          snapshot_date: string
          status_atual: string
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          academy_user_id?: string | null
          email_normalizado: string
          expiration_date?: string | null
          final_date?: string | null
          grupos_no_lake: number
          id_ies: string
          match_metodo?: string | null
          nome?: string | null
          nome_universidade_origem?: string | null
          perfil?: string | null
          sanarflix_user_id: string
          semestre_atual?: number | null
          sincronizado_em?: string
          snapshot_date: string
          status_atual: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          academy_user_id?: string | null
          email_normalizado?: string
          expiration_date?: string | null
          final_date?: string | null
          grupos_no_lake?: number
          id_ies?: string
          match_metodo?: string | null
          nome?: string | null
          nome_universidade_origem?: string | null
          perfil?: string | null
          sanarflix_user_id?: string
          semestre_atual?: number | null
          sincronizado_em?: string
          snapshot_date?: string
          status_atual?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dim_aluno_b2b_academy_user_id_fkey"
            columns: ["academy_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dim_aluno_b2b_id_ies_fkey"
            columns: ["id_ies"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      dim_aluno_b2b_snapshot: {
        Row: {
          academy_user_id: string | null
          carregado_em: string
          email_normalizado: string
          expiration_date: string | null
          final_date: string | null
          grupos_no_lake: number
          id_ies: string
          match_metodo: string | null
          nome: string | null
          nome_universidade_origem: string | null
          perfil: string | null
          sanarflix_user_id: string
          semestre_atual: number | null
          snapshot_date: string
          status_atual: string
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          academy_user_id?: string | null
          carregado_em?: string
          email_normalizado: string
          expiration_date?: string | null
          final_date?: string | null
          grupos_no_lake: number
          id_ies: string
          match_metodo?: string | null
          nome?: string | null
          nome_universidade_origem?: string | null
          perfil?: string | null
          sanarflix_user_id: string
          semestre_atual?: number | null
          snapshot_date: string
          status_atual: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          academy_user_id?: string | null
          carregado_em?: string
          email_normalizado?: string
          expiration_date?: string | null
          final_date?: string | null
          grupos_no_lake?: number
          id_ies?: string
          match_metodo?: string | null
          nome?: string | null
          nome_universidade_origem?: string | null
          perfil?: string | null
          sanarflix_user_id?: string
          semestre_atual?: number | null
          snapshot_date?: string
          status_atual?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dim_aluno_b2b_snapshot_academy_user_id_fkey"
            columns: ["academy_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dim_aluno_b2b_snapshot_id_ies_fkey"
            columns: ["id_ies"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      educational_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      enamed_prevalencia_tema: {
        Row: {
          atualizado_em: string
          especialidade: string | null
          fonte: string | null
          grande_area: string | null
          id: number
          prevalencia: string | null
          tema: string | null
          tema_norm: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          especialidade?: string | null
          fonte?: string | null
          grande_area?: string | null
          id?: number
          prevalencia?: string | null
          tema?: string | null
          tema_norm?: string | null
        }
        Update: {
          atualizado_em?: string
          especialidade?: string | null
          fonte?: string | null
          grande_area?: string | null
          id?: number
          prevalencia?: string | null
          tema?: string | null
          tema_norm?: string | null
        }
        Relationships: []
      }
      eng_atividade_aluno_dia: {
        Row: {
          acertos: number
          dia: string
          documentos: number
          erros: number
          questoes: number
          respostas_todas: number
          sanarflix_user_id: string
          videos: number
        }
        ComputedFields: never
        Insert: {
          acertos?: number
          dia: string
          documentos?: number
          erros?: number
          questoes?: number
          respostas_todas?: number
          sanarflix_user_id: string
          videos?: number
        }
        Update: {
          acertos?: number
          dia?: string
          documentos?: number
          erros?: number
          questoes?: number
          respostas_todas?: number
          sanarflix_user_id?: string
          videos?: number
        }
        Relationships: []
      }
      eng_consumo_aluno_dia_conteudo: {
        Row: {
          aberturas: number
          content_id: string
          content_name: string
          content_type: string
          dia: string
          especialidade: string
          modulo: string
          sanarflix_user_id: string
          ultima_abertura: string
        }
        ComputedFields: never
        Insert: {
          aberturas: number
          content_id: string
          content_name: string
          content_type: string
          dia: string
          especialidade: string
          modulo: string
          sanarflix_user_id: string
          ultima_abertura: string
        }
        Update: {
          aberturas?: number
          content_id?: string
          content_name?: string
          content_type?: string
          dia?: string
          especialidade?: string
          modulo?: string
          sanarflix_user_id?: string
          ultima_abertura?: string
        }
        Relationships: []
      }
      eng_depara_quiz_no: {
        Row: {
          conteudo_caminho_norm: string | null
          criado_em: string
          criado_por: string
          folha_id: string
          id: number
          observacao: string | null
          quiz_especialidade_norm: string
        }
        ComputedFields: never
        Insert: {
          conteudo_caminho_norm?: string | null
          criado_em?: string
          criado_por: string
          folha_id: string
          id?: never
          observacao?: string | null
          quiz_especialidade_norm: string
        }
        Update: {
          conteudo_caminho_norm?: string | null
          criado_em?: string
          criado_por?: string
          folha_id?: string
          id?: never
          observacao?: string | null
          quiz_especialidade_norm?: string
        }
        Relationships: [
          {
            foreignKeyName: "eng_depara_quiz_no_folha_id_fkey"
            columns: ["folha_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
        ]
      }
      eng_no_taxonomia: {
        Row: {
          atualizado_em: string
          ciclo: string
          nivel: number
          no_id: string
          nome: string
          pai_id: string | null
          sintetico: boolean
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          ciclo: string
          nivel: number
          no_id: string
          nome: string
          pai_id?: string | null
          sintetico?: boolean
        }
        Update: {
          atualizado_em?: string
          ciclo?: string
          nivel?: number
          no_id?: string
          nome?: string
          pai_id?: string | null
          sintetico?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "eng_no_taxonomia_pai_id_fkey"
            columns: ["pai_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
        ]
      }
      eng_questao_classificacao: {
        Row: {
          ciclo: string
          classificado_em: string
          esp_id: string
          folha_id: string
          motivo: string
          n_candidatas: number
          n1_id: string
          n2_id: string
          n3_id: string | null
          origem: string
          posicao_escolhida: number | null
          question_id: string
        }
        ComputedFields: never
        Insert: {
          ciclo: string
          classificado_em?: string
          esp_id: string
          folha_id: string
          motivo: string
          n_candidatas: number
          n1_id: string
          n2_id: string
          n3_id?: string | null
          origem: string
          posicao_escolhida?: number | null
          question_id: string
        }
        Update: {
          ciclo?: string
          classificado_em?: string
          esp_id?: string
          folha_id?: string
          motivo?: string
          n_candidatas?: number
          n1_id?: string
          n2_id?: string
          n3_id?: string | null
          origem?: string
          posicao_escolhida?: number | null
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eng_questao_classificacao_esp_id_fkey"
            columns: ["esp_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
          {
            foreignKeyName: "eng_questao_classificacao_folha_id_fkey"
            columns: ["folha_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
          {
            foreignKeyName: "eng_questao_classificacao_n1_id_fkey"
            columns: ["n1_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
          {
            foreignKeyName: "eng_questao_classificacao_n2_id_fkey"
            columns: ["n2_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
          {
            foreignKeyName: "eng_questao_classificacao_n3_id_fkey"
            columns: ["n3_id"]
            isOneToOne: false
            referencedRelation: "eng_no_taxonomia"
            referencedColumns: ["no_id"]
          },
        ]
      }
      eng_questoes_aluno_dia_no: {
        Row: {
          acertos: number
          ciclo: string
          dia: string
          erros: number
          esp_id: string
          folha_id: string
          n1_id: string
          n2_id: string
          n3_id: string | null
          questoes: number
          sanarflix_user_id: string
        }
        ComputedFields: never
        Insert: {
          acertos: number
          ciclo: string
          dia: string
          erros: number
          esp_id: string
          folha_id: string
          n1_id: string
          n2_id: string
          n3_id?: string | null
          questoes: number
          sanarflix_user_id: string
        }
        Update: {
          acertos?: number
          ciclo?: string
          dia?: string
          erros?: number
          esp_id?: string
          folha_id?: string
          n1_id?: string
          n2_id?: string
          n3_id?: string | null
          questoes?: number
          sanarflix_user_id?: string
        }
        Relationships: []
      }
      eng_refresh_log: {
        Row: {
          contagens: Json | null
          disparo: string
          erro: string | null
          id: number
          iniciado_em: string
          status: string
          terminado_em: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          contagens?: Json | null
          disparo: string
          erro?: string | null
          id?: never
          iniciado_em?: string
          status: string
          terminado_em?: string | null
          tipo?: string
        }
        Update: {
          contagens?: Json | null
          disparo?: string
          erro?: string | null
          id?: never
          iniciado_em?: string
          status?: string
          terminado_em?: string | null
          tipo?: string
        }
        Relationships: []
      }
      error_notebook_entries: {
        Row: {
          confidence_at_answer: string | null
          created_at: string
          deleted_at: string | null
          especialidade: string | null
          grande_area: string | null
          id: string
          last_review_outcome: string | null
          learning_text: string | null
          mastered_at: string | null
          question_id: string | null
          reason: string
          simulado_id: string | null
          simulado_nome: string | null
          source: string
          srs_due_at: string | null
          srs_ease: number
          srs_interval: number
          srs_lapses: number
          srs_reps: number
          tema: string | null
          updated_at: string
          user_id: string
          was_correct: boolean
        }
        ComputedFields: never
        Insert: {
          confidence_at_answer?: string | null
          created_at?: string
          deleted_at?: string | null
          especialidade?: string | null
          grande_area?: string | null
          id?: string
          last_review_outcome?: string | null
          learning_text?: string | null
          mastered_at?: string | null
          question_id?: string | null
          reason: string
          simulado_id?: string | null
          simulado_nome?: string | null
          source?: string
          srs_due_at?: string | null
          srs_ease?: number
          srs_interval?: number
          srs_lapses?: number
          srs_reps?: number
          tema?: string | null
          updated_at?: string
          user_id: string
          was_correct?: boolean
        }
        Update: {
          confidence_at_answer?: string | null
          created_at?: string
          deleted_at?: string | null
          especialidade?: string | null
          grande_area?: string | null
          id?: string
          last_review_outcome?: string | null
          learning_text?: string | null
          mastered_at?: string | null
          question_id?: string | null
          reason?: string
          simulado_id?: string | null
          simulado_nome?: string | null
          source?: string
          srs_due_at?: string | null
          srs_ease?: number
          srs_interval?: number
          srs_lapses?: number
          srs_reps?: number
          tema?: string | null
          updated_at?: string
          user_id?: string
          was_correct?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "fk_en_question"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questoes_simulado"
            referencedColumns: ["id"]
          },
        ]
      }
      fato_consumo_conteudo_b2b: {
        Row: {
          carregado_em: string
          content_id: string
          content_name: string | null
          content_type: string
          course_id: string | null
          course_name: string | null
          event_date: string
          event_key: string
          event_timestamp: string
          module_id: string | null
          module_name: string | null
          sanarflix_user_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          carregado_em?: string
          content_id: string
          content_name?: string | null
          content_type: string
          course_id?: string | null
          course_name?: string | null
          event_date: string
          event_key: string
          event_timestamp: string
          module_id?: string | null
          module_name?: string | null
          sanarflix_user_id: string
          source: string
        }
        Update: {
          carregado_em?: string
          content_id?: string
          content_name?: string | null
          content_type?: string
          course_id?: string | null
          course_name?: string | null
          event_date?: string
          event_key?: string
          event_timestamp?: string
          module_id?: string | null
          module_name?: string | null
          sanarflix_user_id?: string
          source?: string
        }
        Relationships: []
      }
      fato_resolucao_questoes_b2b: {
        Row: {
          acertou: boolean | null
          answer_id: string | null
          carregado_em: string
          contexto_status: string
          contextos_candidatos: NonNullable<Json>
          origem_publicacao: string
          question_id: string
          response_date: string
          response_id: string
          response_timestamp: string
          sanarflix_user_id: string
          taxonomia_status: string
          taxonomias: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          acertou?: boolean | null
          answer_id?: string | null
          carregado_em?: string
          contexto_status: string
          contextos_candidatos: NonNullable<Json>
          origem_publicacao?: string
          question_id: string
          response_date: string
          response_id: string
          response_timestamp: string
          sanarflix_user_id: string
          taxonomia_status: string
          taxonomias: NonNullable<Json>
        }
        Update: {
          acertou?: boolean | null
          answer_id?: string | null
          carregado_em?: string
          contexto_status?: string
          contextos_candidatos?: NonNullable<Json>
          origem_publicacao?: string
          question_id?: string
          response_date?: string
          response_id?: string
          response_timestamp?: string
          sanarflix_user_id?: string
          taxonomia_status?: string
          taxonomias?: NonNullable<Json>
        }
        Relationships: []
      }
      feature_catalog: {
        Row: {
          active: boolean
          created_at: string
          description: string
          experience: string
          is_master: boolean
          key: string
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          experience: string
          is_master?: boolean
          key: string
          label: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          experience?: string
          is_master?: boolean
          key?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      flashcards: {
        Row: {
          back_md: string
          created_at: string
          deleted_at: string | null
          front_md: string
          id: string
          last_review_outcome: string | null
          mastered_at: string | null
          question_id: string | null
          srs_due_at: string
          srs_ease: number
          srs_interval: number
          srs_lapses: number
          srs_reps: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back_md: string
          created_at?: string
          deleted_at?: string | null
          front_md: string
          id?: string
          last_review_outcome?: string | null
          mastered_at?: string | null
          question_id?: string | null
          srs_due_at?: string
          srs_ease?: number
          srs_interval?: number
          srs_lapses?: number
          srs_reps?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          back_md?: string
          created_at?: string
          deleted_at?: string | null
          front_md?: string
          id?: string
          last_review_outcome?: string | null
          mastered_at?: string | null
          question_id?: string | null
          srs_due_at?: string
          srs_ease?: number
          srs_interval?: number
          srs_lapses?: number
          srs_reps?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      function_def_backups: {
        Row: {
          def: string
          fn_oid: unknown
          fn_signature: string
          id: number
          reason: string
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          def: string
          fn_oid?: unknown
          fn_signature: string
          id?: number
          reason: string
          saved_at?: string
        }
        Update: {
          def?: string
          fn_oid?: unknown
          fn_signature?: string
          id?: number
          reason?: string
          saved_at?: string
        }
        Relationships: []
      }
      group_ies: {
        Row: {
          created_at: string
          group_id: string
          ies_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          ies_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          ies_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_ies_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "educational_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_ies_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      ies: {
        Row: {
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nome: string
        }
        Update: {
          id?: string
          nome?: string
        }
        Relationships: []
      }
      ies_branding: {
        Row: {
          border_radius: string | null
          created_at: string
          font_family: string | null
          id: string
          ies_id: string
          logo_url: string | null
          theme_colors: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          border_radius?: string | null
          created_at?: string
          font_family?: string | null
          id?: string
          ies_id: string
          logo_url?: string | null
          theme_colors?: NonNullable<Json>
        }
        Update: {
          border_radius?: string | null
          created_at?: string
          font_family?: string | null
          id?: string
          ies_id?: string
          logo_url?: string | null
          theme_colors?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ies_branding_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: true
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      ies_contrato_simulados: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          ies_id: string
          nome_contrato: string
          simulados_contratados: number
          vigencia_fim: string
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          ies_id: string
          nome_contrato: string
          simulados_contratados: number
          vigencia_fim: string
          vigencia_inicio: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          ies_id?: string
          nome_contrato?: string
          simulados_contratados?: number
          vigencia_fim?: string
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "ies_contrato_simulados_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      ies_features: {
        Row: {
          created_at: string
          enabled: boolean
          feature_key: string
          id: string
          ies_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          feature_key: string
          id?: string
          ies_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          feature_key?: string
          id?: string
          ies_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ies_features_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      ies_simulado_previsto: {
        Row: {
          contrato_id: string
          created_at: string
          id: string
          ies_id: string
          nome_previsto: string | null
          ordem: number
          simulado_id: string | null
        }
        ComputedFields: never
        Insert: {
          contrato_id: string
          created_at?: string
          id?: string
          ies_id: string
          nome_previsto?: string | null
          ordem: number
          simulado_id?: string | null
        }
        Update: {
          contrato_id?: string
          created_at?: string
          id?: string
          ies_id?: string
          nome_previsto?: string | null
          ordem?: number
          simulado_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ies_simulado_previsto_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "ies_contrato_simulados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ies_simulado_previsto_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ies_simulado_previsto_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      intensivouscs: {
        Row: {
          dia: string
          id: number
          link_aula: string | null
          semana: string
          tema_do_dia: string
        }
        ComputedFields: never
        Insert: {
          dia: string
          id?: number
          link_aula?: string | null
          semana: string
          tema_do_dia: string
        }
        Update: {
          dia?: string
          id?: number
          link_aula?: string | null
          semana?: string
          tema_do_dia?: string
        }
        Relationships: []
      }
      kv_store: {
        Row: {
          expires_at: string | null
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          expires_at?: string | null
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      mentores: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          flix_mentor_id: string | null
          formacao: string | null
          foto_url: string | null
          ies_id: string | null
          link_agendamento: string | null
          portal_mentor: boolean
          tipo: string
          turma_nome: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          flix_mentor_id?: string | null
          formacao?: string | null
          foto_url?: string | null
          ies_id?: string | null
          link_agendamento?: string | null
          portal_mentor?: boolean
          tipo: string
          turma_nome: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          flix_mentor_id?: string | null
          formacao?: string | null
          foto_url?: string | null
          ies_id?: string | null
          link_agendamento?: string | null
          portal_mentor?: boolean
          tipo?: string
          turma_nome?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentores_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentores_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      mentoria_agenda_liberacoes: {
        Row: {
          aluno_email: string
          desde: string
          desligado_em: string | null
          id: string
          ligado: boolean
          mensagem: string
          mentor_id: string
        }
        ComputedFields: never
        Insert: {
          aluno_email: string
          desde?: string
          desligado_em?: string | null
          id?: string
          ligado?: boolean
          mensagem: string
          mentor_id: string
        }
        Update: {
          aluno_email?: string
          desde?: string
          desligado_em?: string | null
          id?: string
          ligado?: boolean
          mensagem?: string
          mentor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_agenda_liberacoes_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_canais: {
        Row: {
          atualizado_em: string
          mentor_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          mentor_id: string
          url: string
        }
        Update: {
          atualizado_em?: string
          mentor_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_canais_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: true
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_canais_gerais: {
        Row: {
          nome: string
          tipo: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          nome: string
          tipo: string
          url?: string | null
        }
        Update: {
          nome?: string
          tipo?: string
          url?: string | null
        }
        Relationships: []
      }
      mentoria_eventos: {
        Row: {
          aluno_email: string | null
          criado_em: string
          id: string
          intervencao_id: string | null
          mentor_id: string
          payload: NonNullable<Json>
          tipo: string
        }
        ComputedFields: never
        Insert: {
          aluno_email?: string | null
          criado_em?: string
          id?: string
          intervencao_id?: string | null
          mentor_id: string
          payload?: NonNullable<Json>
          tipo: string
        }
        Update: {
          aluno_email?: string | null
          criado_em?: string
          id?: string
          intervencao_id?: string | null
          mentor_id?: string
          payload?: NonNullable<Json>
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_eventos_intervencao_id_fkey"
            columns: ["intervencao_id"]
            isOneToOne: false
            referencedRelation: "mentoria_intervencoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentoria_eventos_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_intervencao_alunos: {
        Row: {
          aluno_email: string
          intervencao_id: string
        }
        ComputedFields: never
        Insert: {
          aluno_email: string
          intervencao_id: string
        }
        Update: {
          aluno_email?: string
          intervencao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_intervencao_alunos_intervencao_id_fkey"
            columns: ["intervencao_id"]
            isOneToOne: false
            referencedRelation: "mentoria_intervencoes"
            referencedColumns: ["id"]
          },
        ]
      }
      mentoria_intervencao_comentarios: {
        Row: {
          autor_id: string | null
          criado_em: string
          id: string
          intervencao_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          criado_em?: string
          id?: string
          intervencao_id: string
          texto: string
        }
        Update: {
          autor_id?: string | null
          criado_em?: string
          id?: string
          intervencao_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_intervencao_comentarios_intervencao_id_fkey"
            columns: ["intervencao_id"]
            isOneToOne: false
            referencedRelation: "mentoria_intervencoes"
            referencedColumns: ["id"]
          },
        ]
      }
      mentoria_intervencoes: {
        Row: {
          alvo: string
          atualizado_em: string
          concluido_em: string | null
          criado_em: string
          id: string
          mentor_id: string
          nota: string | null
          origem: string
          origem_ref: Json | null
          perfil: string | null
          status: string
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          alvo: string
          atualizado_em?: string
          concluido_em?: string | null
          criado_em?: string
          id?: string
          mentor_id: string
          nota?: string | null
          origem: string
          origem_ref?: Json | null
          perfil?: string | null
          status?: string
          tipo: string
          titulo: string
        }
        Update: {
          alvo?: string
          atualizado_em?: string
          concluido_em?: string | null
          criado_em?: string
          id?: string
          mentor_id?: string
          nota?: string | null
          origem?: string
          origem_ref?: Json | null
          perfil?: string | null
          status?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_intervencoes_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_perolas: {
        Row: {
          criado_em: string
          id: string
          mentor_id: string
          tema: string | null
          texto: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          id?: string
          mentor_id: string
          tema?: string | null
          texto: string
        }
        Update: {
          criado_em?: string
          id?: string
          mentor_id?: string
          tema?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_perolas_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_rotina_envios: {
        Row: {
          conteudo: string
          dia: string
          enviado_em: string | null
          id: string
          mentor_id: string
          semana: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          conteudo?: string
          dia: string
          enviado_em?: string | null
          id?: string
          mentor_id: string
          semana: string
          tipo: string
        }
        Update: {
          conteudo?: string
          dia?: string
          enviado_em?: string | null
          id?: string
          mentor_id?: string
          semana?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_rotina_envios_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_sessoes: {
        Row: {
          aluno_email: string | null
          created_at: string
          created_by: string | null
          descricao: string | null
          duracao_min: number
          gravacao_url: string | null
          id: string
          inicio: string
          meet_link: string | null
          mentor_id: string | null
          origem: string
          pauta: NonNullable<Json>
          realizada_em: string | null
          status: string
          tema: string | null
          tipo: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aluno_email?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          duracao_min?: number
          gravacao_url?: string | null
          id?: string
          inicio: string
          meet_link?: string | null
          mentor_id?: string | null
          origem?: string
          pauta?: NonNullable<Json>
          realizada_em?: string | null
          status?: string
          tema?: string | null
          tipo: string
          titulo: string
          updated_at?: string
        }
        Update: {
          aluno_email?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          duracao_min?: number
          gravacao_url?: string | null
          id?: string
          inicio?: string
          meet_link?: string | null
          mentor_id?: string | null
          origem?: string
          pauta?: NonNullable<Json>
          realizada_em?: string | null
          status?: string
          tema?: string | null
          tipo?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_sessoes_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_sinalizacoes: {
        Row: {
          aluno_email: string
          ciclo_id: string
          comite_id: string | null
          criado_em: string
          id: string
          mentor_id: string
          motivo: string
        }
        ComputedFields: never
        Insert: {
          aluno_email: string
          ciclo_id: string
          comite_id?: string | null
          criado_em?: string
          id?: string
          mentor_id: string
          motivo: string
        }
        Update: {
          aluno_email?: string
          ciclo_id?: string
          comite_id?: string | null
          criado_em?: string
          id?: string
          mentor_id?: string
          motivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_sinalizacoes_ciclo_id_fkey"
            columns: ["ciclo_id"]
            isOneToOne: false
            referencedRelation: "mentoria_vinculos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentoria_sinalizacoes_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mentoria_vinculos: {
        Row: {
          academy_user_id: string | null
          created_at: string
          created_by: string | null
          email_normalizado: string
          fim: string | null
          id: string
          inicio: string
          mentor_id: string
          nome: string | null
          origem: string
          sanarflix_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          academy_user_id?: string | null
          created_at?: string
          created_by?: string | null
          email_normalizado: string
          fim?: string | null
          id?: string
          inicio?: string
          mentor_id: string
          nome?: string | null
          origem: string
          sanarflix_user_id?: string | null
        }
        Update: {
          academy_user_id?: string | null
          created_at?: string
          created_by?: string | null
          email_normalizado?: string
          fim?: string | null
          id?: string
          inicio?: string
          mentor_id?: string
          nome?: string | null
          origem?: string
          sanarflix_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentoria_vinculos_academy_user_id_fkey"
            columns: ["academy_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentoria_vinculos_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      mural_destinatarios: {
        Row: {
          aluno_email: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          aluno_email: string
          post_id: string
        }
        Update: {
          aluno_email?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mural_destinatarios_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "mural_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      mural_posts: {
        Row: {
          anexo_nome: string | null
          anexo_path: string | null
          created_at: string
          editada_em: string | null
          excluida_em: string | null
          fixada: boolean
          id: string
          link_titulo: string | null
          link_url: string | null
          mensagem: string
          mentor_id: string
          origem: string
          publicado_em: string | null
          publico: string
          status: string
          tag: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anexo_nome?: string | null
          anexo_path?: string | null
          created_at?: string
          editada_em?: string | null
          excluida_em?: string | null
          fixada?: boolean
          id?: string
          link_titulo?: string | null
          link_url?: string | null
          mensagem: string
          mentor_id: string
          origem?: string
          publicado_em?: string | null
          publico: string
          status?: string
          tag: string
          titulo: string
          updated_at?: string
        }
        Update: {
          anexo_nome?: string | null
          anexo_path?: string | null
          created_at?: string
          editada_em?: string | null
          excluida_em?: string | null
          fixada?: boolean
          id?: string
          link_titulo?: string | null
          link_url?: string | null
          mensagem?: string
          mentor_id?: string
          origem?: string
          publicado_em?: string | null
          publico?: string
          status?: string
          tag?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mural_posts_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentores"
            referencedColumns: ["user_id"]
          },
        ]
      }
      page_views: {
        Row: {
          created_at: string
          id: string
          ies_id: string | null
          page_path: string
          page_title: string | null
          referrer: string | null
          session_id: string | null
          time_on_page_seconds: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ies_id?: string | null
          page_path: string
          page_title?: string | null
          referrer?: string | null
          session_id?: string | null
          time_on_page_seconds?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ies_id?: string | null
          page_path?: string
          page_title?: string | null
          referrer?: string | null
          session_id?: string | null
          time_on_page_seconds?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      performance_notifications_sent: {
        Row: {
          id: string
          sent_at: string
          simulado_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          sent_at?: string
          simulado_id: string
          user_id: string
        }
        Update: {
          id?: string
          sent_at?: string
          simulado_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_notifications_sent_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      question_favorites: {
        Row: {
          created_at: string
          grande_area: string | null
          id: string
          question_id: string
          simulado_id: string | null
          tema: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grande_area?: string | null
          id?: string
          question_id: string
          simulado_id?: string | null
          tema?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          grande_area?: string | null
          id?: string
          question_id?: string
          simulado_id?: string | null
          tema?: string | null
          user_id?: string
        }
        Relationships: []
      }
      questoes_canonicas: {
        Row: {
          alternativa_a: string
          alternativa_b: string
          alternativa_c: string
          alternativa_d: string
          alternativa_e: string | null
          canonico_id: string
          comentario: string | null
          competencia: string | null
          correta: string
          created_at: string
          enunciado: string
          especialidade: string | null
          grande_area: string | null
          id: string
          imagem: string | null
          imagem_2: string | null
          imagem_comentario: string | null
          numero: number
          tema: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alternativa_a: string
          alternativa_b: string
          alternativa_c: string
          alternativa_d: string
          alternativa_e?: string | null
          canonico_id: string
          comentario?: string | null
          competencia?: string | null
          correta: string
          created_at?: string
          enunciado: string
          especialidade?: string | null
          grande_area?: string | null
          id?: string
          imagem?: string | null
          imagem_2?: string | null
          imagem_comentario?: string | null
          numero: number
          tema?: string | null
          updated_at?: string
        }
        Update: {
          alternativa_a?: string
          alternativa_b?: string
          alternativa_c?: string
          alternativa_d?: string
          alternativa_e?: string | null
          canonico_id?: string
          comentario?: string | null
          competencia?: string | null
          correta?: string
          created_at?: string
          enunciado?: string
          especialidade?: string | null
          grande_area?: string | null
          id?: string
          imagem?: string | null
          imagem_2?: string | null
          imagem_comentario?: string | null
          numero?: number
          tema?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questoes_canonicas_canonico_id_fkey"
            columns: ["canonico_id"]
            isOneToOne: false
            referencedRelation: "simulados_canonicos"
            referencedColumns: ["id"]
          },
        ]
      }
      questoes_simulado: {
        Row: {
          alternativa_a: string
          alternativa_b: string
          alternativa_c: string
          alternativa_d: string
          alternativa_e: string | null
          anulada: boolean
          comentario: string | null
          competencia: string | null
          correta: string
          created_at: string | null
          enunciado: string
          especialidade: string | null
          feedback_corretas: string | null
          grande_area: string | null
          id: string
          imagem: string | null
          imagem_2: string | null
          imagem_comentario: string | null
          numero_questao: number | null
          observacao: string | null
          ordem: number
          questao_canonica_id: string | null
          simulado_id: string
          tema: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          alternativa_a: string
          alternativa_b: string
          alternativa_c: string
          alternativa_d: string
          alternativa_e?: string | null
          anulada?: boolean
          comentario?: string | null
          competencia?: string | null
          correta: string
          created_at?: string | null
          enunciado: string
          especialidade?: string | null
          feedback_corretas?: string | null
          grande_area?: string | null
          id?: string
          imagem?: string | null
          imagem_2?: string | null
          imagem_comentario?: string | null
          numero_questao?: number | null
          observacao?: string | null
          ordem: number
          questao_canonica_id?: string | null
          simulado_id: string
          tema?: string | null
          updated_at?: string | null
        }
        Update: {
          alternativa_a?: string
          alternativa_b?: string
          alternativa_c?: string
          alternativa_d?: string
          alternativa_e?: string | null
          anulada?: boolean
          comentario?: string | null
          competencia?: string | null
          correta?: string
          created_at?: string | null
          enunciado?: string
          especialidade?: string | null
          feedback_corretas?: string | null
          grande_area?: string | null
          id?: string
          imagem?: string | null
          imagem_2?: string | null
          imagem_comentario?: string | null
          numero_questao?: number | null
          observacao?: string | null
          ordem?: number
          questao_canonica_id?: string | null
          simulado_id?: string
          tema?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questoes_simulado_questao_canonica_id_fkey"
            columns: ["questao_canonica_id"]
            isOneToOne: false
            referencedRelation: "questoes_canonicas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questoes_simulado_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      resultados_alunos_tri: {
        Row: {
          college_id: string
          contexto_origem: string | null
          is_extreme: boolean | null
          is_proficient_enamed: boolean | null
          is_proficient_proprio: boolean | null
          num_correct: number | null
          num_items_answered: number | null
          proportion_correct: number | null
          score_enamed: number | null
          score_proprio: number | null
          semestre_no_simulado: number | null
          simulado_id: string
          std_error: number | null
          student_id: string
          theta: number | null
        }
        ComputedFields: never
        Insert: {
          college_id?: string
          contexto_origem?: string | null
          is_extreme?: boolean | null
          is_proficient_enamed?: boolean | null
          is_proficient_proprio?: boolean | null
          num_correct?: number | null
          num_items_answered?: number | null
          proportion_correct?: number | null
          score_enamed?: number | null
          score_proprio?: number | null
          semestre_no_simulado?: number | null
          simulado_id: string
          std_error?: number | null
          student_id?: string
          theta?: number | null
        }
        Update: {
          college_id?: string
          contexto_origem?: string | null
          is_extreme?: boolean | null
          is_proficient_enamed?: boolean | null
          is_proficient_proprio?: boolean | null
          num_correct?: number | null
          num_items_answered?: number | null
          proportion_correct?: number | null
          score_enamed?: number | null
          score_proprio?: number | null
          semestre_no_simulado?: number | null
          simulado_id?: string
          std_error?: number | null
          student_id?: string
          theta?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_alunos_tri_ies"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_alunos_tri_simulado"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_alunos_tri_user"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      resultados_ies_tri: {
        Row: {
          college_id: string
          concept: number | null
          is_restricted: boolean | null
          max_score: number | null
          mean_score: number | null
          median_score: number | null
          min_score: number | null
          num_proficient: number | null
          num_students: number | null
          pcp: number | null
          sanctions: string | null
          simulado_id: string
          std_score: number | null
        }
        ComputedFields: never
        Insert: {
          college_id?: string
          concept?: number | null
          is_restricted?: boolean | null
          max_score?: number | null
          mean_score?: number | null
          median_score?: number | null
          min_score?: number | null
          num_proficient?: number | null
          num_students?: number | null
          pcp?: number | null
          sanctions?: string | null
          simulado_id: string
          std_score?: number | null
        }
        Update: {
          college_id?: string
          concept?: number | null
          is_restricted?: boolean | null
          max_score?: number | null
          mean_score?: number | null
          median_score?: number | null
          min_score?: number | null
          num_proficient?: number | null
          num_students?: number | null
          pcp?: number | null
          sanctions?: string | null
          simulado_id?: string
          std_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_ies_tri_ies"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ies_tri_simulado"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      review_attempts: {
        Row: {
          confidence: string
          created_at: string
          entry_id: string
          id: string
          reviewed_at: string
          self_grade: string
          user_id: string
          was_correct: boolean
        }
        ComputedFields: never
        Insert: {
          confidence: string
          created_at?: string
          entry_id: string
          id?: string
          reviewed_at?: string
          self_grade: string
          user_id: string
          was_correct: boolean
        }
        Update: {
          confidence?: string
          created_at?: string
          entry_id?: string
          id?: string
          reviewed_at?: string
          self_grade?: string
          user_id?: string
          was_correct?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "review_attempts_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "error_notebook_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      sanarclass_lessons: {
        Row: {
          arquivo_url: string
          created_at: string
          data_publicacao: string
          disciplina: string
          formato: string
          id: string
          ies_id: string
          preview_url: string | null
          professor: string
          semestre: number
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arquivo_url: string
          created_at?: string
          data_publicacao?: string
          disciplina: string
          formato: string
          id?: string
          ies_id: string
          preview_url?: string | null
          professor: string
          semestre: number
          titulo: string
          updated_at?: string
        }
        Update: {
          arquivo_url?: string
          created_at?: string
          data_publicacao?: string
          disciplina?: string
          formato?: string
          id?: string
          ies_id?: string
          preview_url?: string | null
          professor?: string
          semestre?: number
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sanarclass_lessons_ies_id_fkey"
            columns: ["ies_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
      sanarclass_views: {
        Row: {
          action_type: string
          created_at: string
          id: string
          lesson_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          lesson_id: string
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          lesson_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sanarclass_views_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "sanarclass_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      simulado_aluno_caderno: {
        Row: {
          caderno: number
          created_at: string
          simulado_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          caderno: number
          created_at?: string
          simulado_id: string
          user_id: string
        }
        Update: {
          caderno?: number
          created_at?: string
          simulado_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "simulado_aluno_caderno_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      simulado_cadernos: {
        Row: {
          caderno: number
          posicao: number
          question_id: string
          simulado_id: string
        }
        ComputedFields: never
        Insert: {
          caderno: number
          posicao: number
          question_id: string
          simulado_id: string
        }
        Update: {
          caderno?: number
          posicao?: number
          question_id?: string
          simulado_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "simulado_cadernos_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questoes_simulado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "simulado_cadernos_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      simulados_admin: {
        Row: {
          canonico_id: string | null
          created_at: string | null
          created_by: string | null
          data_agendada_original: string | null
          data_encerramento: string | null
          data_liberacao: string | null
          data_liberacao_desempenho: string | null
          data_realizacao: string | null
          descricao: string | null
          duracao_minutos: number
          id: string
          ies_ids: string[]
          liberacao_desempenho: string
          modalidade: string | null
          modo_tri: string
          nome: string
          ordem_personalizada: boolean
          prova_oficial: boolean
          prova_oficial_liberada_aluno: boolean
          simulado_pai_id: string | null
          status: string
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          canonico_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_agendada_original?: string | null
          data_encerramento?: string | null
          data_liberacao?: string | null
          data_liberacao_desempenho?: string | null
          data_realizacao?: string | null
          descricao?: string | null
          duracao_minutos: number
          id?: string
          ies_ids?: string[]
          liberacao_desempenho?: string
          modalidade?: string | null
          modo_tri?: string
          nome: string
          ordem_personalizada?: boolean
          prova_oficial?: boolean
          prova_oficial_liberada_aluno?: boolean
          simulado_pai_id?: string | null
          status?: string
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          canonico_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_agendada_original?: string | null
          data_encerramento?: string | null
          data_liberacao?: string | null
          data_liberacao_desempenho?: string | null
          data_realizacao?: string | null
          descricao?: string | null
          duracao_minutos?: number
          id?: string
          ies_ids?: string[]
          liberacao_desempenho?: string
          modalidade?: string | null
          modo_tri?: string
          nome?: string
          ordem_personalizada?: boolean
          prova_oficial?: boolean
          prova_oficial_liberada_aluno?: boolean
          simulado_pai_id?: string | null
          status?: string
          type?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "simulados_admin_canonico_id_fkey"
            columns: ["canonico_id"]
            isOneToOne: false
            referencedRelation: "simulados_canonicos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "simulados_admin_simulado_pai_id_fkey"
            columns: ["simulado_pai_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
      simulados_canonicos: {
        Row: {
          angoff_questoes: number | null
          ano: number
          codigo: string
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          nome_interno: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          angoff_questoes?: number | null
          ano: number
          codigo: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          nome_interno: string
          status?: string
          updated_at?: string
        }
        Update: {
          angoff_questoes?: number | null
          ano?: number
          codigo?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          nome_interno?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      simulados_finalizados: {
        Row: {
          bloqueado_por_saidas: boolean
          contexto_origem: string | null
          finalizado_em: string
          id: string
          id_ies_na_data: string | null
          liberado_em: string | null
          liberado_novamente: boolean
          liberado_por: string | null
          saidas_de_aba: number
          saidas_de_fullscreen: number
          saidas_detalhe: Json | null
          semestre_na_data: number | null
          simulado_id: string
          tempo_total_segundos: number
          tentativa_numero: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bloqueado_por_saidas?: boolean
          contexto_origem?: string | null
          finalizado_em?: string
          id?: string
          id_ies_na_data?: string | null
          liberado_em?: string | null
          liberado_novamente?: boolean
          liberado_por?: string | null
          saidas_de_aba?: number
          saidas_de_fullscreen?: number
          saidas_detalhe?: Json | null
          semestre_na_data?: number | null
          simulado_id: string
          tempo_total_segundos: number
          tentativa_numero?: number
          user_id: string
        }
        Update: {
          bloqueado_por_saidas?: boolean
          contexto_origem?: string | null
          finalizado_em?: string
          id?: string
          id_ies_na_data?: string | null
          liberado_em?: string | null
          liberado_novamente?: boolean
          liberado_por?: string | null
          saidas_de_aba?: number
          saidas_de_fullscreen?: number
          saidas_detalhe?: Json | null
          semestre_na_data?: number | null
          simulado_id?: string
          tempo_total_segundos?: number
          tentativa_numero?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "simulados_finalizados_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "simulados_finalizados_user_id_users_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      simulados_iniciados: {
        Row: {
          id: string
          simulado_id: string
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          simulado_id: string
          started_at?: string
          user_id: string
        }
        Update: {
          id?: string
          simulado_id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "simulados_iniciados_simulado_id_fkey"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "simulados_iniciados_user_id_users_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      study_progress: {
        Row: {
          completed: boolean
          completed_at: string | null
          content_id: string
          content_type: string
          created_at: string
          id: string
          ies_nome: string
          materia_id: string
          semestre: number
          updated_at: string
          user_email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          content_id: string
          content_type: string
          created_at?: string
          id?: string
          ies_nome: string
          materia_id: string
          semestre: number
          updated_at?: string
          user_email: string
          user_id: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          content_id?: string
          content_type?: string
          created_at?: string
          id?: string
          ies_nome?: string
          materia_id?: string
          semestre?: number
          updated_at?: string
          user_email?: string
          user_id?: string
        }
        Relationships: []
      }
      study_reminders: {
        Row: {
          created_at: string
          days_before: number
          enabled: boolean
          id: string
          notify_email: boolean
          notify_push: boolean
          reminder_time: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days_before?: number
          enabled?: boolean
          id?: string
          notify_email?: boolean
          notify_push?: boolean
          reminder_time?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          days_before?: number
          enabled?: boolean
          id?: string
          notify_email?: boolean
          notify_push?: boolean
          reminder_time?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      supabase_to_metabase: {
        Row: {
          id: string
          user_id_metabase: string
        }
        ComputedFields: never
        Insert: {
          id: string
          user_id_metabase: string
        }
        Update: {
          id?: string
          user_id_metabase?: string
        }
        Relationships: [
          {
            foreignKeyName: "supabase_to_metabase_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_access_expirations: {
        Row: {
          created_at: string
          definido_por: string | null
          expira_em: string
          expirado_em: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definido_por?: string | null
          expira_em: string
          expirado_em?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          definido_por?: string | null
          expira_em?: string
          expirado_em?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_access_expirations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_exams: {
        Row: {
          created_at: string | null
          exam_date: string
          exam_name: string
          id: string
          materia: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          exam_date: string
          exam_name?: string
          id?: string
          materia: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          exam_date?: string
          exam_name?: string
          id?: string
          materia?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_feedback: {
        Row: {
          admin_response: string | null
          category: Database["public"]["Enums"]["feedback_category"]
          created_at: string
          id: string
          ies_id: string | null
          include_metadata: boolean
          message: string
          page_url: string | null
          responded_at: string | null
          responded_by: string | null
          screenshot_url: string | null
          semestre: number | null
          status: Database["public"]["Enums"]["feedback_status"]
          updated_at: string
          user_agent: string | null
          user_id: string
          user_role: string | null
          viewport: string | null
        }
        ComputedFields: never
        Insert: {
          admin_response?: string | null
          category: Database["public"]["Enums"]["feedback_category"]
          created_at?: string
          id?: string
          ies_id?: string | null
          include_metadata?: boolean
          message: string
          page_url?: string | null
          responded_at?: string | null
          responded_by?: string | null
          screenshot_url?: string | null
          semestre?: number | null
          status?: Database["public"]["Enums"]["feedback_status"]
          updated_at?: string
          user_agent?: string | null
          user_id: string
          user_role?: string | null
          viewport?: string | null
        }
        Update: {
          admin_response?: string | null
          category?: Database["public"]["Enums"]["feedback_category"]
          created_at?: string
          id?: string
          ies_id?: string | null
          include_metadata?: boolean
          message?: string
          page_url?: string | null
          responded_at?: string | null
          responded_by?: string | null
          screenshot_url?: string | null
          semestre?: number | null
          status?: Database["public"]["Enums"]["feedback_status"]
          updated_at?: string
          user_agent?: string | null
          user_id?: string
          user_role?: string | null
          viewport?: string | null
        }
        Relationships: []
      }
      user_groups: {
        Row: {
          created_at: string
          group_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "educational_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notes: {
        Row: {
          body_md: string
          created_at: string
          deleted_at: string | null
          grande_area: string | null
          id: string
          question_id: string | null
          simulado_id: string | null
          tema: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body_md?: string
          created_at?: string
          deleted_at?: string | null
          grande_area?: string | null
          id?: string
          question_id?: string | null
          simulado_id?: string | null
          tema?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body_md?: string
          created_at?: string
          deleted_at?: string | null
          grande_area?: string | null
          id?: string
          question_id?: string | null
          simulado_id?: string | null
          tema?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_progress: {
        Row: {
          completed_at: string
          content_id: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          content_id: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string
          content_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_progress_nodes: {
        Row: {
          completed_at: string
          created_at: string
          id: string
          metadata: Json | null
          node_id: string
          node_type: Database["public"]["Enums"]["progress_node_type"]
          source: Database["public"]["Enums"]["progress_source"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          node_id: string
          node_type: Database["public"]["Enums"]["progress_node_type"]
          source?: Database["public"]["Enums"]["progress_source"]
          user_id: string
        }
        Update: {
          completed_at?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          node_id?: string
          node_type?: Database["public"]["Enums"]["progress_node_type"]
          source?: Database["public"]["Enums"]["progress_source"]
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          granted_at: string | null
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string | null
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string | null
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          duration_seconds: number | null
          ended_at: string | null
          id: string
          ies_id: string | null
          is_mobile: boolean | null
          pages_visited: number | null
          session_id: string
          started_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          ies_id?: string | null
          is_mobile?: boolean | null
          pages_visited?: number | null
          session_id: string
          started_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          ies_id?: string | null
          is_mobile?: boolean | null
          pages_visited?: number | null
          session_id?: string
          started_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          email: string
          id: string
          id_ies: string | null
          inativado_em: string | null
          inativado_motivo: string | null
          matricula_ra: string | null
          nome: string
          semestre: number | null
          semestre_updated_at: string | null
          status: string
          telefone: string | null
          telefone_updated_at: string | null
          user_roles: {
            granted_at: string | null
            granted_by: string | null
            id: string
            role: Database["public"]["Enums"]["app_role"]
            user_id: string
          } | null
        }
        ComputedFields: "user_roles"
        Insert: {
          email: string
          id: string
          id_ies?: string | null
          inativado_em?: string | null
          inativado_motivo?: string | null
          matricula_ra?: string | null
          nome: string
          semestre?: number | null
          semestre_updated_at?: string | null
          status?: string
          telefone?: string | null
          telefone_updated_at?: string | null
        }
        Update: {
          email?: string
          id?: string
          id_ies?: string | null
          inativado_em?: string | null
          inativado_motivo?: string | null
          matricula_ra?: string | null
          nome?: string
          semestre?: number | null
          semestre_updated_at?: string | null
          status?: string
          telefone?: string | null
          telefone_updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_ies"
            columns: ["id_ies"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      mv_evolucao_institucional_tri: {
        Row: {
          college_id: string | null
          concept: number | null
          data_liberacao: string | null
          is_restricted: boolean | null
          mean_score: number | null
          median_score: number | null
          num_proficient: number | null
          num_students: number | null
          pcp: number | null
          sanctions: string | null
          simulado_id: string | null
          simulado_nome: string | null
          std_score: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "fk_ies_tri_ies"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "ies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ies_tri_simulado"
            columns: ["simulado_id"]
            isOneToOne: false
            referencedRelation: "simulados_admin"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_to_notebook_bulk_guarded: { Args: { p_entries: Json }; Returns: Json }
      admin_anonimizar_usuario: {
        Args: { p_motivo?: string; p_user_id: string }
        Returns: Json
      }
      admin_anular_questao: {
        Args: { p_motivo?: string; p_questao_id: string }
        Returns: Json
      }
      admin_anular_questao_canonica: {
        Args: {
          p_motivo?: string
          p_questao_canonica_id: string
          p_simulado_ids?: string[]
        }
        Returns: Json
      }
      admin_atualizar_canonico: {
        Args: {
          p_angoff_questoes: number
          p_ano: number
          p_canonico_id: string
          p_codigo: string
          p_descricao: string
          p_nome_interno: string
        }
        Returns: undefined
      }
      admin_atualizar_questao_canonica: {
        Args: { p_campos: Json; p_questao_canonica_id: string }
        Returns: undefined
      }
      admin_canonico_aplicacoes: {
        Args: { p_canonico_id: string }
        Returns: {
          anuladas: number
          data_realizacao: string
          ies_ids: string[]
          modo_tri: string
          nome: string
          ordem_personalizada: boolean
          questoes: number
          respondentes: number
          simulado_id: string
          simulado_pai_id: string
          status: string
          tem_resultado_tri: boolean
        }[]
      }
      admin_command_center: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_criar_canonico: {
        Args: {
          p_angoff_questoes?: number
          p_ano: number
          p_codigo: string
          p_descricao?: string
          p_nome_interno: string
          p_questoes: Json
        }
        Returns: string
      }
      admin_criar_simulado_vinculado: {
        Args: {
          p_canonico_id?: string
          p_data_encerramento?: string
          p_data_liberacao?: string
          p_data_liberacao_desempenho?: string
          p_data_realizacao?: string
          p_descricao?: string
          p_duracao_minutos: number
          p_ies_ids: string[]
          p_liberacao_desempenho?: string
          p_mapa?: Json
          p_modalidade?: string
          p_modo_tri?: string
          p_nome: string
          p_simulado_pai_id?: string
          p_status: string
          p_type?: string
        }
        Returns: string
      }
      admin_definir_status_canonico: {
        Args: { p_canonico_id: string; p_status: string }
        Returns: undefined
      }
      admin_delete_ies_contrato: {
        Args: { p_contrato_id: string }
        Returns: Json
      }
      admin_delete_simulado: {
        Args: { p_respondentes_confirmados?: string[]; p_simulado_id: string }
        Returns: undefined
      }
      admin_encerrar_simulado: {
        Args: { p_simulado_id: string }
        Returns: Json
      }
      admin_encerrar_vinculo: { Args: { p_vinculo_id: string }; Returns: Json }
      admin_excluir_canonico: {
        Args: { p_canonico_id: string }
        Returns: undefined
      }
      admin_get_audit_log: {
        Args: {
          p_action?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_to?: string
        }
        Returns: Json
      }
      admin_get_batch_records: {
        Args: { p_batch_id: string }
        Returns: {
          created_at: string
          email: string
          finalizacao_id: string
          reason: string
          status: string
          user_id: string
        }[]
      }
      admin_get_ies_contratos: { Args: { p_ies_id: string }; Returns: Json }
      admin_import_one_response: {
        Args: {
          p_answers: Json
          p_batch_id: string
          p_conflict_mode: string
          p_finalizado_em: string
          p_saidas_aba: number
          p_simulado_id: string
          p_tempo_segundos: number
          p_user_id: string
        }
        Returns: Json
      }
      admin_import_responses_batch: {
        Args: {
          p_batch_id: string
          p_conflict_mode: string
          p_rows: Json
          p_simulado_id: string
        }
        Returns: Json
      }
      admin_importar_vinculos: {
        Args: {
          p_dry_run?: boolean
          p_linhas: Json
          p_mentor_id: string
          p_trocar?: boolean
        }
        Returns: Json
      }
      admin_inativar_usuarios: {
        Args: { p_motivo?: string; p_user_ids: string[] }
        Returns: Json
      }
      admin_liberar_tentativa: {
        Args: { p_finalizacao_id: string; p_motivo?: string }
        Returns: Json
      }
      admin_list_import_batches: {
        Args: { p_limit?: number }
        Returns: {
          conflict_mode: string
          created_at: string
          created_by: string
          created_by_email: string
          failed_count: number
          finished_at: string
          id: string
          imported_count: number
          replaced_count: number
          simulado_id: string
          simulado_nome: string
          skipped_count: number
          source_label: string
          status: string
          total_rows: number
        }[]
      }
      admin_list_mentores: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_log_action: {
        Args: { p_action: string; p_metadata?: Json; p_target_user_id?: string }
        Returns: string
      }
      admin_lookup_users_by_email_in_ies: {
        Args: { p_emails: string[]; p_ies_ids: string[] }
        Returns: {
          email: string
          in_ies: boolean
          semestre: number
          user_id: string
        }[]
      }
      admin_lookup_users_by_ra_in_ies: {
        Args: { p_ies_ids: string[]; p_ras: string[] }
        Returns: {
          email: string
          id_ies: string
          match_count: number
          nome: string
          ra: string
          semestre: number
          user_id: string
        }[]
      }
      admin_monitor_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_question_error_rates: {
        Args: { p_simulado_id: string }
        Returns: Json
      }
      admin_reativar_usuarios: {
        Args: { p_motivo?: string; p_user_ids: string[] }
        Returns: Json
      }
      admin_set_ies_features: {
        Args: { p_changes: Json; p_ies_id: string }
        Returns: Json
      }
      admin_set_ies_simulados_previstos: {
        Args: { p_contrato_id: string; p_slots: Json }
        Returns: Json
      }
      admin_set_simulado_type: {
        Args: { p_simulado_id: string; p_type: string }
        Returns: undefined
      }
      admin_simulado_delete_check: {
        Args: { p_simulado_id: string }
        Returns: Json
      }
      admin_simulado_question_map: {
        Args: { p_simulado_id: string }
        Returns: {
          anulada: boolean
          correta: string
          numero_questao: number
          ordem: number
          question_id: string
        }[]
      }
      admin_update_simulado: {
        Args: {
          p_atualizar_agenda?: boolean
          p_data_encerramento: string
          p_data_liberacao: string
          p_data_liberacao_desempenho: string
          p_data_realizacao?: string
          p_definitiva?: boolean
          p_descricao: string
          p_duracao_minutos: number
          p_ies_ids: string[]
          p_liberacao_desempenho: string
          p_modalidade?: string
          p_nome: string
          p_simulado_id: string
          p_status: string
        }
        Returns: Json
      }
      admin_upsert_ies_contrato: {
        Args: {
          p_ies_id: string
          p_nome: string
          p_simulados_contratados: number
          p_vigencia_fim: string
          p_vigencia_inicio: string
        }
        Returns: Json
      }
      admin_upsert_mentor: {
        Args: {
          p_ativo?: boolean
          p_formacao?: string
          p_foto_url?: string
          p_ies_id?: string
          p_link_agendamento?: string
          p_tipo: string
          p_turma_nome: string
          p_user_id: string
        }
        Returns: Json
      }
      ai_cache_cleanup: { Args: Record<PropertyKey, never>; Returns: number }
      api_mentoria_me: { Args: { p_email: string }; Returns: Json }
      api_mentoria_mural: {
        Args: { p_aba: string; p_cursor: string; p_email: string }
        Returns: Json
      }
      api_mentoria_sessoes: {
        Args: { p_email: string; p_quando: string }
        Returns: Json
      }
      b2c_sync_correcoes_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      b2c_sync_sou_servico: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      complete_theme: {
        Args: { p_materia: string; p_subtema?: string; p_tema: string }
        Returns: Json
      }
      eng_acesso_liberado: { Args: { p_ies: string }; Returns: boolean }
      eng_alunos_recorte: {
        Args: { p_fim: string; p_ies: string; p_inicio: string }
        Returns: {
          acertos: number
          acertos_ant: number
          dias_ativos_30: number
          dias_ativos_ant: number
          dias_ativos_mes_ref: number
          dias_ativos_periodo: number
          dias_sem_atividade: number
          documentos: number
          documentos_ant: number
          email: string
          erros: number
          erros_ant: number
          faixa_recencia: string
          id_ies: string
          melhor_mes: string
          melhor_mes_dias: number
          nivel: string
          nome: string
          questoes: number
          questoes_ant: number
          sanarflix_user_id: string
          semestre: number
          ultima_atividade: string
          videos: number
          videos_ant: number
        }[]
      }
      eng_atualizado_em: { Args: Record<PropertyKey, never>; Returns: string }
      eng_base_ativa: {
        Args: { p_ies: string }
        Returns: {
          email: string
          id_ies: string
          nome: string
          sanarflix_user_id: string
          semestre: number
        }[]
      }
      eng_base_ativa_na_data: {
        Args: { p_data: string; p_ies: string }
        Returns: {
          email: string
          id_ies: string
          nome: string
          sanarflix_user_id: string
          semestre: number
        }[]
      }
      eng_delta_questoes: {
        Args: { p_ate: string; p_questoes: string[]; p_sinal: number }
        Returns: Json
      }
      eng_detalhe_atividade: {
        Args: { p_dia: string; p_user: string }
        Returns: Json
      }
      eng_hoje: { Args: Record<PropertyKey, never>; Returns: string }
      eng_meta: {
        Args: {
          p_criterio: string
          p_fim: string
          p_inicio: string
          p_low: boolean
        }
        Returns: Json
      }
      eng_monta_w_resp: { Args: { p_desde?: string }; Returns: undefined }
      eng_norm_busca: { Args: { p: string }; Returns: string }
      eng_norm_rotulo: { Args: { p: string }; Returns: string }
      eng_norm_texto: { Args: { p: string }; Returns: string }
      eng_pct: { Args: { d: number; n: number }; Returns: number }
      eng_razao: { Args: { d: number; n: number }; Returns: number }
      eng_refresh: { Args: { p_disparo?: string }; Returns: Json }
      eng_refresh_agregados: { Args: { p_desde?: string }; Returns: Json }
      eng_refresh_classificacao: {
        Args: { p_questoes?: string[] }
        Returns: Json
      }
      eng_refresh_incremental: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      eng_rotulo_curso: { Args: { p: string }; Returns: string }
      eng_validar_periodo: {
        Args: { p_fim: string; p_inicio: string }
        Returns: undefined
      }
      eng_versao_dados: { Args: Record<PropertyKey, never>; Returns: string }
      expire_temporary_accesses: {
        Args: { p_user_id?: string }
        Returns: number
      }
      gestor_coorte_simulado: {
        Args: { p_ies: string; p_sems: number[]; p_simulados: string[] }
        Returns: {
          inativo: boolean
          semestre: number
          simulado_id: string
          user_id: string
        }[]
      }
      gestor_pode_acessar_ies: { Args: { p_ies_id: string }; Returns: boolean }
      gestor_roster_recorte: {
        Args: { p_ies: string; p_sems: number[]; p_simulados: string[] }
        Returns: {
          inativo: boolean
          user_id: string
        }[]
      }
      get_access: { Args: Record<PropertyKey, never>; Returns: Json }
      get_accessible_ies: { Args: { _user: string }; Returns: string[] }
      get_admin_engajamento: {
        Args: { p_fim: string; p_inicio: string; p_semestre?: number }
        Returns: Json
      }
      get_all_user_performance_by_area: {
        Args: Record<PropertyKey, never>
        Returns: {
          acertos: number
          area_name: string
          simulado_id: string
          simulado_nome: string
          total: number
        }[]
      }
      get_all_user_performance_by_specialty: {
        Args: Record<PropertyKey, never>
        Returns: {
          acertos: number
          simulado_id: number
          simulado_nome: string
          specialty_name: string
          total: number
        }[]
      }
      get_aluno_prova_oficial: {
        Args: { p_simulado_id: string }
        Returns: Json
      }
      get_aluno_provas_oficiais: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_cohort_consumo_ranking: {
        Args: Record<PropertyKey, never>
        Returns: {
          questoes_respondidas: number
          rank_questoes: number
          rank_videos: number
          supabase_user_id: string
          total: number
          user_id_metabase: string
          videos_assistidos: number
        }[]
      }
      get_current_user_faculty: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_ies_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_semester: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_distinct_semestres: {
        Args: { p_ies_id: string }
        Returns: {
          semestre: string
        }[]
      }
      get_effective_features: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_gestor_aluno: {
        Args: { p_aluno_id: string; p_ies_id: string; p_simulados: string[] }
        Returns: Json
      }
      get_gestor_aluno_contato: { Args: { p_aluno_id: string }; Returns: Json }
      get_gestor_aluno_desempenho_por_area: {
        Args: { p_aluno_id: string; p_ies_id: string; p_simulados: string[] }
        Returns: Json
      }
      get_gestor_alunos: {
        Args: {
          p_grupo?: string
          p_ies_id: string
          p_order: string
          p_page: number
          p_page_size: number
          p_q: string
          p_semestre: string
          p_sort: string
        }
        Returns: Json
      }
      get_gestor_alunos_acerto_sem_tri: {
        Args: { p_ies_id: string; p_semestre: string }
        Returns: Json
      }
      get_gestor_avisos: { Args: { p_ies_id: string }; Returns: Json }
      get_gestor_contexto: { Args: Record<PropertyKey, never>; Returns: Json }
      get_gestor_cronograma: { Args: { p_ies_id: string }; Returns: Json }
      get_gestor_detalhamento: {
        Args: { p_ies_id: string; p_semestre: string; p_simulados: string[] }
        Returns: Json
      }
      get_gestor_detalhamento_temas: {
        Args: {
          p_especialidade?: string
          p_grande_area: string
          p_ies_id: string
          p_semestre?: string
          p_simulados: string[]
        }
        Returns: Json
      }
      get_gestor_diagnostico: {
        Args: { p_ies_id: string; p_node: string; p_semestre: string }
        Returns: Json
      }
      get_gestor_diagnostico_temas: {
        Args: {
          p_especialidade: string
          p_grande_area?: string
          p_ies_id: string
          p_semestre: string
        }
        Returns: Json
      }
      get_gestor_engajamento_aluno: {
        Args: {
          p_aluno: string
          p_fim: string
          p_ies_id: string
          p_inicio: string
        }
        Returns: Json
      }
      get_gestor_engajamento_alunos: {
        Args: {
          p_busca?: string
          p_direcao?: string
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_ordem?: string
          p_page?: number
          p_page_size?: number
          p_sem_atividade_14d?: boolean
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_engajamento_base_ativa: {
        Args: { p_data: string; p_ies_id: string; p_semestre?: number }
        Returns: Json
      }
      get_gestor_engajamento_conteudo_alunos: {
        Args: {
          p_content_id?: string
          p_especialidade?: string
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_modulo?: string
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_engajamento_conteudos: {
        Args: {
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_semestre?: number
          p_tipo?: string
        }
        Returns: Json
      }
      get_gestor_engajamento_export_alunos: {
        Args: {
          p_busca?: string
          p_direcao?: string
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_ordem?: string
          p_sem_atividade_14d?: boolean
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_engajamento_lista: {
        Args: {
          p_aluno?: string
          p_busca?: string
          p_categoria?: string
          p_com_email?: boolean
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_page?: number
          p_page_size?: number
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_engajamento_questoes: {
        Args: {
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_engajamento_questoes_alunos: {
        Args: {
          p_fim: string
          p_folha_id?: string
          p_ies_id: string
          p_inicio: string
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_engajamento_versao: {
        Args: { p_ies_id?: string }
        Returns: Json
      }
      get_gestor_engajamento_visao_geral: {
        Args: {
          p_aluno?: string
          p_fim: string
          p_ies_id: string
          p_inicio: string
          p_semestre?: number
        }
        Returns: Json
      }
      get_gestor_portal_versao: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      get_gestor_prova_oficial: {
        Args: { p_ies_id: string; p_semestre: string }
        Returns: Json
      }
      get_gestor_questao_respondentes: {
        Args: { p_alternativa: string; p_ies_id: string; p_question_id: string }
        Returns: Json
      }
      get_gestor_questoes: {
        Args: {
          p_area: string
          p_ies_id: string
          p_page: number
          p_page_size: number
          p_semestre?: string
          p_simulado_id: string
          p_sort: string
        }
        Returns: Json
      }
      get_gestor_visao_geral: {
        Args: { p_ies_id: string; p_semestre: string }
        Returns: Json
      }
      get_ies_student_count: {
        Args: { p_ies_id: string; p_semestres?: number[] }
        Returns: number
      }
      get_institutional_evolution: {
        Args: { p_ies_id?: string }
        Returns: Json
      }
      get_institutional_evolution_tri: {
        Args: { p_ies_id?: string }
        Returns: {
          concept: number
          data_liberacao: string
          mean_score: number
          num_students: number
          pcp: number
          simulado_id: string
          simulado_nome: string
        }[]
      }
      get_institutional_performance: {
        Args: { p_ies_id?: string; p_simulado_id: string }
        Returns: Json
      }
      get_institutional_simulados: {
        Args: { p_ies_id?: string }
        Returns: {
          created_at: string
          id: string
          nome: string
        }[]
      }
      get_institutional_student_scores: {
        Args: { p_ies_id?: string; p_simulado_id: string }
        Returns: Json
      }
      get_institutional_tri: {
        Args: {
          p_ies_id?: string
          p_semestre?: number
          p_semestres?: number[]
          p_simulado_id: string
        }
        Returns: {
          college_id: string
          concept: number
          is_restricted: boolean
          max_score: number
          mean_score: number
          median_score: number
          min_score: number
          num_below_expected: number
          num_proficient: number
          num_proficient_sixth_year: number
          num_students: number
          num_students_sixth_year: number
          pcp: number
          pcp_sixth_year: number
          sanctions: string
          simulado_id: string
          std_score: number
        }[]
      }
      get_mentor_contexto: { Args: Record<PropertyKey, never>; Returns: Json }
      get_progress_hub_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_question_by_subspecialty:
        | {
            Args: { sub_name: string }
            Returns: Database["public"]["CompositeTypes"]["question_details_type"]
            SetofOptions: {
              from: "*"
              to: "question_details_type"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { p_simulado_id?: number; sub_name: string }
            Returns: {
              a: string
              b: string
              c: string
              comentario: string
              d: string
              enunciado: string
              gabarito: string
              id: string
              imagem: string
            }[]
          }
      get_questions_by_subspecialty: {
        Args: {
          area_name?: string
          p_simulado_id?: string
          specialty_name?: string
          sub_name: string
        }
        Returns: {
          a: string
          acertou: boolean
          anulada: boolean
          b: string
          c: string
          comentario: string
          d: string
          enunciado: string
          gabarito: string
          id: string
          imagem: string
          imagem_2: string
          user_answer: string
        }[]
      }
      get_simulado_performance: {
        Args: Record<PropertyKey, never>
        Returns: {
          acertos: number
          area_conhecimento: string
          total: number
        }[]
      }
      get_simulado_tem_tri: {
        Args: { p_ies_id?: string; p_simulado_id: string }
        Returns: boolean
      }
      get_simulados_questoes_count: {
        Args: { p_simulado_ids: string[] }
        Returns: {
          simulado_id: string
          total: number
        }[]
      }
      get_student_growth_tri: {
        Args: { p_ies_id?: string }
        Returns: {
          delta_score_enamed: number
          delta_theta: number
          first_score_enamed: number
          first_theta: number
          last_score_enamed: number
          last_theta: number
          num_simulados: number
          student_id: string
        }[]
      }
      get_theme_evolution: {
        Args: { p_ies_id?: string; p_tema: string }
        Returns: Json
      }
      get_user_group_ies: { Args: { _user: string }; Returns: string[] }
      get_user_ies_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_performance_aggregates: {
        Args: { p_simulado_id?: string }
        Returns: Json
      }
      get_user_ranking_in_ies: {
        Args: Record<PropertyKey, never>
        Returns: {
          total_users: number
          user_rank: number
        }[]
      }
      get_user_rankings: { Args: { p_simulado_id?: string }; Returns: Json }
      get_user_roles: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      get_user_simulados: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nome: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ies_na_data: {
        Args: { p_ts: string; p_user_id: string }
        Returns: string
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_authenticated: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_simulado_prova_oficial: {
        Args: { p_simulado_id: string }
        Returns: boolean
      }
      kv_cleanup: { Args: Record<PropertyKey, never>; Returns: number }
      kv_incr: {
        Args: { p_key: string; p_limit: number; p_ttl_seconds: number }
        Returns: Json
      }
      mentor_agenda_desligar: { Args: { p_emails: string[] }; Returns: Json }
      mentor_agenda_liberar: {
        Args: { p_emails: string[]; p_mensagem: string }
        Returns: Json
      }
      mentor_aluno: { Args: { p_email: string }; Returns: Json }
      mentor_aluno_b2b: { Args: { p_email: string }; Returns: Json }
      mentor_aluno_conteudos: { Args: { p_email: string }; Returns: Json }
      mentor_aluno_notas: { Args: { p_email: string }; Returns: Json }
      mentor_aluno_questoes: { Args: { p_email: string }; Returns: Json }
      mentor_alunos_b2b: {
        Args: { p_fim?: string; p_inicio?: string }
        Returns: Json
      }
      mentor_ativo_id: { Args: Record<PropertyKey, never>; Returns: string }
      mentor_canais_listar: { Args: Record<PropertyKey, never>; Returns: Json }
      mentor_canal_grupo_salvar: { Args: { p_url: string }; Returns: Json }
      mentor_convites_listar: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      mentor_cronograma_b2b: { Args: Record<PropertyKey, never>; Returns: Json }
      mentor_definir_link_agendamento: {
        Args: { p_url: string }
        Returns: Json
      }
      mentor_desempenho_turma: {
        Args: { p_simulados?: string[] }
        Returns: Json
      }
      mentor_detalhamento: {
        Args: { p_emails?: string[]; p_simulados: string[] }
        Returns: Json
      }
      mentor_detalhamento_b2b: {
        Args: { p_simulados: string[] }
        Returns: Json
      }
      mentor_engajamento_turma: { Args: { p_semanas?: number }; Returns: Json }
      mentor_exige_alunos: {
        Args: { p_emails: string[]; p_mentor: string }
        Returns: string[]
      }
      mentor_intervencao_atualizar: {
        Args: {
          p_id: string
          p_nota: string
          p_status: string
          p_titulo: string
        }
        Returns: Json
      }
      mentor_intervencao_comentar: {
        Args: { p_id: string; p_texto: string }
        Returns: Json
      }
      mentor_intervencao_criar: {
        Args: {
          p_alunos: string[]
          p_alvo: string
          p_nota: string
          p_tipo: string
          p_titulo: string
        }
        Returns: Json
      }
      mentor_intervencoes_listar: {
        Args: { p_ate: string; p_de: string }
        Returns: Json
      }
      mentor_mural_excluir: { Args: { p_id: string }; Returns: Json }
      mentor_mural_listar: {
        Args: { p_aluno_email?: string; p_tag?: string }
        Returns: Json
      }
      mentor_mural_salvar: {
        Args: {
          p_anexo_nome: string
          p_anexo_path: string
          p_destinatarios: string[]
          p_id: string
          p_link_titulo: string
          p_link_url: string
          p_mensagem: string
          p_publicar: boolean
          p_publico: string
          p_registrar_intervencao: boolean
          p_tag: string
          p_titulo: string
        }
        Returns: Json
      }
      mentor_perola_salvar: {
        Args: { p_tema: string; p_texto: string }
        Returns: Json
      }
      mentor_perolas_listar: { Args: Record<PropertyKey, never>; Returns: Json }
      mentor_pode_ver_aluno: { Args: { p_email: string }; Returns: boolean }
      mentor_questao: {
        Args: { p_questao_id: string; p_simulados?: string[] }
        Returns: Json
      }
      mentor_questao_respondentes_b2b: {
        Args: { p_questao_id: string; p_simulados: string[] }
        Returns: Json
      }
      mentor_questoes_b2b: { Args: { p_simulados: string[] }; Returns: Json }
      mentor_rotina_listar: { Args: { p_semana: string }; Returns: Json }
      mentor_rotina_marcar_enviado: { Args: { p_id: string }; Returns: Json }
      mentor_serie_turma: { Args: { p_simulados?: string[] }; Returns: Json }
      mentor_sessao_excluir: { Args: { p_id: string }; Returns: Json }
      mentor_sessao_marcar_feita: {
        Args: { p_gravacao_url: string; p_id: string }
        Returns: Json
      }
      mentor_sessao_salvar: {
        Args: {
          p_aluno_email: string
          p_descricao?: string
          p_duracao_min: number
          p_id: string
          p_inicio: string
          p_meet_link: string
          p_pauta?: Json
          p_tema: string
          p_tipo: string
          p_titulo: string
        }
        Returns: Json
      }
      mentor_sessoes_listar: { Args: { p_quando: string }; Returns: Json }
      mentor_sinalizar_ies: {
        Args: { p_email: string; p_motivo: string }
        Returns: Json
      }
      mentor_tags: { Args: Record<PropertyKey, never>; Returns: Json }
      mentor_temas_turma: { Args: { p_simulados?: string[] }; Returns: Json }
      mentor_temas_turma_b2b: {
        Args: { p_fim?: string; p_inicio?: string }
        Returns: Json
      }
      mentor_turma: { Args: Record<PropertyKey, never>; Returns: Json }
      mentor_visao_geral_b2b: {
        Args: { p_fim?: string; p_inicio?: string }
        Returns: Json
      }
      normalize_grande_area: { Args: { raw: string }; Returns: string }
      record_review_attempt_guarded: {
        Args: {
          p_confidence: string
          p_entry_id: string
          p_self_grade: string
          p_was_correct: boolean
        }
        Returns: string
      }
      refresh_mv_evolucao_institucional_tri: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      registrar_evento_mentor: { Args: { p_evento: Json }; Returns: Json }
      reset_leech_guarded: { Args: { p_entry_id: string }; Returns: undefined }
      schedule_next_review_guarded: {
        Args: { p_confidence: string; p_entry_id: string; p_outcome: string }
        Returns: Json
      }
      semestre_na_data: {
        Args: { p_ts: string; p_user_id: string }
        Returns: number
      }
      semestre_no_simulado: {
        Args: { p_simulado_id: string; p_user_id: string }
        Returns: Record<string, unknown>
      }
      set_my_phone: { Args: { p_telefone: string }; Returns: undefined }
      set_user_access_expiration: {
        Args: { p_actor?: string; p_expira_em: string; p_user_id: string }
        Returns: undefined
      }
      uncomplete_theme: {
        Args: { p_materia: string; p_subtema?: string; p_tema: string }
        Returns: Json
      }
      user_can_access_ies: {
        Args: { _ies: string; _user: string }
        Returns: boolean
      }
      user_has_caderno: {
        Args: { _caderno: number; _simulado_id: string }
        Returns: boolean
      }
      user_has_feature: { Args: { p_feature: string }; Returns: boolean }
      user_roles: {
        Args: { "": Database["public"]["Tables"]["users"]["Row"] }
        Returns: {
          granted_at: string | null
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
        SetofOptions: {
          from: "users"
          to: "user_roles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      usuario_possui_historico: {
        Args: { p_user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "professor"
        | "gestor"
        | "gestor_grupo"
        | "atendimento"
        | "mentor"
      feedback_category: "bug" | "suggestion" | "feature_request" | "praise"
      feedback_status: "received" | "in_review" | "resolved" | "archived"
      progress_node_type: "aula" | "subtema" | "tema" | "materia"
      progress_source: "manual" | "bulk" | "auto"
    }
    CompositeTypes: {
      question_details_type: {
        id: string | null
        gabarito: string | null
        enunciado: string | null
        a: string | null
        b: string | null
        c: string | null
        d: string | null
        comentario: string | null
        imagem: string | null
      }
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
      app_role: [
        "admin",
        "professor",
        "gestor",
        "gestor_grupo",
        "atendimento",
        "mentor",
      ],
      feedback_category: ["bug", "suggestion", "feature_request", "praise"],
      feedback_status: ["received", "in_review", "resolved", "archived"],
      progress_node_type: ["aula", "subtema", "tema", "materia"],
      progress_source: ["manual", "bulk", "auto"],
    },
  },
} as const
