// Vitest（テストの実行ツール）の設定。テストを3種類に分ける。
//   unit：DB を使わない小さな関数のテスト（いつでも実行できる）
//   sql ：PGlite（Node.js の中で動く PostgreSQL）でマイグレーションと RLS を確かめるテスト（Docker 不要）
//   db  ：ローカルの Supabase に実際の利用者としてログインし、RLS や関数を確かめるテスト
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "sql",
          include: ["tests/sql/**/*.test.ts"],
          testTimeout: 30_000,
        },
      },
      {
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          // 同じデータベースを使うので、ファイルを同時に実行しない
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
