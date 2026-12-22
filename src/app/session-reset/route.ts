// 使えなくなったログイン情報を片付ける（画面なし）。
//
// 証明書（JWT）は有効なのに、利用者の登録（profiles）が無い人がここに来る。
// 例：ログインしている間に、その人の登録が消された（デモデータの作り直しなど）。
// Cookie を残したままログイン画面へ送ると、proxy.ts が「ログイン済み」と判断して戻してしまい、
// 行ったり来たりが終わらない。そこで Cookie を消してから、ログイン画面へ送る。
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (userId) {
    const { data: profile, error } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
    // 登録がある人は対象外。この URL を踏ませて、他人を勝手にログアウトさせるいたずらを防ぐ
    if (profile) redirect("/");
    // 登録の有無を確かめられなかったとき（通信の失敗など）は、消さずに知らせる
    if (error) return new Response("処理に失敗しました。時間をおいてもう一度お試しください。", { status: 503 });
    await supabase.auth.signOut({ scope: "local" }); // この端末のログインだけを終わらせる
  }
  redirect("/login");
}
