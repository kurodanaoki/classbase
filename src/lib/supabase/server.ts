// サーバー（Server Component・Server Action・Route Handler）で使う Supabase クライアント。
// 公式ガイド：https://supabase.com/docs/guides/auth/server-side/nextjs
//
// リクエストの Cookie からログイン中の利用者を取り出して DB に問い合わせるので、
// RLS は「その利用者として」適用される。管理者キーは使わない。
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";

export async function createClient() {
  const cookieStore = await cookies();
  // Supabase のクライアントは作られるときにセッションの期限を確かめるため現在時刻を読む。
  // ページの先読み（Partial Prefetching）中に時刻を読むとエラーになるので、その前に io() を挟む。
  await io();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Component からは Cookie を書き込めないため、ここで例外になることがある。
            // ログイン状態の更新は proxy.ts が毎リクエスト行うので、無視してよい（公式ガイドの方針）。
          }
        },
      },
    },
  );
}
