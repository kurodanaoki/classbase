"use server";
// S-04 代講掲示板のサーバー処理

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, succeed, toUserMessage, type ActionResult } from "@/lib/errors";

/** 欠勤を登録し、代講募集として掲示する（担当講師本人のみ。RLS で確認される） */
export async function postAbsence(
  placementId: string,
  _prev: ActionResult,
  _formData: FormData,
): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  // requested_by は DB の既定値（auth.uid()）で自分になる
  const { error } = await supabase.from("substitution_requests").insert({ placement_id: placementId });
  if (error) return fail(toUserMessage(error));

  refresh();
  return succeed("欠勤を登録し、代講募集を掲示しました。");
}

/**
 * 「代講可能」を選ぶ（先着1名で確定）。
 * 判定は DB の関数 claim_substitution が1つの UPDATE 文で行うので、同時に押されても確定は1人だけ。
 */
export async function claimSubstitution(
  requestId: string,
  _prev: ActionResult,
  _formData: FormData,
): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_substitution", { p_request_id: requestId });
  if (error) {
    refresh(); // 先を越された場合も、最新の掲示板を表示し直す
    return fail(toUserMessage(error));
  }

  refresh();
  return succeed("代講が確定しました。講師配置に反映されています。");
}
