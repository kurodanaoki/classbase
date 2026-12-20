// デモ用データを作るスクリプト（npm run seed）。
//
// - 登場する氏名・番号はすべて架空。
// - 何度実行しても同じ状態になるよう、まず既存のデモアカウントを消してから作り直す。
// - アカウントの作成には管理者用の秘密キー（SUPABASE_SECRET_KEY）が必要。
//   このキーは RLS を無視できるので、画面側のコードでは絶対に使わない。
//
// フェーズ1では利用者だけを作る。講師配置などは後のフェーズで追加する。

import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";
import { isInternalEmail, toInternalEmail } from "../src/lib/user-number";

type Category = Database["public"]["Enums"]["user_category"];
type Role = Database["public"]["Enums"]["user_role"];

/** デモアカウント共通のパスワード（README に記載するデモ専用の値） */
export const DEMO_PASSWORD = "classbase-demo";

/** デモ用の利用者（架空）：職員2名、講師8名、オンラインサポート2名 */
const DEMO_USERS: { userNumber: string; name: string; category: Category; role: Role }[] = [
  { userNumber: "9001", name: "佐倉 美里", category: "staff", role: "admin" },
  { userNumber: "9002", name: "高峰 健司", category: "staff", role: "admin" },
  { userNumber: "1001", name: "青葉 遥", category: "teacher", role: "general" },
  { userNumber: "1002", name: "石森 蓮", category: "teacher", role: "general" },
  { userNumber: "1003", name: "上原 結衣", category: "teacher", role: "general" },
  { userNumber: "1004", name: "遠野 大翔", category: "teacher", role: "general" },
  { userNumber: "1005", name: "小柳 さくら", category: "teacher", role: "general" },
  { userNumber: "1006", name: "風間 悠真", category: "teacher", role: "general" },
  { userNumber: "1007", name: "木崎 陽菜", category: "teacher", role: "general" },
  { userNumber: "1008", name: "桜井 湊", category: "teacher", role: "general" },
  { userNumber: "2001", name: "田辺 芽依", category: "online_support", role: "general" },
  { userNumber: "2002", name: "中原 颯", category: "online_support", role: "general" },
];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error(".env.local に NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SECRET_KEY を設定してください");
  }

  // 管理者権限のクライアント（RLS を通らない）
  const admin = createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. 既存のデモアカウントを削除（profiles は on delete cascade で一緒に消える）
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const oldUsers = list.users.filter((u) => u.email && isInternalEmail(u.email));
  for (const u of oldUsers) {
    const { error } = await admin.auth.admin.deleteUser(u.id);
    if (error) throw error;
  }
  console.log(`既存のデモアカウントを ${oldUsers.length} 件削除しました`);

  // 2. アカウント（auth.users）とプロフィール（profiles）を作成
  for (const demo of DEMO_USERS) {
    const { data, error } = await admin.auth.admin.createUser({
      email: toInternalEmail(demo.userNumber),
      password: DEMO_PASSWORD,
      email_confirm: true, // メール確認は行わない（内部用アドレスのため）
    });
    if (error) throw new Error(`${demo.userNumber} の作成に失敗：${error.message}`);

    const { error: profileError } = await admin.from("profiles").insert({
      id: data.user.id,
      user_number: demo.userNumber,
      name: demo.name,
      category: demo.category,
      role: demo.role,
    });
    if (profileError) throw new Error(`${demo.userNumber} のプロフィール作成に失敗：${profileError.message}`);
  }
  console.log(`デモアカウントを ${DEMO_USERS.length} 件作成しました（パスワード：${DEMO_PASSWORD}）`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
