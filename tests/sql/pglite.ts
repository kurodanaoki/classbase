// Docker なしで SQL（テーブル・RLS・関数）を確かめるための準備。
//
// PGlite（ブラウザや Node.js の中で動く PostgreSQL）に supabase/migrations の SQL をそのまま流し込む。
// Supabase が用意している部分（auth スキーマ、anon / authenticated ロール、auth.uid() など）は
// 最小限の「代役」を作って置き換える。
//   - auth.uid() は、Supabase と同じく設定値 request.jwt.claims の sub を返す
//   - 「〇〇としてログイン」は、ロールを authenticated に切り替え、request.jwt.claims に id を入れて再現する
// 本物の Supabase での確認は tests/db（ローカルの Supabase が必要）で行う。
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import fs from "node:fs";
import path from "node:path";

const MIGRATIONS_DIR = path.join(process.cwd(), "supabase", "migrations");

/** Supabase の代役を用意し、マイグレーションをすべて適用した DB を返す */
export async function createTestDatabase(): Promise<PGlite> {
  const db = new PGlite({ extensions: { btree_gist } });
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create schema extensions;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claims', true)::json->>'sub', '')::uuid $$;
    create publication supabase_realtime;
    grant usage on schema public, auth, extensions to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated;
  `);

  for (const file of fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  }
  return db;
}

export type QueryResult = { rows: Record<string, unknown>[]; affected: number; error: string | null };

/**
 * 指定した利用者として SQL を実行する（userId が null なら未ログイン＝anon）。
 * エラーは例外にせず、結果の error に入れて返す（「拒否されること」を確かめやすくするため）。
 */
export async function runAs(db: PGlite, userId: string | null, sql: string, params: unknown[] = []): Promise<QueryResult> {
  await db.exec("reset role");
  const claims = userId ? JSON.stringify({ sub: userId, role: "authenticated" }) : "";
  await db.query("select set_config('request.jwt.claims', $1, false)", [claims]);
  await db.exec(userId ? "set role authenticated" : "set role anon");
  try {
    const result = await db.query<Record<string, unknown>>(sql, params);
    return { rows: result.rows, affected: result.affectedRows ?? 0, error: null };
  } catch (e) {
    return { rows: [], affected: 0, error: (e as Error).message };
  } finally {
    await db.exec("reset role");
  }
}

/** 準備・確認用に、管理者（RLS を通らない）として SQL を実行する */
export async function runAsOwner(db: PGlite, sql: string, params: unknown[] = []) {
  await db.exec("reset role");
  return (await db.query<Record<string, unknown>>(sql, params)).rows;
}
