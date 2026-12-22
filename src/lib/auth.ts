// ログイン中の利用者を取得する（サーバー専用）。
//
// proxy.ts でも未ログインは弾いているが、ページやサーバー処理の中でも必ずここで確認する。
// （Next.js 公式の方針：「画面の手前のチェックだけに頼らず、データに近い場所で再確認する」）
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type CurrentUser = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "user_number" | "name" | "category" | "role"
>;

/**
 * ログイン中の利用者のプロフィールを返す。未ログインなら /login へ移動する。
 * cache() で包んでいるので、1回の表示の中で何度呼んでも DB への問い合わせは1回だけ。
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();

  // JWT（ログインの証明書）の署名を検証して、利用者の ID（sub）を取り出す
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    redirect("/login");
  }

  // 業務用の情報（番号・氏名・区分・権限）は profiles テーブルから読む
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, user_number, name, category, role")
    .eq("id", userId)
    .single();

  // Auth にはいるが profiles に登録が無い人は、業務を利用できない。
  // 古いログイン情報を消してから、ログイン画面へ送る（消さないと /login と / を行き来し続ける）
  if (!profile) {
    redirect("/session-reset");
  }

  return profile;
});

/**
 * 職員（管理者）専用の画面・処理の入口で呼ぶ。職員でなければダッシュボードへ戻す。
 * 画面側の確認は使いやすさのためで、本当の守りはデータベースの RLS。
 */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user.role !== "admin") {
    redirect("/");
  }
  return user;
}

/** 区分の表示名 */
export const CATEGORY_LABELS: Record<CurrentUser["category"], string> = {
  teacher: "講師",
  online_support: "オンラインサポート",
  staff: "職員",
};
