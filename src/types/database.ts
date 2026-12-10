// Generated from the Supabase schema (MCP generate_typescript_types). Regenerate after each migration.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      checklist_items: {
        Row: {
          archived_at: string | null
          created_at: string
          done: boolean
          id: string
          sort_order: number
          task_id: string
          text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          done?: boolean
          id?: string
          sort_order?: number
          task_id: string
          text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          done?: boolean
          id?: string
          sort_order?: number
          task_id?: string
          text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_task_fk"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      inbox_items: {
        Row: {
          archived_at: string | null
          created_at: string
          file_url: string | null
          id: string
          parse_confidence: number | null
          parsed_json: Json | null
          raw_content: string | null
          source: string
          status: string
          task_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          parse_confidence?: number | null
          parsed_json?: Json | null
          raw_content?: string | null
          source: string
          status?: string
          task_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          file_url?: string | null
          id?: string
          parse_confidence?: number | null
          parsed_json?: Json | null
          raw_content?: string | null
          source?: string
          status?: string
          task_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbox_items_task_fk"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      missions: {
        Row: {
          archived_at: string | null
          created_at: string
          done_definition: string | null
          id: string
          kill_criteria: string | null
          next_task_id: string | null
          notion_id: string | null
          objective: string | null
          status: string
          target_date: string | null
          title: string
          updated_at: string
          user_id: string
          world_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          done_definition?: string | null
          id?: string
          kill_criteria?: string | null
          next_task_id?: string | null
          notion_id?: string | null
          objective?: string | null
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          user_id?: string
          world_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          done_definition?: string | null
          id?: string
          kill_criteria?: string | null
          next_task_id?: string | null
          notion_id?: string | null
          objective?: string | null
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          world_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "missions_next_task_fk"
            columns: ["next_task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "missions_world_fk"
            columns: ["world_id", "user_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notes: {
        Row: {
          archived_at: string | null
          body: NonNullable<Json>
          created_at: string
          id: string
          kind: string
          mission_id: string | null
          notion_id: string | null
          title: string
          updated_at: string
          user_id: string
          world_id: string | null
        }
        Insert: {
          archived_at?: string | null
          body?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          mission_id?: string | null
          notion_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          world_id?: string | null
        }
        Update: {
          archived_at?: string | null
          body?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          mission_id?: string | null
          notion_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          world_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notes_mission_fk"
            columns: ["mission_id", "user_id"]
            isOneToOne: false
            referencedRelation: "missions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "notes_world_fk"
            columns: ["world_id", "user_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notification_rules: {
        Row: {
          archived_at: string | null
          channels: string[]
          created_at: string
          escalation: Json | null
          id: string
          kind: string
          lead_times: string[]
          quiet_hours: Json | null
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          channels?: string[]
          created_at?: string
          escalation?: Json | null
          id?: string
          kind: string
          lead_times?: string[]
          quiet_hours?: Json | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          channels?: string[]
          created_at?: string
          escalation?: Json | null
          id?: string
          kind?: string
          lead_times?: string[]
          quiet_hours?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          acted_at: string | null
          action: string | null
          archived_at: string | null
          body: string | null
          channel: string
          created_at: string
          dedupe_key: string
          entity_ref: Json | null
          error: string | null
          id: string
          is_critical: boolean
          kind: string
          reminder_id: string | null
          sent_at: string | null
          status: string
          task_id: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          acted_at?: string | null
          action?: string | null
          archived_at?: string | null
          body?: string | null
          channel: string
          created_at?: string
          dedupe_key: string
          entity_ref?: Json | null
          error?: string | null
          id?: string
          is_critical?: boolean
          kind: string
          reminder_id?: string | null
          sent_at?: string | null
          status?: string
          task_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          acted_at?: string | null
          action?: string | null
          archived_at?: string | null
          body?: string | null
          channel?: string
          created_at?: string
          dedupe_key?: string
          entity_ref?: Json | null
          error?: string | null
          id?: string
          is_critical?: boolean
          kind?: string
          reminder_id?: string | null
          sent_at?: string | null
          status?: string
          task_id?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_reminder_fk"
            columns: ["reminder_id", "user_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "notifications_task_fk"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          archived_at: string | null
          auth: string
          created_at: string
          endpoint: string
          failure_count: number
          id: string
          last_success_at: string | null
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          auth: string
          created_at?: string
          endpoint: string
          failure_count?: number
          id?: string
          last_success_at?: string | null
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          auth?: string
          created_at?: string
          endpoint?: string
          failure_count?: number
          id?: string
          last_success_at?: string | null
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          archived_at: string | null
          attempt: number
          claimed_at: string | null
          created_at: string
          fire_at: string
          id: string
          kind: string
          sent_at: string | null
          status: string
          task_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          attempt?: number
          claimed_at?: string | null
          created_at?: string
          fire_at: string
          id?: string
          kind?: string
          sent_at?: string | null
          status?: string
          task_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          attempt?: number
          claimed_at?: string | null
          created_at?: string
          fire_at?: string
          id?: string
          kind?: string
          sent_at?: string | null
          status?: string
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_task_fk"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      routines: {
        Row: {
          anchor: string
          archived_at: string | null
          bonus_days: number[]
          created_at: string
          id: string
          interval_days: number | null
          interval_miles: number | null
          last_done_at: string | null
          last_scored_week: string | null
          main_days: number[] | null
          next_due_at: string | null
          remind_time: string | null
          rrule: string | null
          rule_type: string
          stability_score: number
          template: NonNullable<Json>
          title: string
          updated_at: string
          user_id: string
          weekly_max: number | null
          weekly_min: number | null
          world_id: string | null
        }
        Insert: {
          anchor?: string
          archived_at?: string | null
          bonus_days?: number[]
          created_at?: string
          id?: string
          interval_days?: number | null
          interval_miles?: number | null
          last_done_at?: string | null
          last_scored_week?: string | null
          main_days?: number[] | null
          next_due_at?: string | null
          remind_time?: string | null
          rrule?: string | null
          rule_type: string
          stability_score?: number
          template?: NonNullable<Json>
          title: string
          updated_at?: string
          user_id?: string
          weekly_max?: number | null
          weekly_min?: number | null
          world_id?: string | null
        }
        Update: {
          anchor?: string
          archived_at?: string | null
          bonus_days?: number[]
          created_at?: string
          id?: string
          interval_days?: number | null
          interval_miles?: number | null
          last_done_at?: string | null
          last_scored_week?: string | null
          main_days?: number[] | null
          next_due_at?: string | null
          remind_time?: string | null
          rrule?: string | null
          rule_type?: string
          stability_score?: number
          template?: NonNullable<Json>
          title?: string
          updated_at?: string
          user_id?: string
          weekly_max?: number | null
          weekly_min?: number | null
          world_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "routines_world_fk"
            columns: ["world_id", "user_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      settings: {
        Row: {
          ai_monthly_cap_usd: number
          all_day_reminder_time: string
          archived_at: string | null
          briefing_time: string
          created_at: string
          game_layer_on: boolean
          id: string
          plan_built: string
          push_daily_cap: number
          quiet_hours: NonNullable<Json>
          telegram_chat_id: number | null
          telegram_link_code: string | null
          theme_variant: string
          timezone: string
          updated_at: string
          user_id: string
          wake_time: string
        }
        Insert: {
          ai_monthly_cap_usd?: number
          all_day_reminder_time?: string
          archived_at?: string | null
          briefing_time?: string
          created_at?: string
          game_layer_on?: boolean
          id?: string
          plan_built?: string
          push_daily_cap?: number
          quiet_hours?: NonNullable<Json>
          telegram_chat_id?: number | null
          telegram_link_code?: string | null
          theme_variant?: string
          timezone?: string
          updated_at?: string
          user_id?: string
          wake_time?: string
        }
        Update: {
          ai_monthly_cap_usd?: number
          all_day_reminder_time?: string
          archived_at?: string | null
          briefing_time?: string
          created_at?: string
          game_layer_on?: boolean
          id?: string
          plan_built?: string
          push_daily_cap?: number
          quiet_hours?: NonNullable<Json>
          telegram_chat_id?: number | null
          telegram_link_code?: string | null
          theme_variant?: string
          timezone?: string
          updated_at?: string
          user_id?: string
          wake_time?: string
        }
        Relationships: []
      }
      task_links: {
        Row: {
          archived_at: string | null
          blocks_task_id: string
          created_at: string
          id: string
          task_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          blocks_task_id: string
          created_at?: string
          id?: string
          task_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          blocks_task_id?: string
          created_at?: string
          id?: string
          task_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_links_blocks_fk"
            columns: ["blocks_task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "task_links_task_fk"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tasks: {
        Row: {
          agent_eligible: boolean
          archived_at: string | null
          completed_at: string | null
          context: string | null
          created_at: string
          day_role: string | null
          due_all_day: boolean
          due_at: string | null
          duration_min: number | null
          energy: string | null
          id: string
          is_critical: boolean
          kind: string
          location: string | null
          miss_cost: string
          mission_id: string | null
          notes: string | null
          notion_id: string | null
          occurs_on: string | null
          priority: string
          routine_id: string | null
          scheduled_start: string | null
          snoozed_until: string | null
          source_inbox_id: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
          world_id: string | null
        }
        Insert: {
          agent_eligible?: boolean
          archived_at?: string | null
          completed_at?: string | null
          context?: string | null
          created_at?: string
          day_role?: string | null
          due_all_day?: boolean
          due_at?: string | null
          duration_min?: number | null
          energy?: string | null
          id?: string
          is_critical?: boolean
          kind?: string
          location?: string | null
          miss_cost?: string
          mission_id?: string | null
          notes?: string | null
          notion_id?: string | null
          occurs_on?: string | null
          priority?: string
          routine_id?: string | null
          scheduled_start?: string | null
          snoozed_until?: string | null
          source_inbox_id?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id?: string
          world_id?: string | null
        }
        Update: {
          agent_eligible?: boolean
          archived_at?: string | null
          completed_at?: string | null
          context?: string | null
          created_at?: string
          day_role?: string | null
          due_all_day?: boolean
          due_at?: string | null
          duration_min?: number | null
          energy?: string | null
          id?: string
          is_critical?: boolean
          kind?: string
          location?: string | null
          miss_cost?: string
          mission_id?: string | null
          notes?: string | null
          notion_id?: string | null
          occurs_on?: string | null
          priority?: string
          routine_id?: string | null
          scheduled_start?: string | null
          snoozed_until?: string | null
          source_inbox_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
          world_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_inbox_fk"
            columns: ["source_inbox_id", "user_id"]
            isOneToOne: false
            referencedRelation: "inbox_items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tasks_mission_fk"
            columns: ["mission_id", "user_id"]
            isOneToOne: false
            referencedRelation: "missions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tasks_routine_fk"
            columns: ["routine_id", "user_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tasks_world_fk"
            columns: ["world_id", "user_id"]
            isOneToOne: false
            referencedRelation: "worlds"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      worlds: {
        Row: {
          archived_at: string | null
          color_token: string
          created_at: string
          icon: string
          id: string
          last_touched_at: string
          name: string
          neglect_days: number
          slug: string
          sort_order: number
          tier: string
          updated_at: string
          user_id: string
          weekly_hours_budget: number | null
        }
        Insert: {
          archived_at?: string | null
          color_token?: string
          created_at?: string
          icon?: string
          id?: string
          last_touched_at?: string
          name: string
          neglect_days?: number
          slug: string
          sort_order?: number
          tier?: string
          updated_at?: string
          user_id?: string
          weekly_hours_budget?: number | null
        }
        Update: {
          archived_at?: string | null
          color_token?: string
          created_at?: string
          icon?: string
          id?: string
          last_touched_at?: string
          name?: string
          neglect_days?: number
          slug?: string
          sort_order?: number
          tier?: string
          updated_at?: string
          user_id?: string
          weekly_hours_budget?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      v_missions_flagged: {
        Row: {
          archived_at: string | null
          created_at: string | null
          done_definition: string | null
          id: string | null
          kill_criteria: string | null
          next_task_id: string | null
          notion_id: string | null
          objective: string | null
          status: string | null
          target_date: string | null
          title: string | null
          updated_at: string | null
          user_id: string | null
          world_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      claim_due_reminders: {
        Args: { p_limit?: number }
        Returns: Database["public"]["Tables"]["reminders"]["Row"][]
      }
      complete_task: {
        Args: { p_next_due?: string; p_task_id: string }
        Returns: string
      }
      is_mfa_verified: { Args: Record<PropertyKey, never>; Returns: boolean }
      seed_default_notification_rules: { Args: { p_user_id: string }; Returns: undefined }
      seed_default_worlds: { Args: { p_user_id: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never

export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T] extends { Insert: infer I } ? I : never

export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T] extends { Update: infer U } ? U : never
