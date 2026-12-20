// Next.js の Proxy（Next.js 15 までの middleware.ts にあたる）。
// ページを表示する前に必ず通る場所で、ログイン状態を確認する。
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // 画像や Next.js 内部のファイル以外、すべての URL で動かす
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
