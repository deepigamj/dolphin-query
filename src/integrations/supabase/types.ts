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
      practice_attempts: {
        Row: {
          created_at: string
          duration_ms: number
          id: string
          is_correct: boolean
          problem_id: string
          row_count: number
          submitted_sql: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number
          id?: string
          is_correct?: boolean
          problem_id: string
          row_count?: number
          submitted_sql: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          id?: string
          is_correct?: boolean
          problem_id?: string
          row_count?: number
          submitted_sql?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_attempts_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "practice_problems"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_problems: {
        Row: {
          created_at: string
          difficulty: string
          hint: string
          id: string
          number: number
          pro_tip: string
          question: string
          solution_sql: string
          tables: string[]
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty: string
          hint: string
          id?: string
          number: number
          pro_tip: string
          question: string
          solution_sql: string
          tables?: string[]
          topic: string
        }
        Update: {
          created_at?: string
          difficulty?: string
          hint?: string
          id?: string
          number?: number
          pro_tip?: string
          question?: string
          solution_sql?: string
          tables?: string[]
          topic?: string
        }
        Relationships: []
      }
      query_history: {
        Row: {
          created_at: string
          database_name: string
          duration_ms: number
          error: string | null
          id: string
          is_correct: boolean | null
          problem_number: number | null
          prompt: string
          result_columns: NonNullable<Json>
          result_rows: NonNullable<Json>
          row_count: number
          source: string
          sql: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          database_name?: string
          duration_ms?: number
          error?: string | null
          id?: string
          is_correct?: boolean | null
          problem_number?: number | null
          prompt: string
          result_columns?: NonNullable<Json>
          result_rows?: NonNullable<Json>
          row_count?: number
          source?: string
          sql: string
          status?: string
        }
        Update: {
          created_at?: string
          database_name?: string
          duration_ms?: number
          error?: string | null
          id?: string
          is_correct?: boolean | null
          problem_number?: number | null
          prompt?: string
          result_columns?: NonNullable<Json>
          result_rows?: NonNullable<Json>
          row_count?: number
          source?: string
          sql?: string
          status?: string
        }
        Relationships: []
      }
      saved_designs: {
        Row: {
          created_at: string
          database_name: string
          design: NonNullable<Json>
          dialect: string
          id: string
          schema_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          database_name: string
          design: NonNullable<Json>
          dialect: string
          id?: string
          schema_name: string
        }
        Update: {
          created_at?: string
          database_name?: string
          design?: NonNullable<Json>
          dialect?: string
          id?: string
          schema_name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_design_schema: {
        Args: { p_base: string; p_tables: Json }
        Returns: string
      }
      exec_demo_readonly: { Args: { query_text: string }; Returns: Json }
      exec_readonly_in: {
        Args: { p_schema: string; query_text: string }
        Returns: Json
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
