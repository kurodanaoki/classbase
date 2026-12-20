// 要件 5.2 アクセス制御・3.2.2 権限 のテスト
//   - ログインしていない状態では、いずれの情報も参照できない
//   - 一般権限の利用者は、他の利用者の勤怠記録を参照できない
//   - アルバイトには管理者権限を付与しない／講師配置の作成・編集は職員だけ
import { describe, expect, it } from "vitest";
import { addDays, todayInTokyo } from "../../src/lib/date";
import { adminClient, anonClient, deletePlacements, signIn, userIdOf } from "./helpers";

const TABLES = [
  "profiles",
  "placements",
  "placement_meetings",
  "substitution_requests",
  "attendances",
  "attendance_breakdowns",
  "correction_requests",
] as const;

describe("未ログイン（要件 5.2）", () => {
  it.each(TABLES)("%s を1件も読めない", async (table) => {
    const { data, error } = await anonClient().from(table).select("*");
    // 権限エラーになるか、0件であれば「読めない」
    expect(error !== null || data?.length === 0).toBe(true);
  });

  it("打刻・代講の関数を呼べない", async () => {
    const anon = anonClient();
    expect((await anon.rpc("clock_in")).error).not.toBeNull();
    expect((await anon.rpc("claim_substitution", { p_request_id: crypto.randomUUID() })).error).not.toBeNull();
  });
});

describe("権限（要件 3.2.2）", () => {
  it("講師に管理者権限を付けることは DB が拒否する", async () => {
    const { error } = await adminClient()
      .from("profiles")
      .update({ role: "admin" })
      .eq("user_number", "1001");
    expect(error?.code).toBe("23514"); // CHECK 制約違反
  });

  it("講師は自分の権限を変更できない", async () => {
    const teacher = await signIn("1001");
    const { error } = await teacher.from("profiles").update({ role: "admin" }).eq("user_number", "1001");
    expect(error).not.toBeNull();
  });

  it("講師は講師配置を作成できないが、職員はできる", async () => {
    const teacherId = await userIdOf("1001");
    const row = {
      lesson_date: addDays(todayInTokyo(), 3),
      start_time: "10:00",
      end_time: "11:00",
      lesson_name: "権限テスト",
      teacher_id: teacherId,
    };

    const teacher = await signIn("1001");
    expect((await teacher.from("placements").insert(row)).error?.code).toBe("42501");

    const staff = await signIn("9001");
    const { data, error } = await staff.from("placements").insert(row).select("id").single();
    expect(error).toBeNull();
    await deletePlacements([data!.id]);
  });

  it("講師は全体の講師配置を閲覧できる（要件 3.3.3）", async () => {
    const teacher = await signIn("1001");
    const teacherId = await userIdOf("1001");
    const { data } = await teacher.from("placements").select("teacher_id").eq("lesson_date", todayInTokyo());
    // 自分以外の担当の授業も含まれている
    expect(data!.some((p) => p.teacher_id !== teacherId)).toBe(true);
  });
});
