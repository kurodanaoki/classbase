// S-08 配置の作成・編集：1件の編集（Zoom の URL もここで確認・変更する）
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { trimSeconds } from "@/lib/date";
import { ui } from "@/lib/ui";
import { ActionForm } from "@/components/action-form";
import { Loading } from "@/components/loading";
import { updatePlacement } from "../actions";
import { PlacementFields } from "../placement-fields";

export const metadata: Metadata = { title: "配置の編集 | ClassBase" };

export default function EditPlacementPage({ params }: PageProps<"/admin/placements/[id]">) {
  return (
    <main className={ui.pageWide}>
      <h1 className={ui.h1}>配置の編集</h1>
      <Suspense fallback={<Loading />}>
        <EditPlacement params={params} />
      </Suspense>
    </main>
  );
}

async function EditPlacement({ params }: { params: PageProps<"/admin/placements/[id]">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [placementResult, meetingResult, teachersResult] = await Promise.all([
    supabase
      .from("placements")
      .select("id, lesson_date, start_time, end_time, lesson_name, teacher_id")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("placement_meetings").select("join_url").eq("placement_id", id).maybeSingle(),
    supabase.from("profiles").select("id, name, user_number").eq("category", "teacher").order("user_number"),
  ]);

  const placement = placementResult.data;
  if (!placement) notFound();

  return (
    <>
      <Link href={`/admin/placements?date=${placement.lesson_date}`} className="text-sm text-teal-700 underline">
        ← 一覧に戻る
      </Link>
      <section className={ui.card}>
        <ActionForm action={updatePlacement.bind(null, placement.id)} submitLabel="保存する" className="space-y-3">
          <PlacementFields
            teachers={teachersResult.data ?? []}
            defaults={{
              lesson_date: placement.lesson_date,
              start_time: trimSeconds(placement.start_time),
              end_time: trimSeconds(placement.end_time),
              lesson_name: placement.lesson_name,
              teacher_id: placement.teacher_id,
              join_url: meetingResult.data?.join_url ?? "",
            }}
          />
          <p className={ui.muted}>
            担当講師を変更すると、この授業の「募集中」の代講募集は取り下げられます。
          </p>
        </ActionForm>
      </section>
    </>
  );
}
