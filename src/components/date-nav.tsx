// 日付の切り替え（前日・翌日・日付指定）。講師配置（S-03）と配置の作成・編集（S-08）で使う。
// JavaScript を使わない普通のリンクとフォーム（GET）なので、どの端末でも動く。
import Link from "next/link";
import { addDays, formatDateJa } from "@/lib/date";
import { ui } from "@/lib/ui";

export function DateNav({ basePath, date }: { basePath: string; date: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Link href={`${basePath}?date=${addDays(date, -1)}`} className={ui.btnSecondary} aria-label="前の日">
          ← 前日
        </Link>
        <p className="text-lg font-semibold">{formatDateJa(date)}</p>
        <Link href={`${basePath}?date=${addDays(date, 1)}`} className={ui.btnSecondary} aria-label="次の日">
          翌日 →
        </Link>
      </div>
      <form method="get" action={basePath} className="flex items-end gap-2">
        <label className="flex-1">
          <span className="sr-only">日付を指定</span>
          <input type="date" name="date" defaultValue={date} className={ui.input} />
        </label>
        <button type="submit" className={ui.btnSecondary}>
          表示
        </button>
      </form>
    </div>
  );
}
