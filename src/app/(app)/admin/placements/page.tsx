// S-08 配置の作成・編集（職員のみ。PC での利用を想定）
//   要件 3.1「職員が講師配置を登録・変更する」
//   Zoom の URL は一覧に並べない（要件 3.3.2）。一覧では「設定済み／未設定」だけを示し、
//   URL の確認・変更は1件ずつの編集画面で行う。
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isIsoDate, trimSeconds } from "@/lib/date";
import { getTodayInTokyo } from "@/lib/today";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { DateNav } from "@/components/date-nav";
import { Loading } from "@/components/loading";
import { createPlacement, deletePlacement } from "./actions";
import { PlacementFields } from "./placement-fields";

export const metadata: Metadata = { title: "配置の作成・編集 | ClassBase" };

export default function AdminPlacementsPage({ searchParams }: PageProps<"/admin/placements">) {
  return (
    <main className={ui.pageWide}>
      <h1 className={ui.h1}>配置の作成・編集</h1>
      <Suspense fallback={<Loading />}>
        <AdminPlacements searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AdminPlacements({
  searchParams,
}: {
  searchParams: PageProps<"/admin/placements">["searchParams"];
}) {
  await requireAdmin();
  const params = await searchParams;
  const dateParam = typeof params.date === "string" ? params.date : undefined;
  const date = isIsoDate(dateParam) ? dateParam : await getTodayInTokyo();

  const supabase = await createClient();
  const [placementsResult, teachersResult] = await Promise.all([
    supabase
      .from("placements")
      .select(
        "id, start_time, end_time, lesson_name, teacher:profiles!placements_teacher_id_fkey(name), placement_meetings(placement_id), substitution_requests(status)",
      )
      .eq("lesson_date", date)
      .order("start_time")
      .order("lesson_name"),
    supabase.from("profiles").select("id, name, user_number").eq("category", "teacher").order("user_number"),
  ]);
  const placements = placementsResult.data ?? [];
  const teachers = teachersResult.data ?? [];

  return (
    <>
      <DateNav basePath="/admin/placements" date={date} />

      <section className={ui.card}>
        <h2 className="mb-3 font-semibold">新しい配置を登録</h2>
        {/* key に日付を入れて、日付を切り替えたら入力欄の初期値も切り替わるようにする */}
        <ActionForm key={date} action={createPlacement} submitLabel="登録する" className="space-y-3">
          <PlacementFields teachers={teachers} defaults={{ lesson_date: date }} />
        </ActionForm>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">この日の配置（{placements.length}件）</h2>
        {placements.length === 0 ? (
          <p className={`${ui.card} ${ui.muted}`}>この日の講師配置はありません。</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">時間</th>
                  <th className="px-3 py-2">授業名</th>
                  <th className="px-3 py-2">担当講師</th>
                  <th className="px-3 py-2">Zoom</th>
                  <th className="px-3 py-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {placements.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-2 whitespace-nowrap">
                      {trimSeconds(p.start_time)}〜{trimSeconds(p.end_time)}
                    </td>
                    <td className="px-3 py-2">{p.lesson_name}</td>
                    <td className="px-3 py-2">
                      {p.teacher?.name}
                      {p.substitution_requests.some((s) => s.status === "open") && (
                        <span className={`${ui.badge} ml-1 bg-amber-100 text-amber-800`}>代講募集中</span>
                      )}
                    </td>
                    <td className="px-3 py-2">{p.placement_meetings ? "設定済み" : "未設定"}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <Link href={`/admin/placements/${p.id}`} className={ui.btnSecondary + " !px-3 !py-2 text-sm"}>
                          編集
                        </Link>
                        <ActionForm
                          action={deletePlacement.bind(null, p.id)}
                          submitLabel="削除"
                          pendingLabel="削除中…"
                          buttonClassName={ui.btnDanger}
                          confirmMessage={`${trimSeconds(p.start_time)} ${p.lesson_name} を削除します。よろしいですか？`}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
