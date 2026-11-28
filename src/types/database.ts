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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_scopes: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          scope: string
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          scope: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          scope?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_scopes_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_scopes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attempt_answers: {
        Row: {
          answer_version: number
          attempt_id: string
          id: string
          is_marked: boolean
          is_visited: boolean
          numeric_answer: number | null
          question_id: string
          question_version_id: string
          selected_indexes: number[]
          test_section_id: string | null
          time_spent_ms: number
          updated_at: string
        }
        Insert: {
          answer_version?: number
          attempt_id: string
          id?: string
          is_marked?: boolean
          is_visited?: boolean
          numeric_answer?: number | null
          question_id: string
          question_version_id: string
          selected_indexes?: number[]
          test_section_id?: string | null
          time_spent_ms?: number
          updated_at?: string
        }
        Update: {
          answer_version?: number
          attempt_id?: string
          id?: string
          is_marked?: boolean
          is_visited?: boolean
          numeric_answer?: number | null
          question_id?: string
          question_version_id?: string
          selected_indexes?: number[]
          test_section_id?: string | null
          time_spent_ms?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempt_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_answers_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_answers_test_section_id_fkey"
            columns: ["test_section_id"]
            isOneToOne: false
            referencedRelation: "test_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      attempt_results: {
        Row: {
          accuracy_percent: number
          attempt_id: string
          correct_count: number
          created_at: string
          id: string
          max_score: number
          negative_marks_total: number
          passed: boolean
          score: number
          section_breakdown: Json
          test_id: string | null
          time_taken_seconds: number
          topic_breakdown: Json
          total_questions: number
          unattempted_count: number
          user_id: string
          wrong_count: number
        }
        Insert: {
          accuracy_percent?: number
          attempt_id: string
          correct_count?: number
          created_at?: string
          id?: string
          max_score?: number
          negative_marks_total?: number
          passed?: boolean
          score?: number
          section_breakdown?: Json
          test_id?: string | null
          time_taken_seconds?: number
          topic_breakdown?: Json
          total_questions?: number
          unattempted_count?: number
          user_id: string
          wrong_count?: number
        }
        Update: {
          accuracy_percent?: number
          attempt_id?: string
          correct_count?: number
          created_at?: string
          id?: string
          max_score?: number
          negative_marks_total?: number
          passed?: boolean
          score?: number
          section_breakdown?: Json
          test_id?: string | null
          time_taken_seconds?: number
          topic_breakdown?: Json
          total_questions?: number
          unattempted_count?: number
          user_id?: string
          wrong_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "attempt_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_results_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attempt_snapshots: {
        Row: {
          attempt_id: string
          created_at: string
          id: string
          snapshot_data: Json
          user_id: string
        }
        Insert: {
          attempt_id: string
          created_at?: string
          id?: string
          snapshot_data: Json
          user_id: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          id?: string
          snapshot_data?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempt_snapshots_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_snapshots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attempts: {
        Row: {
          attempt_version: number
          config_snapshot: Json
          created_at: string
          duration_seconds: number
          expires_at: string | null
          finalized_at: string | null
          id: string
          idempotency_key: string | null
          mode: string
          started_at: string
          status: string
          submitted_at: string | null
          test_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          attempt_version?: number
          config_snapshot?: Json
          created_at?: string
          duration_seconds?: number
          expires_at?: string | null
          finalized_at?: string | null
          id?: string
          idempotency_key?: string | null
          mode?: string
          started_at?: string
          status?: string
          submitted_at?: string | null
          test_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attempt_version?: number
          config_snapshot?: Json
          created_at?: string
          duration_seconds?: number
          expires_at?: string | null
          finalized_at?: string | null
          id?: string
          idempotency_key?: string | null
          mode?: string
          started_at?: string
          status?: string
          submitted_at?: string | null
          test_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempts_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          id: string
          metadata: Json
          source: string
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          source?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          source?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmarks: {
        Row: {
          created_at: string
          id: string
          target_id: string
          target_type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          target_id: string
          target_type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          target_id?: string
          target_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          created_by: string | null
          description_en: string | null
          description_hi: string | null
          id: string
          is_active: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description_en?: string | null
          description_hi?: string | null
          id?: string
          is_active?: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description_en?: string | null
          description_hi?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name_en?: string
          name_hi?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order: number
          subject_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order?: number
          subject_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name_en?: string
          name_hi?: string
          sort_order?: number
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapters_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      device_sessions: {
        Row: {
          created_at: string
          device_label: string | null
          id: string
          ip_masked: string | null
          last_seen_at: string
          revoked_at: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          device_label?: string | null
          id?: string
          ip_masked?: string | null
          last_seen_at?: string
          revoked_at?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          device_label?: string | null
          id?: string
          ip_masked?: string | null
          last_seen_at?: string
          revoked_at?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_configs: {
        Row: {
          allow_section_switch: boolean
          created_at: string
          default_marks: number
          default_negative_marks: number
          duration_minutes: number
          exam_id: string
          id: string
          navigation_mode: string
          pack_key: string | null
          passing_percent: number
          rules: Json
          sectional_timing_enabled: boolean
          supported_question_types: string[]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allow_section_switch?: boolean
          created_at?: string
          default_marks?: number
          default_negative_marks?: number
          duration_minutes?: number
          exam_id: string
          id?: string
          navigation_mode?: string
          pack_key?: string | null
          passing_percent?: number
          rules?: Json
          sectional_timing_enabled?: boolean
          supported_question_types?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_section_switch?: boolean
          created_at?: string
          default_marks?: number
          default_negative_marks?: number
          duration_minutes?: number
          exam_id?: string
          id?: string
          navigation_mode?: string
          pack_key?: string | null
          passing_percent?: number
          rules?: Json
          sectional_timing_enabled?: boolean
          supported_question_types?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_configs_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: true
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_configs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sections: {
        Row: {
          created_at: string
          cutoff_percent: number | null
          duration_minutes: number | null
          exam_config_id: string
          id: string
          key: string
          marks_per_question: number
          name_en: string
          name_hi: string
          negative_marks: number
          question_count: number
          sort_order: number
          subject_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          cutoff_percent?: number | null
          duration_minutes?: number | null
          exam_config_id: string
          id?: string
          key: string
          marks_per_question?: number
          name_en: string
          name_hi: string
          negative_marks?: number
          question_count?: number
          sort_order?: number
          subject_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          cutoff_percent?: number | null
          duration_minutes?: number | null
          exam_config_id?: string
          id?: string
          key?: string
          marks_per_question?: number
          name_en?: string
          name_hi?: string
          negative_marks?: number
          question_count?: number
          sort_order?: number
          subject_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_sections_exam_config_id_fkey"
            columns: ["exam_config_id"]
            isOneToOne: false
            referencedRelation: "exam_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_sections_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      exams: {
        Row: {
          created_at: string
          created_by: string | null
          description_en: string | null
          description_hi: string | null
          id: string
          is_active: boolean
          is_launch_ready: boolean
          key: string
          launch_manifest: Json
          name_en: string
          name_hi: string
          pack_key: string | null
          subcategory_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description_en?: string | null
          description_hi?: string | null
          id?: string
          is_active?: boolean
          is_launch_ready?: boolean
          key: string
          launch_manifest?: Json
          name_en: string
          name_hi: string
          pack_key?: string | null
          subcategory_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description_en?: string | null
          description_hi?: string | null
          id?: string
          is_active?: boolean
          is_launch_ready?: boolean
          key?: string
          launch_manifest?: Json
          name_en?: string
          name_hi?: string
          pack_key?: string | null
          subcategory_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exams_subcategory_id_fkey"
            columns: ["subcategory_id"]
            isOneToOne: false
            referencedRelation: "subcategories"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          description: string | null
          is_enabled: boolean
          key: string
          rules: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          description?: string | null
          is_enabled?: boolean
          key: string
          rules?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          description?: string | null
          is_enabled?: boolean
          key?: string
          rules?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feature_flags_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      handle_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_handle: string
          old_handle: string | null
          user_id: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_handle: string
          old_handle?: string | null
          user_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_handle?: string
          old_handle?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "handle_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handle_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_secrets: {
        Row: {
          ciphertext: string
          id: string
          key_name: string
          key_version: number
          last4: string
          nonce: string
          provider: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ciphertext: string
          id?: string
          key_name: string
          key_version?: number
          last4: string
          nonce: string
          provider: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ciphertext?: string
          id?: string
          key_name?: string
          key_version?: number
          last4?: string
          nonce?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_secrets_provider_fkey"
            columns: ["provider"]
            isOneToOne: false
            referencedRelation: "integration_settings"
            referencedColumns: ["provider"]
          },
          {
            foreignKeyName: "integration_secrets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_settings: {
        Row: {
          config: Json
          display_name: string
          is_enabled: boolean
          last_test_message: string | null
          last_test_status: string | null
          last_tested_at: string | null
          mode: string
          provider: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          config?: Json
          display_name: string
          is_enabled?: boolean
          last_test_message?: string | null
          last_test_status?: string | null
          last_tested_at?: string | null
          mode?: string
          provider: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          config?: Json
          display_name?: string
          is_enabled?: boolean
          last_test_message?: string | null
          last_test_status?: string | null
          last_tested_at?: string | null
          mode?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          revoked_at: string | null
          role_key: string
          scopes: string[]
          status: string
          token_hash: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by: string
          revoked_at?: string | null
          role_key: string
          scopes?: string[]
          status?: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          revoked_at?: string | null
          role_key?: string
          scopes?: string[]
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mistake_reasons: {
        Row: {
          key: string
          label_en: string
          label_hi: string
          sort_order: number
        }
        Insert: {
          key: string
          label_en: string
          label_hi: string
          sort_order?: number
        }
        Update: {
          key?: string
          label_en?: string
          label_hi?: string
          sort_order?: number
        }
        Relationships: []
      }
      mistakes: {
        Row: {
          attempt_id: string | null
          chosen_indexes: number[]
          chosen_numeric: number | null
          created_at: string
          id: string
          last_missed_at: string
          mastered_at: string | null
          question_id: string
          question_version_id: string | null
          reason_key: string | null
          status: string
          times_missed: number
          updated_at: string
          user_id: string
        }
        Insert: {
          attempt_id?: string | null
          chosen_indexes?: number[]
          chosen_numeric?: number | null
          created_at?: string
          id?: string
          last_missed_at?: string
          mastered_at?: string | null
          question_id: string
          question_version_id?: string | null
          reason_key?: string | null
          status?: string
          times_missed?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          attempt_id?: string | null
          chosen_indexes?: number[]
          chosen_numeric?: number | null
          created_at?: string
          id?: string
          last_missed_at?: string
          mastered_at?: string | null
          question_id?: string
          question_version_id?: string | null
          reason_key?: string | null
          status?: string
          times_missed?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mistakes_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mistakes_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mistakes_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mistakes_reason_key_fkey"
            columns: ["reason_key"]
            isOneToOne: false
            referencedRelation: "mistake_reasons"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "mistakes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      modules_state: {
        Row: {
          category: string
          depends_on: string[]
          is_enabled: boolean
          is_switchable: boolean
          key: string
          level: string
          name: string
          required_by_packs: string[]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category: string
          depends_on?: string[]
          is_enabled?: boolean
          is_switchable?: boolean
          key: string
          level: string
          name: string
          required_by_packs?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          depends_on?: string[]
          is_enabled?: boolean
          is_switchable?: boolean
          key?: string
          level?: string
          name?: string
          required_by_packs?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "modules_state_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_sessions: {
        Row: {
          answers: Json
          chapter_id: string | null
          completed_at: string | null
          correct_count: number
          created_at: string
          difficulty: string | null
          exam_id: string | null
          feedback_mode: string
          id: string
          mode: string
          question_ids: string[]
          score: number
          status: string
          subject_id: string | null
          topic_id: string | null
          total_questions: number
          updated_at: string
          user_id: string
        }
        Insert: {
          answers?: Json
          chapter_id?: string | null
          completed_at?: string | null
          correct_count?: number
          created_at?: string
          difficulty?: string | null
          exam_id?: string | null
          feedback_mode?: string
          id?: string
          mode: string
          question_ids?: string[]
          score?: number
          status?: string
          subject_id?: string | null
          topic_id?: string | null
          total_questions?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: Json
          chapter_id?: string | null
          completed_at?: string | null
          correct_count?: number
          created_at?: string
          difficulty?: string | null
          exam_id?: string | null
          feedback_mode?: string
          id?: string
          mode?: string
          question_ids?: string[]
          score?: number
          status?: string
          subject_id?: string | null
          topic_id?: string | null
          total_questions?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_sessions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_sessions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_sessions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_sessions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        Insert: {
          avatar_path?: string | null
          created_at?: string
          daily_goal_questions?: number
          deletion_requested_at?: string | null
          deletion_scheduled_at?: string | null
          exam_date?: string | null
          full_name?: string | null
          handle?: string | null
          id: string
          language?: string
          last_handle_changed_at?: string | null
          onboarding_completed?: boolean
          role_key?: string
          status?: string
          target_category_id?: string | null
          target_exam_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          daily_goal_questions?: number
          deletion_requested_at?: string | null
          deletion_scheduled_at?: string | null
          exam_date?: string | null
          full_name?: string | null
          handle?: string | null
          id?: string
          language?: string
          last_handle_changed_at?: string | null
          onboarding_completed?: boolean
          role_key?: string
          status?: string
          target_category_id?: string | null
          target_exam_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_role_key_fkey"
            columns: ["role_key"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "profiles_target_category_fk"
            columns: ["target_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_target_exam_fk"
            columns: ["target_exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
        ]
      }
      question_answer_keys: {
        Row: {
          correct_indexes: number[]
          numeric_answer: number | null
          numeric_tolerance: number
          question_version_id: string
          updated_at: string
        }
        Insert: {
          correct_indexes?: number[]
          numeric_answer?: number | null
          numeric_tolerance?: number
          question_version_id: string
          updated_at?: string
        }
        Update: {
          correct_indexes?: number[]
          numeric_answer?: number | null
          numeric_tolerance?: number
          question_version_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_answer_keys_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: true
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_options: {
        Row: {
          id: string
          image_path: string | null
          label_en: string
          label_hi: string | null
          option_index: number
          question_version_id: string
        }
        Insert: {
          id?: string
          image_path?: string | null
          label_en: string
          label_hi?: string | null
          option_index: number
          question_version_id: string
        }
        Update: {
          id?: string
          image_path?: string | null
          label_en?: string
          label_hi?: string | null
          option_index?: number
          question_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_quality: {
        Row: {
          attempts_count: number
          correct_count: number
          observed_accuracy: number | null
          question_id: string
          report_count: number
          updated_at: string
        }
        Insert: {
          attempts_count?: number
          correct_count?: number
          observed_accuracy?: number | null
          question_id: string
          report_count?: number
          updated_at?: string
        }
        Update: {
          attempts_count?: number
          correct_count?: number
          observed_accuracy?: number | null
          question_id?: string
          report_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_quality_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          question_id: string
          reason: string
          resolved_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          question_id: string
          reason: string
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          question_id?: string
          reason?: string
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_reports_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      question_sources: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          licence: string | null
          notes: string | null
          question_id: string
          source_name: string
          source_url: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          licence?: string | null
          notes?: string | null
          question_id: string
          source_name: string
          source_url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          licence?: string | null
          notes?: string | null
          question_id?: string
          source_name?: string
          source_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "question_sources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_sources_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_tags: {
        Row: {
          question_id: string
          tag_id: string
        }
        Insert: {
          question_id: string
          tag_id: string
        }
        Update: {
          question_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_tags_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      question_versions: {
        Row: {
          created_at: string
          created_by: string | null
          difficulty: string
          id: string
          image_path: string | null
          marks: number
          negative_marks: number
          question_id: string
          question_type: string
          statements_en: string[] | null
          statements_hi: string[] | null
          stem_en: string
          stem_hi: string | null
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          difficulty?: string
          id?: string
          image_path?: string | null
          marks?: number
          negative_marks?: number
          question_id: string
          question_type?: string
          statements_en?: string[] | null
          statements_hi?: string[] | null
          stem_en: string
          stem_hi?: string | null
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          difficulty?: string
          id?: string
          image_path?: string | null
          marks?: number
          negative_marks?: number
          question_id?: string
          question_type?: string
          statements_en?: string[] | null
          statements_hi?: string[] | null
          stem_en?: string
          stem_hi?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_versions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          chapter_id: string | null
          created_at: string
          created_by: string | null
          current_version: number
          difficulty: string
          exam_id: string | null
          id: string
          is_pyq: boolean
          marks: number
          negative_marks: number
          published_at: string | null
          pyq_source: string | null
          pyq_year: number | null
          question_type: string
          review_note: string | null
          reviewed_by: string | null
          status: string
          subject_id: string | null
          subtopic_id: string | null
          topic_id: string | null
          updated_at: string
        }
        Insert: {
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          current_version?: number
          difficulty?: string
          exam_id?: string | null
          id?: string
          is_pyq?: boolean
          marks?: number
          negative_marks?: number
          published_at?: string | null
          pyq_source?: string | null
          pyq_year?: number | null
          question_type?: string
          review_note?: string | null
          reviewed_by?: string | null
          status?: string
          subject_id?: string | null
          subtopic_id?: string | null
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          current_version?: number
          difficulty?: string
          exam_id?: string | null
          id?: string
          is_pyq?: boolean
          marks?: number
          negative_marks?: number
          published_at?: string | null
          pyq_source?: string | null
          pyq_year?: number | null
          question_type?: string
          review_note?: string | null
          reviewed_by?: string | null
          status?: string
          subject_id?: string | null
          subtopic_id?: string | null
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_subtopic_id_fkey"
            columns: ["subtopic_id"]
            isOneToOne: false
            referencedRelation: "subtopics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      reserved_handles: {
        Row: {
          handle: string
          reason: string
        }
        Insert: {
          handle: string
          reason?: string
        }
        Update: {
          handle?: string
          reason?: string
        }
        Relationships: []
      }
      revision_items: {
        Row: {
          created_at: string
          due_at: string
          id: string
          question_id: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          due_at?: string
          id?: string
          question_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          due_at?: string
          id?: string
          question_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revision_items_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          permission: string
          role_key: string
        }
        Insert: {
          created_at?: string
          permission: string
          role_key: string
        }
        Update: {
          created_at?: string
          permission?: string
          role_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_role_key_fkey"
            columns: ["role_key"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["key"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string
          key: string
          name: string
        }
        Insert: {
          created_at?: string
          description: string
          key: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string
          key?: string
          name?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          description: string | null
          group_name: string
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          group_name?: string
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Update: {
          description?: string | null
          group_name?: string
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      solutions: {
        Row: {
          explanation_en: string | null
          explanation_hi: string | null
          question_version_id: string
          solution_en: string | null
          solution_hi: string | null
          updated_at: string
        }
        Insert: {
          explanation_en?: string | null
          explanation_hi?: string | null
          question_version_id: string
          solution_en?: string | null
          solution_hi?: string | null
          updated_at?: string
        }
        Update: {
          explanation_en?: string | null
          explanation_hi?: string | null
          question_version_id?: string
          solution_en?: string | null
          solution_hi?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "solutions_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: true
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      subcategories: {
        Row: {
          category_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          category_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name_en?: string
          name_hi?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subcategories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subcategories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          created_at: string
          created_by: string | null
          exam_id: string
          id: string
          is_active: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          exam_id: string
          id?: string
          is_active?: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          exam_id?: string
          id?: string
          is_active?: boolean
          key?: string
          name_en?: string
          name_hi?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subjects_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
        ]
      }
      subtopics: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order: number
          topic_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order?: number
          topic_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name_en?: string
          name_hi?: string
          sort_order?: number
          topic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subtopics_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subtopics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      test_questions: {
        Row: {
          id: string
          marks: number
          negative_marks: number
          question_id: string
          question_version_id: string
          sort_order: number
          test_id: string
          test_section_id: string
        }
        Insert: {
          id?: string
          marks?: number
          negative_marks?: number
          question_id: string
          question_version_id: string
          sort_order?: number
          test_id: string
          test_section_id: string
        }
        Update: {
          id?: string
          marks?: number
          negative_marks?: number
          question_id?: string
          question_version_id?: string
          sort_order?: number
          test_id?: string
          test_section_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_questions_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "question_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_questions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_questions_test_section_id_fkey"
            columns: ["test_section_id"]
            isOneToOne: false
            referencedRelation: "test_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      test_sections: {
        Row: {
          duration_minutes: number | null
          id: string
          marks_per_question: number
          negative_marks: number
          sort_order: number
          subject_id: string | null
          test_id: string
          title_en: string
          title_hi: string | null
        }
        Insert: {
          duration_minutes?: number | null
          id?: string
          marks_per_question?: number
          negative_marks?: number
          sort_order?: number
          subject_id?: string | null
          test_id: string
          title_en: string
          title_hi?: string | null
        }
        Update: {
          duration_minutes?: number | null
          id?: string
          marks_per_question?: number
          negative_marks?: number
          sort_order?: number
          subject_id?: string | null
          test_id?: string
          title_en?: string
          title_hi?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_sections_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sections_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          allow_section_switch: boolean
          created_at: string
          created_by: string | null
          description_en: string | null
          description_hi: string | null
          duration_minutes: number
          exam_id: string | null
          id: string
          instructions_en: string | null
          instructions_hi: string | null
          is_free: boolean
          passing_percent: number
          published_at: string | null
          reviewed_by: string | null
          sectional_timing_enabled: boolean
          status: string
          test_type: string
          title_en: string
          title_hi: string | null
          total_marks: number
          updated_at: string
          version: number
        }
        Insert: {
          allow_section_switch?: boolean
          created_at?: string
          created_by?: string | null
          description_en?: string | null
          description_hi?: string | null
          duration_minutes?: number
          exam_id?: string | null
          id?: string
          instructions_en?: string | null
          instructions_hi?: string | null
          is_free?: boolean
          passing_percent?: number
          published_at?: string | null
          reviewed_by?: string | null
          sectional_timing_enabled?: boolean
          status?: string
          test_type?: string
          title_en: string
          title_hi?: string | null
          total_marks?: number
          updated_at?: string
          version?: number
        }
        Update: {
          allow_section_switch?: boolean
          created_at?: string
          created_by?: string | null
          description_en?: string | null
          description_hi?: string | null
          duration_minutes?: number
          exam_id?: string | null
          id?: string
          instructions_en?: string | null
          instructions_hi?: string | null
          is_free?: boolean
          passing_percent?: number
          published_at?: string | null
          reviewed_by?: string | null
          sectional_timing_enabled?: boolean
          status?: string
          test_type?: string
          title_en?: string
          title_hi?: string | null
          total_marks?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "tests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_mastery: {
        Row: {
          accuracy_percent: number
          attempts_count: number
          avg_time_ms: number
          correct_count: number
          id: string
          topic_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          accuracy_percent?: number
          attempts_count?: number
          avg_time_ms?: number
          correct_count?: number
          id?: string
          topic_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accuracy_percent?: number
          attempts_count?: number
          avg_time_ms?: number
          correct_count?: number
          id?: string
          topic_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_mastery_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topic_mastery_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          chapter_id: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          chapter_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key: string
          name_en: string
          name_hi: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name_en?: string
          name_hi?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topics_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: {
        Args: { p_token_hash: string }
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_create_invitation: {
        Args: {
          p_email: string
          p_expires_hours?: number
          p_role_key: string
          p_scopes: string[]
          p_token_hash: string
        }
        Returns: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          revoked_at: string | null
          role_key: string
          scopes: string[]
          status: string
          token_hash: string
        }
        SetofOptions: {
          from: "*"
          to: "invitations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_export_content: { Args: never; Returns: Json }
      admin_install_exam_pack: {
        Args: {
          p_category: Json
          p_exams: Json
          p_pack_key: string
          p_subcategory: Json
        }
        Returns: Json
      }
      admin_manage_delegated_admin: {
        Args: { p_role_key: string; p_scopes?: string[]; p_user_id: string }
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_manage_student: {
        Args: { p_reason?: string; p_status: string; p_user_id: string }
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_publish_test: {
        Args: { p_next_status: string; p_test_id: string }
        Returns: {
          allow_section_switch: boolean
          created_at: string
          created_by: string | null
          description_en: string | null
          description_hi: string | null
          duration_minutes: number
          exam_id: string | null
          id: string
          instructions_en: string | null
          instructions_hi: string | null
          is_free: boolean
          passing_percent: number
          published_at: string | null
          reviewed_by: string | null
          sectional_timing_enabled: boolean
          status: string
          test_type: string
          title_en: string
          title_hi: string | null
          total_marks: number
          updated_at: string
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "tests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_transition_question_status: {
        Args: { p_next_status: string; p_note?: string; p_question_id: string }
        Returns: {
          chapter_id: string | null
          created_at: string
          created_by: string | null
          current_version: number
          difficulty: string
          exam_id: string | null
          id: string
          is_pyq: boolean
          marks: number
          negative_marks: number
          published_at: string | null
          pyq_source: string | null
          pyq_year: number | null
          question_type: string
          review_note: string | null
          reviewed_by: string | null
          status: string
          subject_id: string | null
          subtopic_id: string | null
          topic_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "questions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_update_exam_config: {
        Args: {
          p_allow_section_switch: boolean
          p_default_marks: number
          p_default_negative_marks: number
          p_duration_minutes: number
          p_exam_id: string
          p_navigation_mode: string
          p_passing_percent: number
          p_sectional_timing_enabled: boolean
          p_sections?: Json
        }
        Returns: {
          allow_section_switch: boolean
          created_at: string
          default_marks: number
          default_negative_marks: number
          duration_minutes: number
          exam_id: string
          id: string
          navigation_mode: string
          pack_key: string | null
          passing_percent: number
          rules: Json
          sectional_timing_enabled: boolean
          supported_question_types: string[]
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "exam_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_upsert_question: {
        Args: {
          p_chapter_id?: string
          p_correct_indexes?: number[]
          p_difficulty?: string
          p_exam_id?: string
          p_explanation_en?: string
          p_explanation_hi?: string
          p_is_pyq?: boolean
          p_marks?: number
          p_negative_marks?: number
          p_numeric_answer?: number
          p_numeric_tolerance?: number
          p_options_en?: string[]
          p_options_hi?: string[]
          p_pyq_source?: string
          p_pyq_year?: number
          p_question_id?: string
          p_question_type?: string
          p_solution_en?: string
          p_solution_hi?: string
          p_source_licence?: string
          p_source_name?: string
          p_statements_en?: string[]
          p_statements_hi?: string[]
          p_stem_en?: string
          p_stem_hi?: string
          p_subject_id?: string
          p_subtopic_id?: string
          p_topic_id?: string
        }
        Returns: string
      }
      cancel_account_deletion: {
        Args: never
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      change_user_handle: {
        Args: { p_new_handle: string }
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_onboarding: {
        Args: {
          p_daily_goal?: number
          p_exam_date?: string
          p_full_name: string
          p_handle: string
          p_language?: string
          p_target_category_id: string
          p_target_exam_id: string
        }
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_practice_session: {
        Args: { p_session_id: string }
        Returns: Json
      }
      finalize_attempt: {
        Args: { p_attempt_id: string; p_idempotency_key?: string }
        Returns: {
          accuracy_percent: number
          attempt_id: string
          correct_count: number
          created_at: string
          id: string
          max_score: number
          negative_marks_total: number
          passed: boolean
          score: number
          section_breakdown: Json
          test_id: string | null
          time_taken_seconds: number
          topic_breakdown: Json
          total_questions: number
          unattempted_count: number
          user_id: string
          wrong_count: number
        }
        SetofOptions: {
          from: "*"
          to: "attempt_results"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_admin_dashboard_summary: { Args: never; Returns: Json }
      get_attempt_result: {
        Args: { p_attempt_id: string }
        Returns: {
          accuracy_percent: number
          attempt_id: string
          correct_count: number
          created_at: string
          id: string
          max_score: number
          negative_marks_total: number
          passed: boolean
          score: number
          section_breakdown: Json
          test_id: string | null
          time_taken_seconds: number
          topic_breakdown: Json
          total_questions: number
          unattempted_count: number
          user_id: string
          wrong_count: number
        }
        SetofOptions: {
          from: "*"
          to: "attempt_results"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_attempt_solutions: { Args: { p_attempt_id: string }; Returns: Json }
      get_student_analytics: { Args: never; Returns: Json }
      has_admin_scope: { Args: { req_scope: string }; Returns: boolean }
      is_active_user: { Args: never; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      request_account_deletion: {
        Args: never
        Returns: {
          avatar_path: string | null
          created_at: string
          daily_goal_questions: number
          deletion_requested_at: string | null
          deletion_scheduled_at: string | null
          exam_date: string | null
          full_name: string | null
          handle: string | null
          id: string
          language: string
          last_handle_changed_at: string | null
          onboarding_completed: boolean
          role_key: string
          status: string
          target_category_id: string | null
          target_exam_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      require_module: { Args: { module_key: string }; Returns: undefined }
      save_answer: {
        Args: {
          p_answer_version?: number
          p_attempt_id: string
          p_is_marked?: boolean
          p_is_visited?: boolean
          p_numeric_answer?: number
          p_question_id: string
          p_selected_indexes?: number[]
          p_time_spent_ms?: number
        }
        Returns: Json
      }
      start_attempt: {
        Args: { p_idempotency_key?: string; p_test_id: string }
        Returns: Json
      }
      start_practice_session: {
        Args: {
          p_chapter_id?: string
          p_difficulty?: string
          p_exam_id?: string
          p_feedback_mode?: string
          p_limit?: number
          p_mode: string
          p_subject_id?: string
          p_topic_id?: string
        }
        Returns: Json
      }
      submit_practice_answer: {
        Args: {
          p_numeric_answer?: number
          p_question_id: string
          p_selected_indexes?: number[]
          p_session_id: string
        }
        Returns: Json
      }
      toggle_bookmark: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: Json
      }
      toggle_module_state: {
        Args: { p_enable_deps?: boolean; p_enabled: boolean; p_key: string }
        Returns: {
          category: string
          depends_on: string[]
          is_enabled: boolean
          is_switchable: boolean
          key: string
          level: string
          name: string
          required_by_packs: string[]
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "modules_state"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_mistake_state: {
        Args: { p_mistake_id: string; p_reason_key?: string; p_status?: string }
        Returns: {
          attempt_id: string | null
          chosen_indexes: number[]
          chosen_numeric: number | null
          created_at: string
          id: string
          last_missed_at: string
          mastered_at: string | null
          question_id: string
          question_version_id: string | null
          reason_key: string | null
          status: string
          times_missed: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "mistakes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      write_audit: {
        Args: {
          p_action: string
          p_metadata?: Json
          p_source?: string
          p_target_id?: string
          p_target_type?: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
