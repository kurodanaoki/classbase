// デモ用データの定義（すべて架空）。シードスクリプトとテストの両方から使う。
import type { Database } from "../src/lib/database.types";

type Category = Database["public"]["Enums"]["user_category"];
type Role = Database["public"]["Enums"]["user_role"];

/** デモアカウント共通のパスワード（README に記載するデモ専用の値） */
export const DEMO_PASSWORD = "classbase-demo";

/** デモ用の利用者：職員2名、講師8名、オンラインサポート2名 */
export const DEMO_USERS: { userNumber: string; name: string; category: Category; role: Role }[] = [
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

/** 1日の時間割（4つの時間帯 × 理科・社会 ＝ 8コマ。要件 2.2「1日あたり約8コマ」） */
export const DEMO_TIMETABLE: { start: string; end: string; grade: string }[] = [
  { start: "17:00", end: "18:00", grade: "中1" },
  { start: "18:10", end: "19:10", grade: "中2" },
  { start: "19:20", end: "20:20", grade: "中3" },
  { start: "20:30", end: "21:30", grade: "高校受験対策" },
];
export const DEMO_SUBJECTS = ["理科", "社会"] as const;

/** ダミーの Zoom 参加用 URL。実在の会議に当たらないよう、例示用の予約ドメイン example.com を使う */
export function demoZoomUrl(roomNumber: number): string {
  return `https://example.com/zoom/j/${9000000000 + roomNumber}`;
}
