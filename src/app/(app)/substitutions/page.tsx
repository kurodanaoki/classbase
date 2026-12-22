// S-04 代講掲示板：代講募集を確認し、立候補する（欠勤の登録＝募集の掲示もここで行う）
//   要件 3.3.4、業務フロー 2.1.4
import { Suspense } from "react";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, formatDateJa, trimSeconds } from "@/lib/date";
import { getTodayInTokyo } from "@/lib/today";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { Loading } from "@/components/loading";
import { claimSubstitution, postAbsence } from "./actions";
import { RealtimeRefresh } from "./realtime-refresh";

export const metadata: Metadata = { title: "代講掲示板 | ClassBase" };

/** 欠勤を登録できる範囲（今日から何日先まで表示するか） */
const ABSENCE_WINDOW_DAYS = 14;

export default function SubstitutionsPage() {
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>代講掲示板</h1>
      <RealtimeRefresh />
      <Suspense fallback={<Loading />}>
        <SubstitutionBoard />
      </Suspense>
    </main>
  );
}

async function SubstitutionBoard() {
  const user = await getCurrentUser();
  const isTeacher = user.category === "teacher";
  const today = await getTodayInTokyo();
  const supabase = await createClient();

  const placementColumns = "id, lesson_date, start_time, end_time, lesson_name";

  const [openResult, mineResult, claimedResult] = await Promise.all([
    // 1. 募集中の代講（今日以降の授業）。!inner で「授業の日付」による絞り込みができる
    supabase
      .from("substitution_requests")
      .select(
        `id, requested_by, placement:placements!inner(${placementColumns}), requester:profiles!substitution_requests_requested_by_fkey(name)`,
      )
      .eq("status", "open")
      .gte("placement.lesson_date", today)
      .order("created_at"),
    // 2. 自分の今後の担当（欠勤の登録用）
    isTeacher
      ? supabase
          .from("placements")
          .select(`${placementColumns}, substitution_requests(status)`)
          .eq("teacher_id", user.id)
          .gte("lesson_date", today)
          .lte("lesson_date", addDays(today, ABSENCE_WINDOW_DAYS))
          .order("lesson_date")
          .order("start_time")
      : Promise.resolve({ data: [] }),
    // 3. 自分が確定した代講（今日以降）
    supabase
      .from("substitution_requests")
      .select(`id, placement:placements!inner(${placementColumns})`)
      .eq("status", "filled")
      .eq("filled_by", user.id)
      .gte("placement.lesson_date", today),
  ]);

  // 授業の日時順に並べる
  const byLesson = (a: { lesson_date: string; start_time: string }, b: { lesson_date: string; start_time: string }) =>
    `${a.lesson_date}${a.start_time}`.localeCompare(`${b.lesson_date}${b.start_time}`);
  const openRequests = (openResult.data ?? []).sort((a, b) => byLesson(a.placement, b.placement));
  const claimed = (claimedResult.data ?? []).sort((a, b) => byLesson(a.placement, b.placement));
  const myPlacements = mineResult.data ?? [];

  // 同じ日で時間帯が重なる担当があるか（"19:00:00" の形なので、文字のまま大小を比べられる）。
  // ここは案内のための判定。本当の守りは、データベースの制約 placements_teacher_no_overlap
  const isBusyAt = (lesson: { lesson_date: string; start_time: string; end_time: string }) =>
    myPlacements.some(
      (p) =>
        p.lesson_date === lesson.lesson_date && p.start_time < lesson.end_time && lesson.start_time < p.end_time,
    );

  return (
    <>
      {/* 募集中の代講 */}
      <section aria-labelledby="open-heading" className="space-y-3">
        <h2 id="open-heading" className="text-lg font-semibold">
          募集中の代講
        </h2>
        {openRequests.length === 0 ? (
          <p className={`${ui.card} ${ui.muted}`}>現在、募集中の代講はありません。</p>
        ) : (
          <ul className="space-y-3">
            {openRequests.map((r) => (
              <li key={r.id} className={ui.card}>
                <LessonSummary placement={r.placement} />
                <p className="mt-1 text-sm text-slate-600">欠勤：{r.requester?.name}</p>
                <div className="mt-3">
                  {r.requested_by === user.id ? (
                    <p className={ui.muted}>あなたの欠勤です。代講が決まるまでお待ちください。</p>
                  ) : isTeacher && isBusyAt(r.placement) ? (
                    <p className={ui.muted}>同じ時間帯に担当の授業があるため、立候補できません。</p>
                  ) : isTeacher ? (
                    <ActionForm
                      action={claimSubstitution.bind(null, r.id)}
                      submitLabel="代講可能"
                      pendingLabel="確定中…"
                      buttonClassName={`${ui.btnPrimary} w-full`}
                      confirmMessage={`${formatDateJa(r.placement.lesson_date)} ${trimSeconds(r.placement.start_time)} ${r.placement.lesson_name} の代講を引き受けます。よろしいですか？`}
                    />
                  ) : (
                    <p className={ui.muted}>代講に立候補できるのは講師のみです。</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 自分が確定した代講 */}
      {claimed.length > 0 && (
        <section aria-labelledby="claimed-heading" className="space-y-3">
          <h2 id="claimed-heading" className="text-lg font-semibold">
            あなたが引き受けた代講
          </h2>
          <ul className="space-y-2">
            {claimed.map((r) => (
              <li key={r.id} className={`${ui.card} border-teal-500`}>
                <LessonSummary placement={r.placement} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 欠勤の登録（講師のみ） */}
      {isTeacher && (
        <section aria-labelledby="absence-heading" className="space-y-3">
          <h2 id="absence-heading" className="text-lg font-semibold">
            欠勤の登録
          </h2>
          <p className={ui.muted}>欠勤する授業を登録すると、代講募集として掲示されます（{ABSENCE_WINDOW_DAYS}日先まで）。</p>
          {myPlacements.length === 0 ? (
            <p className={`${ui.card} ${ui.muted}`}>今後の担当授業はありません。</p>
          ) : (
            <ul className="space-y-2">
              {myPlacements.map((p) => {
                const recruiting = p.substitution_requests.some((s) => s.status === "open");
                return (
                  <li key={p.id} className={`${ui.card} flex items-center justify-between gap-3`}>
                    <LessonSummary placement={p} />
                    {recruiting ? (
                      <span className={`${ui.badge} shrink-0 bg-amber-100 text-amber-800`}>募集中</span>
                    ) : (
                      <ActionForm
                        action={postAbsence.bind(null, p.id)}
                        submitLabel="欠勤を登録"
                        pendingLabel="登録中…"
                        buttonClassName={`${ui.btnSecondary} shrink-0`}
                        confirmMessage={`${formatDateJa(p.lesson_date)} ${trimSeconds(p.start_time)} ${p.lesson_name} を欠勤として登録し、代講を募集します。よろしいですか？`}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

/** 授業の日時と名前の表示 */
function LessonSummary({
  placement,
}: {
  placement: { lesson_date: string; start_time: string; end_time: string; lesson_name: string };
}) {
  return (
    <div>
      <p className="text-sm text-slate-500">
        {formatDateJa(placement.lesson_date)} {trimSeconds(placement.start_time)}〜{trimSeconds(placement.end_time)}
      </p>
      <p className="font-semibold">{placement.lesson_name}</p>
    </div>
  );
}
