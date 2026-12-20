"use server";
// S-09 修正申請の承認のサーバー処理

import { refresh } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, succeed, toUserMessage, type ActionResult } from "@/lib/errors";

/** 承認（approve = true）または却下（false）。勤怠への反映は DB の関数 review_correction が行う */
export async function reviewCorrection(
  requestId: string,
  approve: boolean,
  _prev: ActionResult,
  _formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_correction", { p_request_id: requestId, p_approve: approve });
  if (error) return fail(toUserMessage(error));
  refresh();
  return succeed(approve ? "承認し、勤怠に反映しました。" : "却下しました。");
}
