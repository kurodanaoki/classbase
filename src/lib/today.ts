// 画面（Server Component）で「今日の日付（日本時間）」を求めるための関数。
//
// Next.js 16 の Cache Components では、ページを事前に組み立てる（プリレンダリング）ときに
// 現在時刻を読むとエラーになる。時刻は「アクセスした瞬間」の値でなければならないためで、
// 公式の対処どおり、時刻を読む前に await io() を呼んで、その先を事前の組み立てから外す。
// 参考：node_modules/next/dist/docs/app/api-reference/functions/io.md
import "server-only";
import { io } from "next/cache";
import { todayInTokyo } from "@/lib/date";

export async function getTodayInTokyo(): Promise<string> {
  await io();
  return todayInTokyo();
}
