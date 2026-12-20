// 日付の扱い。
// サーバー（Vercel・Supabase）は UTC で動くため、「今日」は必ず日本時間で判定する。

const TIME_ZONE = "Asia/Tokyo";

/** 日本時間の今日を "YYYY-MM-DD" で返す（DB の date 型と同じ形式） */
export function todayInTokyo(now: Date = new Date()): string {
  // "en-CA" は日付を YYYY-MM-DD の順で出力する書式
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** "YYYY-MM-DD" を「12月20日（日）」のような表示用の文字列にする */
export function formatDateJa(isoDate: string): string {
  // 正午を指定して、タイムゾーンの違いで日付がずれないようにする
  const date = new Date(`${isoDate}T12:00:00+09:00`);
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}
