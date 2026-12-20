// 日付・時刻の扱い。
// サーバー（Vercel・Supabase）は UTC で動くため、「今日」や時刻の表示は必ず日本時間で行う。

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

/** "YYYY-MM-DD" として正しい日付か */
export function isIsoDate(value: string | undefined | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

/** "YYYY-MM-DD" に日数を足す（マイナスで引く） */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" を「12月20日（日）」のような表示用の文字列にする */
export function formatDateJa(isoDate: string): string {
  // 正午を指定して、タイムゾーンの違いで日付がずれないようにする
  const date = new Date(`${isoDate}T12:00:00+09:00`);
  const text = new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    month: "long",
    day: "numeric",
  }).format(date);
  const weekday = new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    weekday: "short",
  }).format(date);
  return `${text}（${weekday}）`;
}

/** DB の time 型 "17:00:00" → 表示用 "17:00" */
export function trimSeconds(time: string): string {
  return time.slice(0, 5);
}

/** "HH:MM" として正しい時刻か */
export function isHourMinute(value: string | undefined | null): value is string {
  return !!value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** 日時（timestamptz の文字列）→ 日本時間の "HH:MM" */
export function formatTimeJa(timestamp: string): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(timestamp));
}

/** 勤務日 "YYYY-MM-DD" と "HH:MM" → 日本時間の日時（DB の timestamptz にそのまま渡せる形式） */
export function toTokyoTimestamp(isoDate: string, hourMinute: string): string {
  return `${isoDate}T${hourMinute}:00+09:00`;
}

/** 2つの日時の差を分で返す */
export function minutesBetween(start: string, end: string): number {
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
}

/** 分 → 「3時間20分」 */
export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}分`;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** "YYYY-MM" として正しい月か */
export function isYearMonth(value: string | undefined | null): value is string {
  return !!value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** "YYYY-MM" の初日と末日 */
export function monthRange(yearMonth: string): { first: string; last: string } {
  const [y, m] = yearMonth.split("-").map(Number);
  const first = `${yearMonth}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); // 翌月の0日 ＝ 今月の末日
  return { first, last };
}

/** "YYYY-MM" に月数を足す */
export function addMonths(yearMonth: string, months: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
  return d.toISOString().slice(0, 7);
}
