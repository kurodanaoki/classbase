"use server";
// ログイン後の画面で共通に使うサーバー処理

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** ログアウト：ログイン情報の Cookie を消してログイン画面へ戻る */
export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
