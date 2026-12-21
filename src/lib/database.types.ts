export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      attendance_breakdowns: {
        Row: {
          attendance_id: string;
          created_at: string;
          end_at: string;
          id: string;
          kind: Database["public"]["Enums"]["breakdown_kind"];
          start_at: string;
        };
        ComputedFields: never;
        Insert: {
          attendance_id: string;
          created_at?: string;
          end_at: string;
          id?: string;
          kind: Database["public"]["Enums"]["breakdown_kind"];
          start_at: string;
        };
        Update: {
          attendance_id?: string;
          created_at?: string;
          end_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["breakdown_kind"];
          start_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_breakdowns_attendance_id_fkey";
            columns: ["attendance_id"];
            isOneToOne: false;
            referencedRelation: "attendances";
            referencedColumns: ["id"];
          },
        ];
      };
      attendances: {
        Row: {
          clock_in: string;
          clock_out: string | null;
          created_at: string;
          id: string;
          transport_fee: number | null;
          user_id: string;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          clock_in: string;
          clock_out?: string | null;
          created_at?: string;
          id?: string;
          transport_fee?: number | null;
          user_id: string;
          work_date: string;
        };
        Update: {
          clock_in?: string;
          clock_out?: string | null;
          created_at?: string;
          id?: string;
          transport_fee?: number | null;
          user_id?: string;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendances_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      correction_requests: {
        Row: {
          attendance_id: string | null;
          created_at: string;
          id: string;
          reason: string;
          requested_clock_in: string;
          requested_clock_out: string;
          reviewed_at: string | null;
          reviewer_id: string | null;
          status: Database["public"]["Enums"]["correction_status"];
          user_id: string;
          work_date: string;
        };
        ComputedFields: never;
        Insert: {
          attendance_id?: string | null;
          created_at?: string;
          id?: string;
          reason: string;
          requested_clock_in: string;
          requested_clock_out: string;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          status?: Database["public"]["Enums"]["correction_status"];
          user_id?: string;
          work_date: string;
        };
        Update: {
          attendance_id?: string | null;
          created_at?: string;
          id?: string;
          reason?: string;
          requested_clock_in?: string;
          requested_clock_out?: string;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
          status?: Database["public"]["Enums"]["correction_status"];
          user_id?: string;
          work_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "correction_requests_attendance_id_fkey";
            columns: ["attendance_id"];
            isOneToOne: false;
            referencedRelation: "attendances";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "correction_requests_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "correction_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      placement_meetings: {
        Row: {
          created_at: string;
          join_url: string;
          placement_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          join_url: string;
          placement_id: string;
        };
        Update: {
          created_at?: string;
          join_url?: string;
          placement_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "placement_meetings_placement_id_fkey";
            columns: ["placement_id"];
            isOneToOne: true;
            referencedRelation: "placements";
            referencedColumns: ["id"];
          },
        ];
      };
      placements: {
        Row: {
          created_at: string;
          end_time: string;
          id: string;
          lesson_date: string;
          lesson_name: string;
          start_time: string;
          teacher_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          end_time: string;
          id?: string;
          lesson_date: string;
          lesson_name: string;
          start_time: string;
          teacher_id: string;
        };
        Update: {
          created_at?: string;
          end_time?: string;
          id?: string;
          lesson_date?: string;
          lesson_name?: string;
          start_time?: string;
          teacher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "placements_teacher_id_fkey";
            columns: ["teacher_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          category: Database["public"]["Enums"]["user_category"];
          created_at: string;
          id: string;
          name: string;
          role: Database["public"]["Enums"]["user_role"];
          user_number: string;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["user_category"];
          created_at?: string;
          id: string;
          name: string;
          role?: Database["public"]["Enums"]["user_role"];
          user_number: string;
        };
        Update: {
          category?: Database["public"]["Enums"]["user_category"];
          created_at?: string;
          id?: string;
          name?: string;
          role?: Database["public"]["Enums"]["user_role"];
          user_number?: string;
        };
        Relationships: [];
      };
      substitution_requests: {
        Row: {
          created_at: string;
          filled_at: string | null;
          filled_by: string | null;
          id: string;
          placement_id: string;
          requested_by: string;
          status: Database["public"]["Enums"]["substitution_status"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          filled_at?: string | null;
          filled_by?: string | null;
          id?: string;
          placement_id: string;
          requested_by?: string;
          status?: Database["public"]["Enums"]["substitution_status"];
        };
        Update: {
          created_at?: string;
          filled_at?: string | null;
          filled_by?: string | null;
          id?: string;
          placement_id?: string;
          requested_by?: string;
          status?: Database["public"]["Enums"]["substitution_status"];
        };
        Relationships: [
          {
            foreignKeyName: "substitution_requests_filled_by_fkey";
            columns: ["filled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "substitution_requests_placement_id_fkey";
            columns: ["placement_id"];
            isOneToOne: false;
            referencedRelation: "placements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "substitution_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_substitution: { Args: { p_request_id: string }; Returns: string };
      clock_in: {
        Args: Record<PropertyKey, never>;
        Returns: {
          clock_in: string;
          clock_out: string | null;
          created_at: string;
          id: string;
          transport_fee: number | null;
          user_id: string;
          work_date: string;
        };
        SetofOptions: {
          from: "*";
          to: "attendances";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      clock_out: {
        Args: Record<PropertyKey, never>;
        Returns: {
          clock_in: string;
          clock_out: string | null;
          created_at: string;
          id: string;
          transport_fee: number | null;
          user_id: string;
          work_date: string;
        };
        SetofOptions: {
          from: "*";
          to: "attendances";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      jst_today: { Args: Record<PropertyKey, never>; Returns: string };
      review_correction: { Args: { p_approve: boolean; p_request_id: string }; Returns: undefined };
      set_transport_fee: { Args: { p_attendance_id: string; p_fee: number }; Returns: undefined };
    };
    Enums: {
      breakdown_kind: "office" | "lesson" | "break";
      correction_status: "pending" | "approved" | "rejected";
      substitution_status: "open" | "filled";
      user_category: "teacher" | "online_support" | "staff";
      user_role: "general" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      breakdown_kind: ["office", "lesson", "break"],
      correction_status: ["pending", "approved", "rejected"],
      substitution_status: ["open", "filled"],
      user_category: ["teacher", "online_support", "staff"],
      user_role: ["general", "admin"],
    },
  },
} as const;
