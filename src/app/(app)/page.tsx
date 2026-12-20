// S-02 ダッシュボード（ログイン直後に表示される画面）
// フェーズ1では枠だけ。本日の担当と Zoom 起動はフェーズ2・3で追加する。
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { formatDateJa, todayInTokyo } from "@/lib/date";

export default function DashboardPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      {/*
        Next.js 16 の Cache Components では、Cookie などリクエストごとに変わる情報を読む部品を
        <Suspense> で囲む決まりがある。囲んだ部分は準備ができ次第、後から表示される。
      */}
      <Suspense fallback={<p className="text-slate-500">読み込み中…</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

async function DashboardContent() {
  const user = await getCurrentUser();
  const today = todayInTokyo();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">{formatDateJa(today)}</p>
        <h1 className="text-2xl font-bold">{user.name} さん</h1>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">本日の担当</h2>
        <p className="mt-2 text-sm text-slate-500">（講師配置はフェーズ2で表示します）</p>
      </section>
    </div>
  );
}
