"use client";
// 代講募集の変更をリアルタイムで受け取り、掲示板を最新の状態に描き直す部品（画面には何も表示しない）。
//   要件 3.3.4 受け入れ条件「代講が確定した時点で、他の講師の画面からその募集が表示されなくなること」
//   → 誰かが確定すると DB の変更が Supabase Realtime で全員のブラウザに届き、
//     router.refresh() でサーバーから一覧を取り直す（確定した募集は一覧から消える）。

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function RealtimeRefresh() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("substitution-board")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "substitution_requests" },
        () => router.refresh(),
      )
      // 購読の準備が整う前（ページを開いた直後や、通信が切れていた間）の変更は通知されない。
      // 準備完了の合図（system の ok）が届いたら一覧を取り直し、見逃した変更を反映する。
      .on("system", {}, (payload) => {
        if (payload.status === "ok") router.refresh();
      })
      .subscribe();

    // 画面を離れたら購読をやめる
    return () => {
      supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
