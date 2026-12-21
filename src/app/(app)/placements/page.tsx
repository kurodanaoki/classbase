// S-03 講師配置：日付を指定して、その日の講師配置（全体）を閲覧する
//   要件 3.3.3「講師は自分の担当だけでなく、全体の配置も閲覧できる」
//   要件 3.3.2「（Zoom の会議情報は）講師配置と同じ画面に一覧表示しない」
//     → この画面では placement_meetings を一切読まない。
import { Suspense } from "react";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isIsoDate, trimSeconds } from "@/lib/date";
import { getTodayInTokyo } from "@/lib/today";
import { ui } from "@/lib/ui";
import { DateNav } from "@/components/date-nav";
import { Loading } from "@/components/loading";

export const metadata: Metadata = { title: "講師配置 | ClassBase" };

export default function PlacementsPage({ searchParams }: PageProps<"/placements">) {
  return (
    <main className={ui.page}>
      <h1 className={ui.h1}>講師配置</h1>
      <Suspense fallback={<Loading />}>
        <PlacementList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function PlacementList({ searchParams }: { searchParams: PageProps<"/placements">["searchParams"] }) {
  const params = await searchParams;
  const dateParam = typeof params.date === "string" ? params.date : undefined;
  const date = isIsoDate(dateParam) ? dateParam : await getTodayInTokyo(); // 指定が無ければ今日

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: placements, error } = await supabase
    .from("placements")
    .select(
      "id, start_time, end_time, lesson_name, teacher_id, teacher:profiles!placements_teacher_id_fkey(name), substitution_requests(status)",
    )
    .eq("lesson_date", date)
    .order("start_time")
    .order("lesson_name");

  return (
    <>
      <DateNav basePath="/placements" date={date} />

      {error ? (
        <p role="alert" className="text-red-700">講師配置を読み込めませんでした。</p>
      ) : placements.length === 0 ? (
        <p className={`${ui.card} ${ui.muted}`}>この日の講師配置はありません。</p>
      ) : (
        <ul className="space-y-2">
          {placements.map((p) => {
            const isMine = p.teacher_id === user.id;
            const isRecruiting = p.substitution_requests.some((s) => s.status === "open");
            return (
              <li
                key={p.id}
                className={`${ui.card} ${isMine ? "border-teal-500 ring-1 ring-teal-500" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm text-slate-500">
                      {trimSeconds(p.start_time)}〜{trimSeconds(p.end_time)}
                    </p>
                    <p className="font-semibold">{p.lesson_name}</p>
                  </div>
                  <div className="text-right">
                    <p>{p.teacher?.name}</p>
                    {isMine && <span className={`${ui.badge} bg-teal-100 text-teal-800`}>あなたの担当</span>}
                    {isRecruiting && (
                      <span className={`${ui.badge} ml-1 bg-amber-100 text-amber-800`}>代講募集中</span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
