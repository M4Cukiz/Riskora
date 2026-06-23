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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      clients: {
        Row: {
          consultant_id: string
          contact_email: string | null
          contact_name: string | null
          country: string | null
          created_at: string
          id: string
          industry: string | null
          logo_url: string | null
          name: string
          notes: string | null
          size: string | null
          updated_at: string
          service_scenario: string | null
          assigned_consultant_id: string | null
        }
        Insert: {
          consultant_id: string
          contact_email?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          logo_url?: string | null
          name: string
          notes?: string | null
          size?: string | null
          updated_at?: string
        }
        Update: {
          consultant_id?: string
          contact_email?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          logo_url?: string | null
          name?: string
          notes?: string | null
          size?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      admin_announcements: {
        Row: {
          id: string
          admin_id: string | null
          admin_email: string | null
          title: string
          message: string
          type: string
          target_role: string | null
          created_at: string
          expires_at: string | null
        }
        Insert: {
          id?: string
          admin_id?: string | null
          admin_email?: string | null
          title: string
          message: string
          type?: string
          target_role?: string | null
          created_at?: string
          expires_at?: string | null
        }
        Update: {
          id?: string
          admin_id?: string | null
          admin_email?: string | null
          title?: string
          message?: string
          type?: string
          target_role?: string | null
          created_at?: string
          expires_at?: string | null
        }
        Relationships: []
      }
      client_requests: {
        Row: {
          id: string
          organization_name: string
          contact_name: string
          contact_email: string
          service_type: string
          estimated_suppliers: number | null
          additional_notes: string | null
          status: string
          selected_tier: string | null
          requested_evaluations: number | null
          tracking_token: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_name: string
          contact_name: string
          contact_email: string
          service_type: string
          estimated_suppliers?: number | null
          additional_notes?: string | null
          status?: string
          selected_tier?: string | null
          requested_evaluations?: number | null
          tracking_token?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_name?: string
          contact_name?: string
          contact_email?: string
          service_type?: string
          estimated_suppliers?: number | null
          additional_notes?: string | null
          status?: string
          selected_tier?: string | null
          requested_evaluations?: number | null
          tracking_token?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      activity_logs: {
        Row: {
          id: string
          user_id: string | null
          user_email: string | null
          action: string
          entity_type: string | null
          entity_id: string | null
          entity_name: string | null
          details: Json | null
          ip_address: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          user_email?: string | null
          action: string
          entity_type?: string | null
          entity_id?: string | null
          entity_name?: string | null
          details?: Json | null
          ip_address?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          user_email?: string | null
          action?: string
          entity_type?: string | null
          entity_id?: string | null
          entity_name?: string | null
          details?: Json | null
          ip_address?: string | null
          created_at?: string
        }
        Relationships: []
      }

      admin_audit_logs: {
        Row: {
          id: string
          admin_id: string | null
          action: string
          entity_type: string | null
          entity_id: string | null
          old_values: Json | null
          new_values: Json | null
          ip_address: string | null
          user_agent: string | null
          created_at: string
        }
        Insert: {
          id?: string
          admin_id?: string | null
          action: string
          entity_type?: string | null
          entity_id?: string | null
          old_values?: Json | null
          new_values?: Json | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          admin_id?: string | null
          action?: string
          entity_type?: string | null
          entity_id?: string | null
          old_values?: Json | null
          new_values?: Json | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Relationships: []
      }
      adverse_media: {
        Row: {
          id: string
          entity_id: string
          entity_type: string
          entity_name: string
          source_url: string | null
          headline: string
          content: string | null
          severity: string | null
          published_at: string | null
          detected_at: string
          resolved: boolean | null
          created_at: string
        }
        Insert: {
          id?: string
          entity_id: string
          entity_type: string
          entity_name: string
          source_url?: string | null
          headline: string
          content?: string | null
          severity?: string | null
          published_at?: string | null
          detected_at?: string
          resolved?: boolean | null
          created_at?: string
        }
        Update: {
          id?: string
          entity_id?: string
          entity_type?: string
          entity_name?: string
          source_url?: string | null
          headline?: string
          content?: string | null
          severity?: string | null
          published_at?: string | null
          detected_at?: string
          resolved?: boolean | null
          created_at?: string
        }
        Relationships: []
      }
      sanctions_watchlist: {
        Row: {
          id: string
          source: string
          list_type: string
          name: string
          name_normalized: string
          country: string | null
          entity_type: string | null
          program: string | null
          raw_id: string | null
          metadata: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          source: string
          list_type: string
          name: string
          name_normalized: string
          country?: string | null
          entity_type?: string | null
          program?: string | null
          raw_id?: string | null
          metadata?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          source?: string
          list_type?: string
          name?: string
          name_normalized?: string
          country?: string | null
          entity_type?: string | null
          program?: string | null
          raw_id?: string | null
          metadata?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      screening_results: {
        Row: {
          id: string
          entity_id: string
          entity_type: string
          entity_name: string
          screened_by: string | null
          screening_date: string
          match_found: boolean
          risk_level: string | null
          matches: Json | null
          false_positive: boolean | null
          reviewed: boolean | null
          reviewed_by: string | null
          reviewed_at: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          entity_id: string
          entity_type: string
          entity_name: string
          screened_by?: string | null
          screening_date?: string
          match_found?: boolean
          risk_level?: string | null
          matches?: Json | null
          false_positive?: boolean | null
          reviewed?: boolean | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          entity_id?: string
          entity_type?: string
          entity_name?: string
          screened_by?: string | null
          screening_date?: string
          match_found?: boolean
          risk_level?: string | null
          matches?: Json | null
          false_positive?: boolean | null
          reviewed?: boolean | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      supplier_intelligence_cache: {
        Row: {
          id: string
          company_name: string
          company_name_normalized: string
          website: string | null
          linkedin_url: string | null
          description: string | null
          founded: string | null
          headquarters: string | null
          employees: string | null
          industry: string | null
          country: string | null
          crawl_results: Json | null
          source: string | null
          confidence_score: number | null
          search_count: number | null
          last_searched_at: string | null
          last_searched_by: string | null
          created_at: string | null
          updated_at: string | null
          expires_at: string | null
          is_it_supplier: boolean | null
        }
        Insert: {
          id?: string
          company_name: string
          company_name_normalized: string
          website?: string | null
          linkedin_url?: string | null
          description?: string | null
          founded?: string | null
          headquarters?: string | null
          employees?: string | null
          industry?: string | null
          country?: string | null
          crawl_results?: Json | null
          source?: string | null
          confidence_score?: number | null
          search_count?: number | null
          last_searched_at?: string | null
          last_searched_by?: string | null
          created_at?: string | null
          updated_at?: string | null
          expires_at?: string | null
          is_it_supplier?: boolean | null
        }
        Update: {
          id?: string
          company_name?: string
          company_name_normalized?: string
          website?: string | null
          linkedin_url?: string | null
          description?: string | null
          founded?: string | null
          headquarters?: string | null
          employees?: string | null
          industry?: string | null
          country?: string | null
          crawl_results?: Json | null
          source?: string | null
          confidence_score?: number | null
          search_count?: number | null
          last_searched_at?: string | null
          last_searched_by?: string | null
          created_at?: string | null
          updated_at?: string | null
          expires_at?: string | null
          is_it_supplier?: boolean | null
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          id: string
          user_id: string
          smtp_host: string | null
          smtp_port: number | null
          smtp_username: string | null
          smtp_password: string | null
          smtp_from_email: string | null
          smtp_secure: boolean | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          smtp_host?: string | null
          smtp_port?: number | null
          smtp_username?: string | null
          smtp_password?: string | null
          smtp_from_email?: string | null
          smtp_secure?: boolean | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          smtp_host?: string | null
          smtp_port?: number | null
          smtp_username?: string | null
          smtp_password?: string | null
          smtp_from_email?: string | null
          smtp_secure?: boolean | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      evaluations: {
        Row: {
          business_criticality: string | null
          created_at: string
          criticality_level:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          data_access_level: string | null
          dependency_level: string | null
          has_recent_questionnaire: boolean | null
          id: string
          is_it_service: boolean | null
          is_similar_service: boolean | null
          notes: string | null
          recommendations: string[] | null
          status: Database["public"]["Enums"]["evaluation_status"]
          subcontractor_visibility: string | null
          supplier_name: string
          supplier_type: Database["public"]["Enums"]["supplier_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          business_criticality?: string | null
          created_at?: string
          criticality_level?:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          data_access_level?: string | null
          dependency_level?: string | null
          has_recent_questionnaire?: boolean | null
          id?: string
          is_it_service?: boolean | null
          is_similar_service?: boolean | null
          notes?: string | null
          recommendations?: string[] | null
          status?: Database["public"]["Enums"]["evaluation_status"]
          subcontractor_visibility?: string | null
          supplier_name: string
          supplier_type: Database["public"]["Enums"]["supplier_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          business_criticality?: string | null
          created_at?: string
          criticality_level?:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          data_access_level?: string | null
          dependency_level?: string | null
          has_recent_questionnaire?: boolean | null
          id?: string
          is_it_service?: boolean | null
          is_similar_service?: boolean | null
          notes?: string | null
          recommendations?: string[] | null
          status?: Database["public"]["Enums"]["evaluation_status"]
          subcontractor_visibility?: string | null
          supplier_name?: string
          supplier_type?: Database["public"]["Enums"]["supplier_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      questionnaire_responses: {
        Row: {
          assessment_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          questionnaire_type: string
          responses: Json
          status: string | null
          submitted_at: string | null
          submitted_by: string | null
          supplier_id: string
          token: string | null
          updated_at: string
          // Extended columns added by migration 20260225120000
          supplier_sector: string | null
          supplier_scenario: string | null
          service_type: string | null
          tprm_evaluation_id: string | null
        }
        Insert: {
          assessment_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          questionnaire_type: string
          responses: Json
          status?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id: string
          token?: string | null
          updated_at?: string
          supplier_sector?: string | null
          supplier_scenario?: string | null
          service_type?: string | null
          tprm_evaluation_id?: string | null
        }
        Update: {
          assessment_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          questionnaire_type?: string
          responses?: Json
          status?: string | null
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string
          token?: string | null
          updated_at?: string
          supplier_sector?: string | null
          supplier_scenario?: string | null
          service_type?: string | null
          tprm_evaluation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questionnaire_responses_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "supplier_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questionnaire_responses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      tprm_evaluations: {
        Row: {
          id: string
          supplier_id: string
          client_id: string
          evaluator_id: string
          current_step: string
          evaluation_data: Json
          status: string
          overall_score: number | null
          criticality_level: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          supplier_id: string
          client_id: string
          evaluator_id: string
          current_step?: string
          evaluation_data?: Json
          status?: string
          overall_score?: number | null
          criticality_level?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          supplier_id?: string
          client_id?: string
          evaluator_id?: string
          current_step?: string
          evaluation_data?: Json
          status?: string
          overall_score?: number | null
          criticality_level?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tprm_evaluations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tprm_evaluations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      rejected_suppliers: {
        Row: {
          assessment_summary: Json | null
          client_id: string
          created_at: string
          criticality_level:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          id: string
          rejected_at: string
          rejected_by: string | null
          rejection_reason: string | null
          supplier_name: string
        }
        Insert: {
          assessment_summary?: Json | null
          client_id: string
          created_at?: string
          criticality_level?:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          id?: string
          rejected_at?: string
          rejected_by?: string | null
          rejection_reason?: string | null
          supplier_name: string
        }
        Update: {
          assessment_summary?: Json | null
          client_id?: string
          created_at?: string
          criticality_level?:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          id?: string
          rejected_at?: string
          rejected_by?: string | null
          rejection_reason?: string | null
          supplier_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejected_suppliers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_assessments: {
        Row: {
          access_management_score: number | null
          approved_at: string | null
          approved_by: string | null
          assessed_at: string | null
          assessed_by: string | null
          assessment_type: string
          attack_surface_score: number | null
          business_criticality: string | null
          compliance_score: number | null
          confidentiality_score: number | null
          continuity_score: number | null
          created_at: string
          criticality_level:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          delivery_score: number | null
          dependency_level: string | null
          encryption_score: number | null
          expertise_score: number | null
          has_critical_system_access: boolean | null
          has_iso27001: boolean | null
          has_sensitive_data_access: boolean | null
          has_soc2: boolean | null
          id: string
          insurance_score: number | null
          overall_score: number | null
          quality_score: number | null
          recommendations: string[] | null
          reference_score: number | null
          security_policy_score: number | null
          status: Database["public"]["Enums"]["evaluation_status"] | null
          subcontractor_visibility: string | null
          supplier_id: string
          threat_intel_score: number | null
          updated_at: string
          vulnerability_management_score: number | null
        }
        Insert: {
          access_management_score?: number | null
          approved_at?: string | null
          approved_by?: string | null
          assessed_at?: string | null
          assessed_by?: string | null
          assessment_type: string
          attack_surface_score?: number | null
          business_criticality?: string | null
          compliance_score?: number | null
          confidentiality_score?: number | null
          continuity_score?: number | null
          created_at?: string
          criticality_level?:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          delivery_score?: number | null
          dependency_level?: string | null
          encryption_score?: number | null
          expertise_score?: number | null
          has_critical_system_access?: boolean | null
          has_iso27001?: boolean | null
          has_sensitive_data_access?: boolean | null
          has_soc2?: boolean | null
          id?: string
          insurance_score?: number | null
          overall_score?: number | null
          quality_score?: number | null
          recommendations?: string[] | null
          reference_score?: number | null
          security_policy_score?: number | null
          status?: Database["public"]["Enums"]["evaluation_status"] | null
          subcontractor_visibility?: string | null
          supplier_id: string
          threat_intel_score?: number | null
          updated_at?: string
          vulnerability_management_score?: number | null
        }
        Update: {
          access_management_score?: number | null
          approved_at?: string | null
          approved_by?: string | null
          assessed_at?: string | null
          assessed_by?: string | null
          assessment_type?: string
          attack_surface_score?: number | null
          business_criticality?: string | null
          compliance_score?: number | null
          confidentiality_score?: number | null
          continuity_score?: number | null
          created_at?: string
          criticality_level?:
          | Database["public"]["Enums"]["criticality_level"]
          | null
          delivery_score?: number | null
          dependency_level?: string | null
          encryption_score?: number | null
          expertise_score?: number | null
          has_critical_system_access?: boolean | null
          has_iso27001?: boolean | null
          has_sensitive_data_access?: boolean | null
          has_soc2?: boolean | null
          id?: string
          insurance_score?: number | null
          overall_score?: number | null
          quality_score?: number | null
          recommendations?: string[] | null
          reference_score?: number | null
          security_policy_score?: number | null
          status?: Database["public"]["Enums"]["evaluation_status"] | null
          subcontractor_visibility?: string | null
          supplier_id?: string
          threat_intel_score?: number | null
          updated_at?: string
          vulnerability_management_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_assessments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_intelligence: {
        Row: {
          collected_at: string
          confidence_score: number | null
          content: string | null
          data_type: string
          expires_at: string | null
          id: string
          metadata: Json | null
          source: string
          supplier_id: string
          title: string | null
        }
        Insert: {
          collected_at?: string
          confidence_score?: number | null
          content?: string | null
          data_type: string
          expires_at?: string | null
          id?: string
          metadata?: Json | null
          source: string
          supplier_id: string
          title?: string | null
        }
        Update: {
          collected_at?: string
          confidence_score?: number | null
          content?: string | null
          data_type?: string
          expires_at?: string | null
          id?: string
          metadata?: Json | null
          source?: string
          supplier_id?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_intelligence_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          client_id: string
          contact_email: string | null
          contact_name: string | null
          country: string | null
          created_at: string
          id: string
          industry: string | null
          is_it_supplier: boolean | null
          last_questionnaire_date: string | null
          linkedin_url: string | null
          name: string
          non_it_category: string | null
          notes: string | null
          size: string | null
          status: string | null
          supplier_type: Database["public"]["Enums"]["supplier_type"]
          updated_at: string
          website: string | null
        }
        Insert: {
          client_id: string
          contact_email?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          is_it_supplier?: boolean | null
          last_questionnaire_date?: string | null
          linkedin_url?: string | null
          name: string
          non_it_category?: string | null
          notes?: string | null
          size?: string | null
          status?: string | null
          supplier_type?: Database["public"]["Enums"]["supplier_type"]
          updated_at?: string
          website?: string | null
        }
        Update: {
          client_id?: string
          contact_email?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          is_it_supplier?: boolean | null
          last_questionnaire_date?: string | null
          linkedin_url?: string | null
          name?: string
          non_it_category?: string | null
          notes?: string | null
          size?: string | null
          status?: string | null
          supplier_type?: Database["public"]["Enums"]["supplier_type"]
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          id: string
          user_id: string | null
          user_email: string | null
          subject: string
          category: string
          priority: string
          description: string
          status: string
          admin_response: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          user_email?: string | null
          subject: string
          category: string
          priority?: string
          description: string
          status?: string
          admin_response?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          user_email?: string | null
          subject?: string
          category?: string
          priority?: string
          description?: string
          status?: string
          admin_response?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          id: string
          user_id: string
          title: string
          message: string
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          message: string
          is_read?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          message?: string
          is_read?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      user_owns_client: { Args: { _client_id: string }; Returns: boolean }
      user_owns_supplier: { Args: { _supplier_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "consultant" | "client"
      criticality_level: "very_high" | "high" | "medium" | "low"
      evaluation_status:
      | "in_progress"
      | "completed"
      | "pending_questionnaire"
      | "approved"
      | "rejected"
      | "escalated"
      supplier_type: "new" | "existing" | "referenced"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
    DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
  : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
  : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
  : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
  : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
  ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
  : never = never,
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
      app_role: ["admin", "consultant", "client"],
      criticality_level: ["very_high", "high", "medium", "low"],
      evaluation_status: [
        "in_progress",
        "completed",
        "pending_questionnaire",
        "approved",
        "rejected",
        "escalated",
      ],
      supplier_type: ["new", "existing", "referenced"],
    },
  },
} as const
