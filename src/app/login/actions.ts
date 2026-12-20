"use server";
// S-01 ログインのサーバー処理（Server Action）。
// フォームの送信内容はブラウザではなくサーバーで処理される。

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidUserNumber, toInternalEmail } from "@/lib/user-number";

/** 画面に返す結果。エラーがあればメッセージを入れる */
export type LoginState = { error: string | null };

export async function login(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const userNumber = String(formData.get("userNumber") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  // 入力の形式チェック（DB に問い合わせる前に弾く）
  if (!isValidUserNumber(userNumber) || password === "") {
    return { error: "個人番号（半角数字）とパスワードを入力してください。" };
  }

  // 個人番号を内部用メールアドレスに変換してログイン
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: toInternalEmail(userNumber),
    password,
  });

  if (error) {
    // 「番号が無い」のか「パスワードが違う」のかは区別して伝えない（番号の存在を推測されないため）
    return { error: "個人番号またはパスワードが違います。" };
  }

  // 成功したらダッシュボードへ。ログイン直後に本日の担当が見える（要件 3.3.3）
  redirect("/");
}
