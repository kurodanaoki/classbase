// proxy.ts（全リクエストの手前で動く処理）から呼ぶ、ログイン状態の確認と更新。
// 公式ガイド：https://supabase.com/docs/guides/auth/server-side/nextjs
//
// 役割は2つ：
//   1. ログインの有効期限が近ければ更新し、新しい Cookie をブラウザに返す
//   2. 未ログインなら /login へ、ログイン済みで /login に来たらダッシュボードへ移動させる（要件 3.3.1）
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** ログインしていなくても開けるページ */
const PUBLIC_PATHS = ["/login"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // リクエストごとに新しく作る（使い回すと別の利用者の情報が混ざる危険がある）
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // 更新された Cookie を、このあと動くページ処理とブラウザの両方に渡す
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // 注意（公式ガイドより）：createServerClient と getClaims の間に処理を書かないこと。
  // getClaims() はログイン情報（JWT）の署名を検証する。Cookie の中身をそのまま信じる getSession() は使わない。
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  // 未ログインで保護されたページ → /login へ
  if (!isLoggedIn && !isPublic) {
    return redirectTo(request, "/login", supabaseResponse);
  }

  // ログイン済みで /login → ダッシュボードへ
  if (isLoggedIn && isPublic) {
    return redirectTo(request, "/", supabaseResponse);
  }

  // それ以外はそのまま表示。supabaseResponse は作り直さずに返す（Cookie が失われるため）
  return supabaseResponse;
}

/** 更新済みの Cookie を引き継いだままリダイレクトする */
function redirectTo(request: NextRequest, pathname: string, from: NextResponse) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const response = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}
