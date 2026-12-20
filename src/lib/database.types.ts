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

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_number: string;
          name: string;
          category: Database["public"]["Enums"]["user_category"];
          role: Database["public"]["Enums"]["user_role"];
          created_at: string;
        };
        Insert: {
          id: string;
          user_number: string;
          name: string;
          category: Database["public"]["Enums"]["user_category"];
          role?: Database["public"]["Enums"]["user_role"];
          created_at?: string;
        };
        Update: {
          id?: string;
          user_number?: string;
          name?: string;
          category?: Database["public"]["Enums"]["user_category"];
          role?: Database["public"]["Enums"]["user_role"];
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: { Args: never; Returns: boolean };
    };
    Enums: {
      user_category: "teacher" | "online_support" | "staff";
      user_role: "general" | "admin";
    };
    CompositeTypes: { [_ in never]: never };
  };
};
