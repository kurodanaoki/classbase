// S-07 修正申請：打刻の誤り・漏れについて訂正を申請する。自分の申請の状況もここで確認できる。
//   要件 3.3.5「打刻の誤りや漏れは、本人が修正申請を行い、職員が承認した時点で修正が完了する」
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateJa, formatTimeJa, isIsoDate } from "@/lib/date";
import { getTodayInTokyo } from "@/lib/today";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { Loading } from "@/components/loading";
import { CorrectionStatusBadge } from "@/components/correction-status-badge";
import { submitCorrection } from "../actions";

export const metadata: Metadata = { title: "修正申請 | ClassBase" };

export default function CorrectionsPage({ searchParams }: PageProps<"/attendance/corrections">) {
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>修正申請</h1>
      <Link href="/attendance" className="text-sm text-teal-700 underline">
        ← 打刻・勤怠に戻る
      </Link>
      <Suspense fallback={<Loading />}>
        <CorrectionForm searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Loading />}>
        <MyCorrections />
      </Suspense>
    </main>
  );
}

async function CorrectionForm({ searchParams }: { searchParams: PageProps<"/attendance/corrections">["searchParams"] }) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const today = await getTodayInTokyo();
  const dateParam = typeof params.date === "string" ? params.date : undefined;
  const date = isIsoDate(dateParam) && dateParam <= today ? dateParam : today;

  // 指定日の今の記録（あれば初期値にする）
  const supabase = await createClient();
  const { data: current } = await supabase
    .from("attendances")
    .select("clock_in, clock_out")
    .eq("user_id", user.id)
    .eq("work_date", date)
    .maybeSingle();

  return (
    <section className={ui.card}>
      <h2 className="mb-1 font-semibold">申請する</h2>
      <p className={`${ui.muted} mb-3`}>
        正しい出勤・退勤時刻を入力してください。職員が承認すると勤怠に反映されます（自分で直接変更することはできません）。
      </p>
      <ActionForm key={date} action={submitCorrection} submitLabel="申請する" className="space-y-3">
        <label className="block">
          <span className={ui.label}>勤務日</span>
          <input type="date" name="work_date" required max={today} defaultValue={date} className={ui.input} />
        </label>
        <p className="text-sm text-slate-600">
          現在の記録（{formatDateJa(date)}）：
          {current
            ? `${formatTimeJa(current.clock_in)}〜${current.clock_out ? formatTimeJa(current.clock_out) : "退勤なし"}`
            : "記録なし（打刻漏れ）"}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={ui.label}>正しい出勤</span>
            <input
              type="time"
              name="clock_in"
              required
              defaultValue={current ? formatTimeJa(current.clock_in) : ""}
              className={ui.input}
            />
          </label>
          <label>
            <span className={ui.label}>正しい退勤</span>
            <input
              type="time"
              name="clock_out"
              required
              defaultValue={current?.clock_out ? formatTimeJa(current.clock_out) : ""}
              className={ui.input}
            />
          </label>
        </div>
        <label className="block">
          <span className={ui.label}>理由</span>
          <textarea name="reason" required maxLength={500} rows={3} placeholder="例：退勤ボタンの押し忘れ" className={ui.input} />
        </label>
      </ActionForm>
    </section>
  );
}

async function MyCorrections() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("correction_requests")
    .select("id, work_date, requested_clock_in, requested_clock_out, reason, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  const requests = data ?? [];

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">自分の申請</h2>
      {requests.length === 0 ? (
        <p className={`${ui.card} ${ui.muted}`}>申請はまだありません。</p>
      ) : (
        <ul className="space-y-2">
          {requests.map((r) => (
            <li key={r.id} className={ui.card}>
              <div className="flex items-center justify-between">
                <p className="font-semibold">{formatDateJa(r.work_date)}</p>
                <CorrectionStatusBadge status={r.status} />
              </div>
              <p className="text-sm">
                申請内容：{formatTimeJa(r.requested_clock_in)}〜{formatTimeJa(r.requested_clock_out)}
              </p>
              <p className="text-sm text-slate-600">理由：{r.reason}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
