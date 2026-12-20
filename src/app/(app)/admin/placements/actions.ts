"use server";
// S-08 配置の作成・編集のサーバー処理。
// requireAdmin() で画面側でも確認するが、本当の守りは RLS（職員以外の書き込みは DB が拒否する）。

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isHourMinute, isIsoDate } from "@/lib/date";
import { fail, succeed, toUserMessage, type ActionResult } from "@/lib/errors";

type PlacementInput = {
  lesson_date: string;
  start_time: string;
  end_time: string;
  lesson_name: string;
  teacher_id: string;
  join_url: string; // 空文字 ＝ Zoom 未設定
};

/** フォームの値を取り出して形式を確認する。問題があればエラーメッセージを返す */
function parsePlacementForm(formData: FormData): PlacementInput | string {
  const input: PlacementInput = {
    lesson_date: String(formData.get("lesson_date") ?? ""),
    start_time: String(formData.get("start_time") ?? ""),
    end_time: String(formData.get("end_time") ?? ""),
    lesson_name: String(formData.get("lesson_name") ?? "").trim(),
    teacher_id: String(formData.get("teacher_id") ?? ""),
    join_url: String(formData.get("join_url") ?? "").trim(),
  };

  if (!isIsoDate(input.lesson_date)) return "日付を入力してください。";
  if (!isHourMinute(input.start_time) || !isHourMinute(input.end_time)) return "開始・終了時刻を入力してください。";
  if (input.end_time <= input.start_time) return "終了時刻は開始時刻より後にしてください。";
  if (input.lesson_name === "" || input.lesson_name.length > 50) return "授業名を50文字以内で入力してください。";
  if (input.teacher_id === "") return "担当講師を選んでください。";
  if (input.join_url !== "" && !/^https:\/\/\S+$/.test(input.join_url)) {
    return "Zoom の URL は https:// から始まる形式で入力してください。";
  }
  return input;
}

/** 講師配置を作成する */
export async function createPlacement(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireAdmin();
  const input = parsePlacementForm(formData);
  if (typeof input === "string") return fail(input);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("placements")
    .insert({
      lesson_date: input.lesson_date,
      start_time: input.start_time,
      end_time: input.end_time,
      lesson_name: input.lesson_name,
      teacher_id: input.teacher_id,
    })
    .select("id")
    .single();
  if (error) return fail(toUserMessage(error));

  // Zoom 情報は別テーブル（担当者と職員だけが読める）に保存する
  if (input.join_url !== "") {
    const { error: meetingError } = await supabase
      .from("placement_meetings")
      .insert({ placement_id: data.id, join_url: input.join_url });
    if (meetingError) {
      refresh();
      return fail(`配置は登録しましたが、Zoom の URL を保存できませんでした：${toUserMessage(meetingError)}`);
    }
  }

  refresh(); // 一覧を最新の状態にする
  return succeed("講師配置を登録しました。");
}

/** 講師配置を変更する（placementId は bind で渡す） */
export async function updatePlacement(
  placementId: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  const input = parsePlacementForm(formData);
  if (typeof input === "string") return fail(input);

  const supabase = await createClient();
  const { error } = await supabase
    .from("placements")
    .update({
      lesson_date: input.lesson_date,
      start_time: input.start_time,
      end_time: input.end_time,
      lesson_name: input.lesson_name,
      teacher_id: input.teacher_id,
    })
    .eq("id", placementId);
  if (error) return fail(toUserMessage(error));

  // Zoom の URL：入力があれば登録または上書き、空なら削除
  const { error: meetingError } =
    input.join_url !== ""
      ? await supabase
          .from("placement_meetings")
          .upsert({ placement_id: placementId, join_url: input.join_url })
      : await supabase.from("placement_meetings").delete().eq("placement_id", placementId);
  if (meetingError) return fail(`Zoom の URL を保存できませんでした：${toUserMessage(meetingError)}`);

  redirect(`/admin/placements?date=${input.lesson_date}`);
}

/** 講師配置を削除する（Zoom 情報と代講募集も一緒に消える） */
export async function deletePlacement(
  placementId: string,
  _prev: ActionResult,
  _formData: FormData,
): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("placements")
    .delete({ count: "exact" })
    .eq("id", placementId);
  if (error) return fail(toUserMessage(error));
  if (count === 0) return fail("削除できませんでした。すでに削除されている可能性があります。");

  refresh();
  return succeed("削除しました。");
}
