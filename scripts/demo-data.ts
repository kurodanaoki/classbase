// デモ用データの定義（すべて架空）。シードスクリプトとテストの両方から使う。
import type { Database } from "../src/lib/database.types";

type Category = Database["public"]["Enums"]["user_category"];
type Role = Database["public"]["Enums"]["user_role"];

/** デモアカウント共通のパスワード（README に記載するデモ専用の値） */
export const DEMO_PASSWORD = "classbase-demo";

/** デモ用の利用者：職員2名、講師12名、オンラインサポート2名 */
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
  { userNumber: "1009", name: "沢渡 ひなた", category: "teacher", role: "general" },
  { userNumber: "1010", name: "久住 蒼", category: "teacher", role: "general" },
  { userNumber: "1011", name: "能勢 千尋", category: "teacher", role: "general" },
  { userNumber: "1012", name: "真鍋 樹", category: "teacher", role: "general" },
  { userNumber: "2001", name: "田辺 芽依", category: "online_support", role: "general" },
  { userNumber: "2002", name: "中原 颯", category: "online_support", role: "general" },
];

/**
 * 毎日1コマずつ授業を担当する講師。
 * 8コマは同じ時刻に始まるので、この8名は代講に入れない。
 * 残りの 1009〜1012 は「その日は授業がない講師」で、代講に立候補できる。
 */
export const DEMO_REGULAR_TEACHERS = ["1001", "1002", "1003", "1004", "1005", "1006", "1007", "1008"];

/** 1日の授業（4学年 × 理科・社会 ＝ 8コマ。要件 2.2「1日あたり約8コマ」）。すべて同じ時刻に始まる */
export const DEMO_LESSON_TIME = { start: "19:00", end: "20:00" };
export const DEMO_GRADES = ["小6", "中1", "中2", "中3"] as const;
export const DEMO_SUBJECTS = ["理科", "社会"] as const;

/** ダミーの Zoom 参加用 URL。実在の会議に当たらないよう、例示用の予約ドメイン example.com を使う */
export function demoZoomUrl(roomNumber: number): string {
  return `https://example.com/zoom/j/${9000000000 + roomNumber}`;
}
