// S-05 打刻：出勤・退勤を記録する。下に当月の勤怠一覧を表示する。
//   要件 3.3.5 受け入れ条件「出勤・退勤が1回の操作で記録でき、後から内訳を登録できること」
//   要件 3.1「勤怠の閲覧：自分の勤怠記録を閲覧する（職員は全員分）」
//     → 3.4 に専用画面が無いため、この画面に一覧を置く（docs/design.md Q4）
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, addMonths, formatDateJa, formatMinutes, formatTimeJa, isYearMonth, minutesBetween, monthRange } from "@/lib/date";
import { getTodayInTokyo } from "@/lib/today";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { Loading } from "@/components/loading";
import { clockIn, clockOut } from "./actions";

export const metadata: Metadata = { title: "打刻・勤怠 | ClassBase" };

export default function AttendancePage({ searchParams }: PageProps<"/attendance">) {
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>打刻・勤怠</h1>
      <Suspense fallback={<Loading />}>
        <PunchCard />
      </Suspense>
      <Suspense fallback={<Loading />}>
        <MonthlyList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** 今日の打刻（自分の分だけ） */
async function PunchCard() {
  const user = await getCurrentUser();
  const today = await getTodayInTokyo();
  const supabase = await createClient();

  // 直近の勤怠1件。退勤していなければ「勤務中」
  const { data: latest } = await supabase
    .from("attendances")
    .select("id, work_date, clock_in, clock_out")
    .eq("user_id", user.id)
    .order("clock_in", { ascending: false })
    .limit(1)
    .maybeSingle();

  // 退勤していない勤怠が「今日か昨日」のものなら勤務中（日付をまたぐ勤務にも対応。DB の clock_out() も24時間以内を対象にする）
  const working = latest && !latest.clock_out && latest.work_date >= addDays(today, -1);
  const doneToday = latest && latest.work_date === today && latest.clock_out;

  return (
    <section className={`${ui.card} space-y-3 text-center`}>
      <p className={ui.muted}>{formatDateJa(today)}</p>
      {working ? (
        <>
          <p>勤務中（出勤 {formatTimeJa(latest.clock_in)}）</p>
          <ActionForm
            action={clockOut}
            submitLabel="退勤する"
            pendingLabel="記録中…"
            buttonClassName={`${ui.btnPrimary} w-full py-4 text-xl`}
          />
        </>
      ) : doneToday ? (
        <p>
          本日の勤務は記録済みです（{formatTimeJa(latest.clock_in)}〜{formatTimeJa(latest.clock_out!)}）
        </p>
      ) : (
        <ActionForm
          action={clockIn}
          submitLabel="出勤する"
          pendingLabel="記録中…"
          buttonClassName={`${ui.btnPrimary} w-full py-4 text-xl`}
        />
      )}
      <p className="text-sm">
        <Link href="/attendance/corrections" className="text-teal-700 underline">
          打刻の誤り・漏れを修正申請する
        </Link>
      </p>
    </section>
  );
}

/** 月ごとの勤怠一覧。職員は利用者を選んで他の人の分も閲覧できる（閲覧のみ） */
async function MonthlyList({ searchParams }: { searchParams: PageProps<"/attendance">["searchParams"] }) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const monthParam = typeof params.month === "string" ? params.month : undefined;
  const month = isYearMonth(monthParam) ? monthParam : (await getTodayInTokyo()).slice(0, 7);
  const isAdmin = user.role === "admin";
  // 他の人の分を見られるのは職員だけ（一般の人が ?user= を付けても自分の分になる。RLS でも守られている）
  const targetUserId = isAdmin && typeof params.user === "string" ? params.user : user.id;

  const supabase = await createClient();
  const { first, last } = monthRange(month);

  const [attendancesResult, usersResult] = await Promise.all([
    supabase
      .from("attendances")
      .select("id, work_date, clock_in, clock_out, transport_fee, attendance_breakdowns(id)")
      .eq("user_id", targetUserId)
      .gte("work_date", first)
      .lte("work_date", last)
      .order("work_date"),
    isAdmin
      ? supabase.from("profiles").select("id, name, user_number").order("user_number")
      : Promise.resolve({ data: [] }),
  ]);
  const rows = attendancesResult.data ?? [];
  const users = usersResult.data ?? [];

  // 月の合計（退勤済みの勤務時間と交通費）
  const totalMinutes = rows.reduce((sum, r) => sum + (r.clock_out ? minutesBetween(r.clock_in, r.clock_out) : 0), 0);
  const totalFee = rows.reduce((sum, r) => sum + (r.transport_fee ?? 0), 0);

  const query = (m: string) => `/attendance?month=${m}${targetUserId !== user.id ? `&user=${targetUserId}` : ""}`;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <Link href={query(addMonths(month, -1))} className={ui.btnSecondary}>
          ← 前月
        </Link>
        <h2 className="text-lg font-semibold">{month.replace("-", "年")}月の勤怠</h2>
        <Link href={query(addMonths(month, 1))} className={ui.btnSecondary}>
          翌月 →
        </Link>
      </div>

      {isAdmin && (
        <form method="get" action="/attendance" className="flex items-end gap-2">
          <input type="hidden" name="month" value={month} />
          <label className="flex-1">
            <span className={ui.label}>表示する利用者（職員のみ）</span>
            <select name="user" defaultValue={targetUserId} className={ui.input}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.user_number} {u.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={ui.btnSecondary}>
            表示
          </button>
        </form>
      )}

      <p className={ui.muted}>
        勤務時間 合計 {formatMinutes(totalMinutes)} ／ 交通費 合計 {totalFee.toLocaleString()} 円
      </p>

      {rows.length === 0 ? (
        <p className={`${ui.card} ${ui.muted}`}>この月の勤怠記録はありません。</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/attendance/${r.id}`} className={`${ui.card} flex items-center justify-between gap-3 hover:bg-slate-50`}>
                <div>
                  <p className="font-semibold">{formatDateJa(r.work_date)}</p>
                  <p className="text-sm text-slate-600">
                    {formatTimeJa(r.clock_in)}〜{r.clock_out ? formatTimeJa(r.clock_out) : "勤務中"}
                    {r.clock_out && `（${formatMinutes(minutesBetween(r.clock_in, r.clock_out))}）`}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p>{r.transport_fee === null ? "交通費 未登録" : `交通費 ${r.transport_fee.toLocaleString()} 円`}</p>
                  <p className={r.attendance_breakdowns.length > 0 ? "text-slate-500" : "text-amber-700"}>
                    {r.attendance_breakdowns.length > 0 ? `内訳 ${r.attendance_breakdowns.length}件` : "内訳 未登録"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
