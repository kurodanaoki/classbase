// Zoom 起動（画面なし）：/zoom/[配置ID] にアクセスすると、その授業の Zoom 参加用 URL へ移動する。
//   要件 3.3.2 受け入れ条件「担当授業の Zoom が、ID・パスコードを手入力せずに起動できること」
//
// なぜ URL を直接ボタンに埋め込まないのか：
//   ページの HTML に会議 URL が載らないようにするため。ここでログイン中の利用者として DB に問い合わせ、
//   RLS で許可された人（担当者・職員）にだけ URL を返す。担当外の人には行が返らない。
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest, context: RouteContext<"/zoom/[placementId]">) {
  const { placementId } = await context.params;
  const supabase = await createClient();

  // 未ログインならログイン画面へ（proxy.ts でも弾いているが、念のためここでも確認する）
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const { data: meeting } = await supabase
    .from("placement_meetings")
    .select("join_url")
    .eq("placement_id", placementId)
    .maybeSingle();

  // 行が無い ＝ 担当外（RLS で見えない）か、Zoom が未設定
  if (!meeting) {
    return new NextResponse(
      `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zoom を起動できません | ClassBase</title>
<body style="font-family:sans-serif;padding:24px;line-height:1.7">
<h1 style="font-size:20px">Zoom を起動できません</h1>
<p>この授業の担当者ではないか、Zoom の情報が登録されていません。</p>
<p><a href="/">ダッシュボードに戻る</a></p></body></html>`,
      { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
    );
  }

  // Zoom の参加用 URL へ移動（スマートフォンに Zoom アプリがあれば、アプリで開く）
  const response = NextResponse.redirect(meeting.join_url, 302);
  response.headers.set("cache-control", "no-store"); // 会議 URL をキャッシュに残さない
  return response;
}
