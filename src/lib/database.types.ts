// データベースの型定義。
// 本来は `npm run db:types`（supabase gen types）で自動生成するファイル。
// ローカルの Supabase を起動したら再生成して、この手書き版を置き換える。

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Enums = Database["public"]["Enums"];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_number: string;
          name: string;
          category: Enums["user_category"];
          role: Enums["user_role"];
          created_at: string;
        };
        Insert: {
          id: string;
          user_number: string;
          name: string;
          category: Enums["user_category"];
          role?: Enums["user_role"];
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      placements: {
        Row: {
          id: string;
          lesson_date: string;
          start_time: string;
          end_time: string;
          lesson_name: string;
          teacher_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          lesson_date: string;
          start_time: string;
          end_time: string;
          lesson_name: string;
          teacher_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["placements"]["Insert"]>;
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
      placement_meetings: {
        Row: { placement_id: string; join_url: string; created_at: string };
        Insert: { placement_id: string; join_url: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["placement_meetings"]["Insert"]>;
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
      substitution_requests: {
        Row: {
          id: string;
          placement_id: string;
          requested_by: string;
          status: Enums["substitution_status"];
          filled_by: string | null;
          filled_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          placement_id: string;
          requested_by?: string;
          status?: Enums["substitution_status"];
          filled_by?: string | null;
          filled_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["substitution_requests"]["Insert"]>;
        Relationships: [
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
          {
            foreignKeyName: "substitution_requests_filled_by_fkey";
            columns: ["filled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attendances: {
        Row: {
          id: string;
          user_id: string;
          work_date: string;
          clock_in: string;
          clock_out: string | null;
          transport_fee: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          work_date: string;
          clock_in: string;
          clock_out?: string | null;
          transport_fee?: number | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["attendances"]["Insert"]>;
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
      attendance_breakdowns: {
        Row: {
          id: string;
          attendance_id: string;
          start_at: string;
          end_at: string;
          kind: Enums["breakdown_kind"];
          created_at: string;
        };
        Insert: {
          id?: string;
          attendance_id: string;
          start_at: string;
          end_at: string;
          kind: Enums["breakdown_kind"];
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["attendance_breakdowns"]["Insert"]>;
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
      correction_requests: {
        Row: {
          id: string;
          user_id: string;
          attendance_id: string | null;
          work_date: string;
          requested_clock_in: string;
          requested_clock_out: string;
          reason: string;
          status: Enums["correction_status"];
          reviewer_id: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          attendance_id?: string | null;
          work_date: string;
          requested_clock_in: string;
          requested_clock_out: string;
          reason: string;
          status?: Enums["correction_status"];
          reviewer_id?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["correction_requests"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "correction_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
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
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: { Args: never; Returns: boolean };
      jst_today: { Args: never; Returns: string };
      claim_substitution: { Args: { p_request_id: string }; Returns: string };
      clock_in: { Args: never; Returns: Database["public"]["Tables"]["attendances"]["Row"] };
      clock_out: { Args: never; Returns: Database["public"]["Tables"]["attendances"]["Row"] };
      set_transport_fee: { Args: { p_attendance_id: string; p_fee: number | null }; Returns: undefined };
      review_correction: { Args: { p_request_id: string; p_approve: boolean }; Returns: undefined };
    };
    Enums: {
      user_category: "teacher" | "online_support" | "staff";
      user_role: "general" | "admin";
      substitution_status: "open" | "filled";
      breakdown_kind: "office" | "lesson" | "break";
      correction_status: "pending" | "approved" | "rejected";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
