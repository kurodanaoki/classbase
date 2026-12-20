// DB テストの共通部品。
// 実際に各デモ利用者としてログインした Supabase クライアントを使うので、RLS は本番と同じ条件で効く。
// 前提：ローカルの Supabase が起動していて、`npm run db:reset && npm run seed` 済みであること。
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/database.types";
import { toInternalEmail } from "../../src/lib/user-number";
import { DEMO_PASSWORD } from "../../scripts/demo-data";

// .env.local を読み込む（Node.js 標準の機能）
try {
  process.loadEnvFile(".env.local");
} catch {
  // CI などで環境変数を直接渡す場合はファイルが無くてよい
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !publishableKey || !secretKey) {
  throw new Error("DB テストには .env.local（URL・公開キー・秘密キー）が必要です。README の手順を参照してください。");
}

export type Client = SupabaseClient<Database>;

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** 未ログイン（anon）のクライアント */
export function anonClient(): Client {
  return createClient<Database>(url!, publishableKey!, options);
}

/** テストの準備・片付け用。RLS を無視できるので、検証そのものには使わない */
export function adminClient(): Client {
  return createClient<Database>(url!, secretKey!, options);
}

/** 個人番号でログインしたクライアント */
export async function signIn(userNumber: string): Promise<Client> {
  const client = createClient<Database>(url!, publishableKey!, options);
  const { error } = await client.auth.signInWithPassword({
    email: toInternalEmail(userNumber),
    password: DEMO_PASSWORD,
  });
  if (error) throw new Error(`${userNumber} でログインできません（シード済みか確認）：${error.message}`);
  return client;
}

/** 個人番号 → 利用者 id */
export async function userIdOf(userNumber: string): Promise<string> {
  const { data, error } = await adminClient()
    .from("profiles")
    .select("id")
    .eq("user_number", userNumber)
    .single();
  if (error) throw error;
  return data.id;
}

/** テスト用の講師配置を作る（Zoom 情報つき） */
export async function createPlacement(params: {
  teacherNumber: string;
  lessonDate: string;
  lessonName?: string;
  joinUrl?: string;
}): Promise<string> {
  const admin = adminClient();
  const { data, error } = await admin
    .from("placements")
    .insert({
      lesson_date: params.lessonDate,
      start_time: "10:00",
      end_time: "11:00",
      lesson_name: params.lessonName ?? "テスト用の授業",
      teacher_id: await userIdOf(params.teacherNumber),
    })
    .select("id")
    .single();
  if (error) throw error;
  if (params.joinUrl) {
    const { error: meetingError } = await admin
      .from("placement_meetings")
      .insert({ placement_id: data.id, join_url: params.joinUrl });
    if (meetingError) throw meetingError;
  }
  return data.id;
}

/** テスト用の講師配置を消す（Zoom 情報・代講募集も一緒に消える） */
export async function deletePlacements(ids: string[]) {
  if (ids.length === 0) return;
  await adminClient().from("placements").delete().in("id", ids);
}
