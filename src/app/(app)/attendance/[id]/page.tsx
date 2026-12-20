// S-06 勤怠内訳の登録：勤務時間のうち、どの時間帯が事務・授業・休憩かを後日割り振る。交通費もここで登録する。
//   要件 3.3.5 第2段階、交通費
//   出勤・退勤の時刻はこの画面では変更できない（修正は S-07 の申請 → 職員の承認）。
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateJa, formatMinutes, formatTimeJa, minutesBetween } from "@/lib/date";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { Loading } from "@/components/loading";
import { addBreakdown, deleteBreakdown, setTransportFee } from "../actions";

export const metadata: Metadata = { title: "勤怠内訳の登録 | ClassBase" };

const KIND_LABELS = { office: "事務", lesson: "授業", break: "休憩" } as const;

export default function AttendanceDetailPage({ params }: PageProps<"/attendance/[id]">) {
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>勤怠内訳の登録</h1>
      <Suspense fallback={<Loading />}>
        <AttendanceDetail params={params} />
      </Suspense>
    </main>
  );
}

async function AttendanceDetail({ params }: { params: PageProps<"/attendance/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const supabase = await createClient();

  // RLS により、本人か職員でなければ行が返らない（→ 404）
  const { data: attendance } = await supabase
    .from("attendances")
    .select(
      "id, user_id, work_date, clock_in, clock_out, transport_fee, owner:profiles!attendances_user_id_fkey(name), attendance_breakdowns(id, start_at, end_at, kind)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!attendance) notFound();

  const isOwner = attendance.user_id === user.id; // 内訳・交通費を編集できるのは本人だけ
  const breakdowns = [...attendance.attendance_breakdowns].sort((a, b) => a.start_at.localeCompare(b.start_at));

  // 区分ごとの合計と、まだ割り振っていない時間
  const worked = attendance.clock_out ? minutesBetween(attendance.clock_in, attendance.clock_out) : 0;
  const totals = { office: 0, lesson: 0, break: 0 };
  for (const b of breakdowns) totals[b.kind] += minutesBetween(b.start_at, b.end_at);
  const unassigned = worked - totals.office - totals.lesson - totals.break;

  return (
    <>
      <Link href="/attendance" className="text-sm text-teal-700 underline">
        ← 勤怠一覧に戻る
      </Link>

      <section className={ui.card}>
        {!isOwner && <p className="mb-1 text-sm text-slate-500">{attendance.owner?.name} さんの勤怠（閲覧のみ）</p>}
        <p className="text-lg font-semibold">{formatDateJa(attendance.work_date)}</p>
        <p>
          出勤 {formatTimeJa(attendance.clock_in)} ／ 退勤 {attendance.clock_out ? formatTimeJa(attendance.clock_out) : "—（勤務中）"}
          {attendance.clock_out && `（${formatMinutes(worked)}）`}
        </p>
        {isOwner && (
          <p className="mt-2 text-sm">
            <Link href={`/attendance/corrections?date=${attendance.work_date}`} className="text-teal-700 underline">
              この日の打刻を修正申請する
            </Link>
          </p>
        )}
      </section>

      {/* 交通費 */}
      <section className={ui.card}>
        <h2 className="mb-2 font-semibold">交通費</h2>
        {isOwner ? (
          <ActionForm action={setTransportFee.bind(null, attendance.id)} submitLabel="保存" className="flex items-end gap-2">
            <label className="flex-1">
              <span className="sr-only">交通費（円）</span>
              <input
                type="number"
                name="transport_fee"
                min={0}
                max={100000}
                step={1}
                inputMode="numeric"
                placeholder="例：480"
                defaultValue={attendance.transport_fee ?? ""}
                className={ui.input}
              />
            </label>
            <span className="pb-3">円</span>
          </ActionForm>
        ) : (
          <p>{attendance.transport_fee === null ? "未登録" : `${attendance.transport_fee.toLocaleString()} 円`}</p>
        )}
      </section>

      {/* 内訳 */}
      <section className={`${ui.card} space-y-3`}>
        <h2 className="font-semibold">内訳</h2>
        {attendance.clock_out ? (
          <p className={ui.muted}>
            事務 {formatMinutes(totals.office)} ／ 授業 {formatMinutes(totals.lesson)} ／ 休憩 {formatMinutes(totals.break)}
            {unassigned > 0 && <span className="text-amber-700"> ／ 未割り当て {formatMinutes(unassigned)}</span>}
          </p>
        ) : (
          <p className={ui.muted}>退勤を記録すると内訳を登録できます。</p>
        )}

        {breakdowns.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {breakdowns.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {formatTimeJa(b.start_at)}〜{formatTimeJa(b.end_at)}{" "}
                  <span className={`${ui.badge} bg-slate-100 text-slate-700`}>{KIND_LABELS[b.kind]}</span>
                </span>
                {isOwner && (
                  <ActionForm
                    action={deleteBreakdown.bind(null, b.id)}
                    submitLabel="削除"
                    pendingLabel="削除中…"
                    buttonClassName={ui.btnDanger}
                  />
                )}
              </li>
            ))}
          </ul>
        )}

        {isOwner && attendance.clock_out && (
          <ActionForm
            action={addBreakdown.bind(null, attendance.id, attendance.work_date)}
            submitLabel="内訳を追加"
            className="space-y-3 border-t border-slate-100 pt-3"
          >
            <div className="grid grid-cols-3 gap-2">
              <label>
                <span className={ui.label}>区分</span>
                <select name="kind" required defaultValue="lesson" className={ui.input}>
                  <option value="office">事務</option>
                  <option value="lesson">授業</option>
                  <option value="break">休憩</option>
                </select>
              </label>
              <label>
                <span className={ui.label}>開始</span>
                <input type="time" name="start" required defaultValue={formatTimeJa(attendance.clock_in)} className={ui.input} />
              </label>
              <label>
                <span className={ui.label}>終了</span>
                <input type="time" name="end" required defaultValue={formatTimeJa(attendance.clock_out)} className={ui.input} />
              </label>
            </div>
          </ActionForm>
        )}
      </section>
    </>
  );
}
