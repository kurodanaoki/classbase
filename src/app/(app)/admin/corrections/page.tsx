// S-09 修正申請の承認（職員のみ）：修正申請を承認・却下する
//   承認したときだけ勤怠に反映される（要件 3.3.5、5.2）
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateJa, formatTimeJa } from "@/lib/date";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { Loading } from "@/components/loading";
import { CorrectionStatusBadge } from "@/components/correction-status-badge";
import { reviewCorrection } from "./actions";

export const metadata: Metadata = { title: "修正申請の承認 | ClassBase" };

export default function AdminCorrectionsPage() {
  return (
    <main className={ui.pageWide}>
      <h1 className={ui.h1}>修正申請の承認</h1>
      <Suspense fallback={<Loading />}>
        <CorrectionReview />
      </Suspense>
    </main>
  );
}

async function CorrectionReview() {
  const user = await requireAdmin();
  const supabase = await createClient();

  // 取得する列。型推論のため1つの文字列で書く（+ でつなぐと列名の型情報が失われる）
  const columns =
    "id, user_id, work_date, requested_clock_in, requested_clock_out, reason, status, reviewed_at, applicant:profiles!correction_requests_user_id_fkey(name, user_number), reviewer:profiles!correction_requests_reviewer_id_fkey(name), attendance:attendances(clock_in, clock_out)" as const;

  const [pendingResult, doneResult] = await Promise.all([
    supabase.from("correction_requests").select(columns).eq("status", "pending").order("created_at"),
    supabase
      .from("correction_requests")
      .select(columns)
      .neq("status", "pending")
      .order("reviewed_at", { ascending: false })
      .limit(20),
  ]);
  const pending = pendingResult.data ?? [];
  const done = doneResult.data ?? [];

  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">申請中（{pending.length}件）</h2>
        {pending.length === 0 ? (
          <p className={`${ui.card} ${ui.muted}`}>申請中の修正はありません。</p>
        ) : (
          <ul className="space-y-3">
            {pending.map((r) => (
              <li key={r.id} className={`${ui.card} space-y-2`}>
                <p className="font-semibold">
                  {r.applicant?.user_number} {r.applicant?.name} ／ {formatDateJa(r.work_date)}
                </p>
                <dl className="grid grid-cols-[6rem_1fr] gap-y-1 text-sm">
                  <dt className="text-slate-500">現在の記録</dt>
                  <dd>
                    {r.attendance
                      ? `${formatTimeJa(r.attendance.clock_in)}〜${r.attendance.clock_out ? formatTimeJa(r.attendance.clock_out) : "退勤なし"}`
                      : "記録なし（打刻漏れ）"}
                  </dd>
                  <dt className="text-slate-500">申請内容</dt>
                  <dd className="font-semibold">
                    {formatTimeJa(r.requested_clock_in)}〜{formatTimeJa(r.requested_clock_out)}
                  </dd>
                  <dt className="text-slate-500">理由</dt>
                  <dd>{r.reason}</dd>
                </dl>
                {r.user_id === user.id ? (
                  <p className={ui.muted}>自分の申請は、別の職員が処理します。</p>
                ) : (
                  <div className="flex gap-2">
                    <ActionForm
                      action={reviewCorrection.bind(null, r.id, true)}
                      submitLabel="承認"
                      pendingLabel="処理中…"
                    />
                    <ActionForm
                      action={reviewCorrection.bind(null, r.id, false)}
                      submitLabel="却下"
                      pendingLabel="処理中…"
                      buttonClassName={ui.btnSecondary}
                      confirmMessage="この申請を却下します。よろしいですか？"
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">処理済み（最近20件）</h2>
        {done.length === 0 ? (
          <p className={`${ui.card} ${ui.muted}`}>処理済みの申請はありません。</p>
        ) : (
          <ul className="space-y-2">
            {done.map((r) => (
              <li key={r.id} className={`${ui.card} flex flex-wrap items-center justify-between gap-2 text-sm`}>
                <span>
                  {r.applicant?.name} ／ {formatDateJa(r.work_date)} ／ {formatTimeJa(r.requested_clock_in)}〜
                  {formatTimeJa(r.requested_clock_out)}
                </span>
                <span className="flex items-center gap-2">
                  <CorrectionStatusBadge status={r.status} />
                  <span className="text-slate-500">処理：{r.reviewer?.name}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
