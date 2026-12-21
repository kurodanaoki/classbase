// S-02 ダッシュボード（ログイン直後に表示される画面）
//   要件 3.3.3 受け入れ条件「ログイン後、追加の操作なしに自分の当日の担当が確認できること」
//   要件 3.3.2「担当する授業の一覧から、該当する Zoom をボタン操作で起動する」
//   要件 4.3  「ダッシュボードは優先して軽量に保つ」→ 問い合わせは小さく、並列に行う
import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateJa, formatTimeJa, trimSeconds } from "@/lib/date";
import { getTodayInTokyo } from "@/lib/today";
import { ui } from "@/lib/ui";
import { Loading } from "@/components/loading";

export default function DashboardPage() {
  return (
    <main className={ui.page}>
      {/*
        Next.js 16 の Cache Components では、Cookie などリクエストごとに変わる情報を読む部品を
        <Suspense> で囲む決まりがある。囲んだ部分は準備ができ次第、後から表示される。
      */}
      <Suspense fallback={<Loading />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

async function DashboardContent() {
  const user = await getCurrentUser();
  const today = await getTodayInTokyo();
  const supabase = await createClient();

  // 1. 今日の自分の担当  2. 今日の勤怠  を同時に問い合わせる
  const [placementsResult, attendanceResult] = await Promise.all([
    supabase
      .from("placements")
      .select("id, start_time, end_time, lesson_name")
      .eq("lesson_date", today)
      .eq("teacher_id", user.id)
      .order("start_time"),
    supabase
      .from("attendances")
      .select("clock_in, clock_out")
      .eq("user_id", user.id)
      .eq("work_date", today)
      .maybeSingle(),
  ]);

  const placements = placementsResult.data ?? [];

  // Zoom 情報が登録済みかどうかだけを調べる（URL そのものは取得しない）。
  // RLS により、自分が担当の授業の行しか返らない。
  const { data: meetings } =
    placements.length > 0
      ? await supabase
          .from("placement_meetings")
          .select("placement_id")
          .in("placement_id", placements.map((p) => p.id))
      : { data: [] };
  const hasMeeting = new Set((meetings ?? []).map((m) => m.placement_id));

  const attendance = attendanceResult.data;

  return (
    <>
      <div>
        <p className={ui.muted}>{formatDateJa(today)}</p>
        <h1 className={ui.h1}>{user.name} さん</h1>
      </div>

      {/* 本日の担当 */}
      <section aria-labelledby="today-heading" className="space-y-3">
        <h2 id="today-heading" className="text-lg font-semibold">
          本日の担当
        </h2>
        {placements.length === 0 ? (
          <p className={`${ui.card} ${ui.muted}`}>本日の担当授業はありません。</p>
        ) : (
          <ul className="space-y-3">
            {placements.map((p) => (
              <li key={p.id} className={`${ui.card} flex items-center justify-between gap-3`}>
                <div>
                  <p className="text-sm text-slate-500">
                    {trimSeconds(p.start_time)}〜{trimSeconds(p.end_time)}
                  </p>
                  <p className="text-lg font-semibold">{p.lesson_name}</p>
                </div>
                {hasMeeting.has(p.id) ? (
                  // URL は持たせず、サーバーの /zoom/[id] を経由して開く（ページに会議情報を載せない）
                  <a
                    href={`/zoom/${p.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${ui.btnPrimary} shrink-0`}
                  >
                    Zoom を起動
                  </a>
                ) : (
                  <span className={`${ui.muted} shrink-0`}>Zoom 未設定</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 本日の勤怠（打刻画面への入口） */}
      <section className={`${ui.card} flex items-center justify-between gap-3`}>
        <div>
          <h2 className="font-semibold">本日の勤怠</h2>
          <p className={ui.muted}>
            {!attendance
              ? "未出勤"
              : !attendance.clock_out
                ? `勤務中（出勤 ${formatTimeJa(attendance.clock_in)}）`
                : `退勤済み（${formatTimeJa(attendance.clock_in)}〜${formatTimeJa(attendance.clock_out)}）`}
          </p>
        </div>
        <Link href="/attendance" className={`${ui.btnSecondary} shrink-0`}>
          打刻へ
        </Link>
      </section>
    </>
  );
}
