// 要件 3.3.5 勤怠の記録・5.2 のテスト
//   - 出勤・退勤が1回の操作で記録でき、後から内訳を登録できること
//   - 本人による記録の直接変更ができないこと（修正は申請 → 職員の承認でのみ反映）
//   - 一般権限の利用者は、他の利用者の勤怠を参照できないこと
import { beforeEach, describe, expect, it } from "vitest";
import { todayInTokyo, toTokyoTimestamp } from "../../src/lib/date";
import { adminClient, signIn, userIdOf } from "./helpers";

const USER = "1006"; // このテストで打刻する講師

beforeEach(async () => {
  // 毎回、今日の勤怠と申請を消してから始める
  const admin = adminClient();
  const id = await userIdOf(USER);
  await admin.from("correction_requests").delete().eq("user_id", id);
  await admin.from("attendances").delete().eq("user_id", id);
});

describe("打刻（第1段階）", () => {
  it("出勤ボタン1回で記録され、2回目は拒否される", async () => {
    const me = await signIn(USER);
    const first = await me.rpc("clock_in");
    expect(first.error).toBeNull();
    expect(first.data?.work_date).toBe(todayInTokyo());

    const second = await me.rpc("clock_in");
    expect(second.error?.message).toContain("すでに出勤");
  });

  it("退勤ボタン1回で記録され、上書きはできない", async () => {
    const me = await signIn(USER);
    await me.rpc("clock_in");
    const out = await me.rpc("clock_out");
    expect(out.error).toBeNull();
    expect(out.data?.clock_out).not.toBeNull();
    expect((await me.rpc("clock_out")).error).not.toBeNull();
  });
});

describe("本人による直接の変更はできない", () => {
  it("INSERT / UPDATE / DELETE はすべて拒否される", async () => {
    const me = await signIn(USER);
    const { data: row } = await me.rpc("clock_in");

    const insert = await me.from("attendances").insert({
      user_id: await userIdOf(USER),
      work_date: "2000-01-01",
      clock_in: new Date().toISOString(),
    });
    const update = await me.from("attendances").update({ clock_in: "2000-01-01T00:00:00Z" }).eq("id", row!.id);
    const remove = await me.from("attendances").delete().eq("id", row!.id);

    expect(insert.error?.code).toBe("42501");
    expect(update.error?.code).toBe("42501");
    expect(remove.error?.code).toBe("42501");

    // 記録は変わっていない
    const { data: after } = await adminClient().from("attendances").select("clock_in").eq("id", row!.id).single();
    expect(after?.clock_in).toBe(row!.clock_in);
  });
});

describe("閲覧の制限", () => {
  it("他の講師は読めず、職員は読める", async () => {
    const me = await signIn(USER);
    const { data: row } = await me.rpc("clock_in");

    const other = await signIn("1007");
    expect((await other.from("attendances").select("id").eq("id", row!.id)).data).toEqual([]);

    const staff = await signIn("9001");
    expect((await staff.from("attendances").select("id").eq("id", row!.id)).data).toHaveLength(1);
  });
});

describe("内訳と交通費（第2段階）", () => {
  it("退勤後に内訳と交通費を登録でき、他人は登録できない", async () => {
    const admin = adminClient();
    const date = todayInTokyo();
    // 退勤済みの勤怠を用意（17:00〜21:00）
    const { data: att } = await admin
      .from("attendances")
      .insert({
        user_id: await userIdOf(USER),
        work_date: date,
        clock_in: toTokyoTimestamp(date, "17:00"),
        clock_out: toTokyoTimestamp(date, "21:00"),
      })
      .select("id")
      .single();

    const me = await signIn(USER);
    const ok = await me.from("attendance_breakdowns").insert({
      attendance_id: att!.id,
      kind: "lesson",
      start_at: toTokyoTimestamp(date, "17:00"),
      end_at: toTokyoTimestamp(date, "18:00"),
    });
    expect(ok.error).toBeNull();

    // 重なる時間帯は拒否
    const overlap = await me.from("attendance_breakdowns").insert({
      attendance_id: att!.id,
      kind: "office",
      start_at: toTokyoTimestamp(date, "17:30"),
      end_at: toTokyoTimestamp(date, "18:30"),
    });
    expect(overlap.error?.code).toBe("23P01");

    // 勤務時間の外は拒否
    const outside = await me.from("attendance_breakdowns").insert({
      attendance_id: att!.id,
      kind: "office",
      start_at: toTokyoTimestamp(date, "21:00"),
      end_at: toTokyoTimestamp(date, "22:00"),
    });
    expect(outside.error?.message).toContain("時間内");

    expect((await me.rpc("set_transport_fee", { p_attendance_id: att!.id, p_fee: 480 })).error).toBeNull();

    const other = await signIn("1007");
    const otherInsert = await other.from("attendance_breakdowns").insert({
      attendance_id: att!.id,
      kind: "break",
      start_at: toTokyoTimestamp(date, "19:00"),
      end_at: toTokyoTimestamp(date, "19:30"),
    });
    expect(otherInsert.error).not.toBeNull();
    expect((await other.rpc("set_transport_fee", { p_attendance_id: att!.id, p_fee: 0 })).error).not.toBeNull();
  });
});

describe("修正申請と承認", () => {
  it("申請しただけでは変わらず、職員が承認したときだけ反映される", async () => {
    const date = todayInTokyo();
    const me = await signIn(USER);
    const { data: att } = await me.rpc("clock_in");

    const { data: request, error } = await me
      .from("correction_requests")
      .insert({
        attendance_id: att!.id,
        work_date: date,
        requested_clock_in: toTokyoTimestamp(date, "16:30"),
        requested_clock_out: toTokyoTimestamp(date, "21:30"),
        reason: "テスト：打刻の押し忘れ",
      })
      .select("id")
      .single();
    expect(error).toBeNull();

    // 申請者自身は承認できない（講師は職員でもない）
    expect((await me.rpc("review_correction", { p_request_id: request!.id, p_approve: true })).error).not.toBeNull();

    // 申請中は元の記録のまま
    const before = await adminClient().from("attendances").select("clock_in").eq("id", att!.id).single();
    expect(before.data?.clock_in).toBe(att!.clock_in);

    // 職員が承認すると反映される
    const staff = await signIn("9001");
    expect((await staff.rpc("review_correction", { p_request_id: request!.id, p_approve: true })).error).toBeNull();
    const after = await adminClient().from("attendances").select("clock_in, clock_out").eq("id", att!.id).single();
    expect(new Date(after.data!.clock_in).toISOString()).toBe(new Date(toTokyoTimestamp(date, "16:30")).toISOString());
    expect(new Date(after.data!.clock_out!).toISOString()).toBe(new Date(toTokyoTimestamp(date, "21:30")).toISOString());

    // 同じ申請を二重に処理できない
    expect((await staff.rpc("review_correction", { p_request_id: request!.id, p_approve: false })).error).not.toBeNull();
  });

  it("却下した申請は勤怠に反映されない", async () => {
    const date = todayInTokyo();
    const me = await signIn(USER);
    const { data: request } = await me
      .from("correction_requests")
      .insert({
        work_date: date,
        requested_clock_in: toTokyoTimestamp(date, "09:00"),
        requested_clock_out: toTokyoTimestamp(date, "10:00"),
        reason: "テスト：却下される申請",
      })
      .select("id")
      .single();

    const staff = await signIn("9002");
    expect((await staff.rpc("review_correction", { p_request_id: request!.id, p_approve: false })).error).toBeNull();
    const { data } = await adminClient()
      .from("attendances")
      .select("id")
      .eq("user_id", await userIdOf(USER))
      .eq("work_date", date);
    expect(data).toEqual([]);
  });
});
