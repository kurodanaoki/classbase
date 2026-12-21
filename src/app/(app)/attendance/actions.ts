"use server";
// 勤怠（S-05 打刻、S-06 内訳・交通費、S-07 修正申請）のサーバー処理。
// 出勤・退勤・交通費は DB の関数を呼ぶだけ。勤怠テーブルを直接書き換える処理はここにも無い。

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isHourMinute, isIsoDate, todayInTokyo, toTokyoTimestamp } from "@/lib/date";
import { fail, succeed, toUserMessage, type ActionResult } from "@/lib/errors";

// ---------------------------------------------------------------------
// S-05 打刻：ボタン1回で完結（要件 3.3.5 第1段階）
// ---------------------------------------------------------------------

export async function clockIn(_prev: ActionResult, _formData: FormData): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("clock_in"); // 時刻は DB サーバーの現在時刻
  if (error) return fail(toUserMessage(error));
  refresh();
  return succeed("出勤を記録しました。");
}

export async function clockOut(_prev: ActionResult, _formData: FormData): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("clock_out");
  if (error) return fail(toUserMessage(error));
  refresh();
  return succeed("退勤を記録しました。お疲れさまでした。内訳は後日登録できます。");
}

// ---------------------------------------------------------------------
// S-06 勤怠内訳の登録・交通費（要件 3.3.5 第2段階）
// ---------------------------------------------------------------------

export async function setTransportFee(
  attendanceId: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  await getCurrentUser();
  const raw = String(formData.get("transport_fee") ?? "").trim();
  // 空欄なら「未登録」に戻す
  const fee = raw === "" ? null : Number(raw);
  if (fee !== null && (!Number.isInteger(fee) || fee < 0 || fee > 100000)) {
    return fail("交通費は 0〜100,000 円の整数で入力してください。");
  }

  const supabase = await createClient();
  // 自動生成の型は「関数の引数が NULL を受け取れるか」を表せないため、p_fee が number になっている。
  // SQL の set_transport_fee は NULL（＝未登録に戻す）も受け付けるので、ここで型を合わせる。
  const { error } = await supabase.rpc("set_transport_fee", { p_attendance_id: attendanceId, p_fee: fee as number });
  if (error) return fail(toUserMessage(error));
  refresh();
  return succeed("交通費を保存しました。");
}

const BREAKDOWN_KINDS = ["office", "lesson", "break"] as const;
type BreakdownKind = (typeof BREAKDOWN_KINDS)[number];

export async function addBreakdown(
  attendanceId: string,
  workDate: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  await getCurrentUser();
  const kind = String(formData.get("kind") ?? "") as BreakdownKind;
  const start = String(formData.get("start") ?? "");
  const end = String(formData.get("end") ?? "");

  if (!BREAKDOWN_KINDS.includes(kind)) return fail("区分を選んでください。");
  if (!isHourMinute(start) || !isHourMinute(end)) return fail("開始・終了時刻を入力してください。");
  if (end <= start) return fail("終了時刻は開始時刻より後にしてください。");

  const supabase = await createClient();
  // 「出勤〜退勤の範囲内か」「他の内訳と重ならないか」は DB の制約・トリガーが確認する
  const { error } = await supabase.from("attendance_breakdowns").insert({
    attendance_id: attendanceId,
    kind,
    start_at: toTokyoTimestamp(workDate, start),
    end_at: toTokyoTimestamp(workDate, end),
  });
  if (error) return fail(toUserMessage(error));
  refresh();
  return succeed("内訳を追加しました。");
}

export async function deleteBreakdown(
  breakdownId: string,
  _prev: ActionResult,
  _formData: FormData,
): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("attendance_breakdowns")
    .delete({ count: "exact" })
    .eq("id", breakdownId);
  if (error) return fail(toUserMessage(error));
  if (count === 0) return fail("削除できませんでした。");
  refresh();
  return succeed("内訳を削除しました。");
}

// ---------------------------------------------------------------------
// S-07 修正申請：打刻の誤り・漏れを申請する（反映は職員の承認後）
// ---------------------------------------------------------------------

export async function submitCorrection(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  const workDate = String(formData.get("work_date") ?? "");
  const clockIn = String(formData.get("clock_in") ?? "");
  const clockOut = String(formData.get("clock_out") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!isIsoDate(workDate)) return fail("勤務日を入力してください。");
  if (workDate > todayInTokyo()) return fail("未来の日付は申請できません。");
  if (!isHourMinute(clockIn) || !isHourMinute(clockOut)) return fail("正しい出勤・退勤時刻を入力してください。");
  if (clockOut <= clockIn) return fail("退勤時刻は出勤時刻より後にしてください。");
  if (reason === "" || reason.length > 500) return fail("理由を500文字以内で入力してください。");

  const supabase = await createClient();

  // その日の自分の勤怠があれば「誤りの訂正」、無ければ「漏れの申請」として扱う
  const { data: attendance } = await supabase
    .from("attendances")
    .select("id")
    .eq("user_id", user.id)
    .eq("work_date", workDate)
    .maybeSingle();

  const { error } = await supabase.from("correction_requests").insert({
    attendance_id: attendance?.id ?? null,
    work_date: workDate,
    requested_clock_in: toTokyoTimestamp(workDate, clockIn),
    requested_clock_out: toTokyoTimestamp(workDate, clockOut),
    reason,
  });
  if (error) return fail(toUserMessage(error));
  refresh();
  return succeed("修正を申請しました。職員が承認すると勤怠に反映されます。");
}
