// RLS・制約・関数のテスト（Docker 不要。PGlite で実際の PostgreSQL として実行する）
// 要件 3.2.2 権限、3.3.2 Zoom、3.3.4 代講、3.3.5 勤怠、5.2 アクセス制御 を、データベースの層で確かめる。
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDatabase, runAs, runAsOwner } from "./pglite";

// テスト用の利用者（id は分かりやすい固定値）
const U = {
  staff1: "00000000-0000-0000-0000-000000009001",
  staff2: "00000000-0000-0000-0000-000000009002",
  teacherA: "00000000-0000-0000-0000-000000001001",
  teacherB: "00000000-0000-0000-0000-000000001002",
  teacherC: "00000000-0000-0000-0000-000000001003",
  support: "00000000-0000-0000-0000-000000002001",
};

let db: PGlite;
const as = (uid: string | null, sql: string, params: unknown[] = []) => runAs(db, uid, sql, params);
const owner = (sql: string, params: unknown[] = []) => runAsOwner(db, sql, params);

/** 今日（日本時間）の HH:MM を timestamptz にする SQL 式 */
const todayAt = (hm: string) => `(public.jst_today()::text || ' ${hm}+09')::timestamptz`;

beforeAll(async () => {
  db = await createTestDatabase();
  const people: [string, string, string, string, string][] = [
    [U.staff1, "9001", "職員1", "staff", "admin"],
    [U.staff2, "9002", "職員2", "staff", "admin"],
    [U.teacherA, "1001", "講師A", "teacher", "general"],
    [U.teacherB, "1002", "講師B", "teacher", "general"],
    [U.teacherC, "1003", "講師C", "teacher", "general"],
    [U.support, "2001", "サポート", "online_support", "general"],
  ];
  for (const [id, num, name, category, role] of people) {
    await owner("insert into auth.users (id, email) values ($1, $2)", [id, `${num}@test`]);
    await owner(
      "insert into public.profiles (id, user_number, name, category, role) values ($1, $2, $3, $4, $5)",
      [id, num, name, category, role],
    );
  }
}, 60_000);

describe("利用者と権限（要件 3.2.2）", () => {
  it("講師に管理者権限は付けられない（CHECK 制約）", async () => {
    await expect(
      owner("update public.profiles set role = 'admin' where id = $1", [U.teacherA]),
    ).rejects.toThrow(/profiles_admin_only_staff/);
  });

  it("講師は自分の権限を書き換えられない", async () => {
    expect((await as(U.teacherA, "update profiles set role = 'admin' where id = $1", [U.teacherA])).error).not.toBeNull();
  });

  it("is_admin() は職員だけ true", async () => {
    expect((await as(U.staff1, "select public.is_admin() as a")).rows[0].a).toBe(true);
    expect((await as(U.teacherA, "select public.is_admin() as a")).rows[0].a).toBe(false);
  });
});

describe("講師配置・Zoom・代講", () => {
  let placementId: string;
  let requestId: string;

  it("職員は配置を作れるが、講師は作れない", async () => {
    const r = await as(
      U.staff1,
      "insert into placements (lesson_date, start_time, end_time, lesson_name, teacher_id) values (public.jst_today(), '17:00', '18:00', '中1 理科', $1) returning id",
      [U.teacherA],
    );
    expect(r.error).toBeNull();
    placementId = r.rows[0].id as string;

    const denied = await as(
      U.teacherA,
      "insert into placements (lesson_date, start_time, end_time, lesson_name, teacher_id) values (public.jst_today(), '18:00', '19:00', 'x', $1)",
      [U.teacherA],
    );
    expect(denied.error).not.toBeNull();
  });

  it("オンラインサポートは担当者にできない", async () => {
    const r = await as(
      U.staff1,
      "insert into placements (lesson_date, start_time, end_time, lesson_name, teacher_id) values (public.jst_today(), '18:00', '19:00', 'x', $1)",
      [U.support],
    );
    expect(r.error).toContain("講師");
  });

  it("講師は全体の配置を閲覧できるが、変更はできない（0件更新）", async () => {
    expect((await as(U.teacherB, "select id from placements")).rows).toHaveLength(1);
    const r = await as(U.teacherB, "update placements set teacher_id = $1 where id = $2", [U.teacherB, placementId]);
    expect(r.affected).toBe(0);
  });

  it("Zoom の URL は担当者と職員だけが読める", async () => {
    await as(U.staff1, "insert into placement_meetings (placement_id, join_url) values ($1, 'https://example.com/zoom/j/1')", [placementId]);
    const count = async (uid: string) => (await as(uid, "select join_url from placement_meetings")).rows.length;
    expect(await count(U.teacherA)).toBe(1); // 担当者
    expect(await count(U.staff2)).toBe(1); // 職員
    expect(await count(U.teacherB)).toBe(0); // 担当外
    expect(await count(U.support)).toBe(0); // オンラインサポート
    expect((await as(null, "select join_url from placement_meetings")).error).not.toBeNull(); // 未ログイン
  });

  it("同じ講師に、同じ時間帯の授業を2つ持たせることはできない（続けての授業はできる）", async () => {
    const add = (from: string, to: string) =>
      as(
        U.staff1,
        "insert into placements (lesson_date, start_time, end_time, lesson_name, teacher_id) values (public.jst_today(), $1, $2, '中1 社会', $3) returning id",
        [from, to, U.teacherA],
      );
    expect((await add("17:00", "18:00")).error).toContain("placements_teacher_no_overlap"); // まったく同じ時間
    expect((await add("17:30", "18:30")).error).toContain("placements_teacher_no_overlap"); // 一部が重なる
    const next = await add("18:00", "19:00"); // 終わった直後から
    expect(next.error).toBeNull();
    await owner("delete from placements where id = $1", [next.rows[0].id]);
  });

  it("欠勤の登録は担当講師本人だけができる", async () => {
    expect((await as(U.teacherB, "insert into substitution_requests (placement_id) values ($1)", [placementId])).error).not.toBeNull();
    const r = await as(U.teacherA, "insert into substitution_requests (placement_id) values ($1) returning id", [placementId]);
    expect(r.error).toBeNull();
    requestId = r.rows[0].id as string;
  });

  it("自分の欠勤・オンラインサポート・直接の書き換えでは確定できない", async () => {
    expect((await as(U.teacherA, "select claim_substitution($1)", [requestId])).error).toContain("確定");
    expect((await as(U.support, "select claim_substitution($1)", [requestId])).error).toContain("講師だけ");
    expect((await as(U.teacherB, "update substitution_requests set status = 'filled' where id = $1", [requestId])).error).not.toBeNull();
  });

  it("同じ時間帯に担当がある講師は確定できず、募集は「募集中」のまま残る", async () => {
    const [{ id }] = await owner(
      "insert into placements (lesson_date, start_time, end_time, lesson_name, teacher_id) values (public.jst_today(), '17:00', '18:00', '中1 社会', $1) returning id",
      [U.teacherB],
    );
    expect((await as(U.teacherB, "select claim_substitution($1)", [requestId])).error).toContain("同じ時間帯");
    expect((await owner("select status from substitution_requests where id = $1", [requestId]))[0].status).toBe("open");
    await owner("delete from placements where id = $1", [id]);
  });

  it("先着1名で確定し、2人目は失敗する。担当者と Zoom の閲覧権限が移る", async () => {
    const first = await as(U.teacherB, "select claim_substitution($1) as pid", [requestId]);
    expect(first.rows[0]?.pid).toBe(placementId);
    const second = await as(U.teacherC, "select claim_substitution($1)", [requestId]);
    expect(second.error).toContain("すでに確定");

    expect((await owner("select teacher_id from placements where id = $1", [placementId]))[0].teacher_id).toBe(U.teacherB);
    expect((await as(U.teacherB, "select join_url from placement_meetings")).rows).toHaveLength(1);
    expect((await as(U.teacherA, "select join_url from placement_meetings")).rows).toHaveLength(0);
  });

  it("職員が担当者を変えると、募集中の代講は取り下げられる", async () => {
    await as(U.teacherB, "insert into substitution_requests (placement_id) values ($1)", [placementId]);
    await as(U.staff1, "update placements set teacher_id = $1 where id = $2", [U.teacherC, placementId]);
    expect((await owner("select count(*)::int as c from substitution_requests where status = 'open'"))[0].c).toBe(0);
  });

  it("終了した授業の欠勤は登録できない", async () => {
    const [{ id }] = await owner(
      "insert into placements (lesson_date, start_time, end_time, lesson_name, teacher_id) values (public.jst_today() - 1, '17:00', '18:00', '過去', $1) returning id",
      [U.teacherA],
    );
    expect((await as(U.teacherA, "insert into substitution_requests (placement_id) values ($1)", [id])).error).not.toBeNull();
  });
});

describe("勤怠（要件 3.3.5・5.2）", () => {
  let attendanceId: string;

  it("出勤は1回で記録され、2回目は拒否される", async () => {
    const r = await as(U.teacherA, "select (clock_in()).id as id");
    expect(r.error).toBeNull();
    attendanceId = r.rows[0].id as string;
    expect((await as(U.teacherA, "select clock_in()")).error).toContain("すでに");
  });

  it("本人でも INSERT / UPDATE / DELETE はできない", async () => {
    expect((await as(U.teacherA, "insert into attendances (user_id, work_date, clock_in) values ($1, current_date - 3, now())", [U.teacherA])).error).not.toBeNull();
    expect((await as(U.teacherA, "update attendances set clock_in = now() - interval '5 hours' where id = $1", [attendanceId])).error).not.toBeNull();
    expect((await as(U.teacherA, "delete from attendances where id = $1", [attendanceId])).error).not.toBeNull();
  });

  it("他の講師は読めず、職員は読める", async () => {
    expect((await as(U.teacherB, "select * from attendances")).rows).toHaveLength(0);
    expect((await as(U.staff1, "select * from attendances")).rows).toHaveLength(1);
  });

  it("退勤は1回で記録され、上書きはできない", async () => {
    await new Promise((resolve) => setTimeout(resolve, 20)); // 出勤と同じ時刻にならないよう少し待つ
    expect((await as(U.teacherA, "select clock_out()")).error).toBeNull();
    expect((await as(U.teacherA, "select clock_out()")).error).toContain("出勤中");
  });

  it("内訳は本人だけが、勤務時間内で、重ならないように登録できる", async () => {
    // 勤務時間を 4時間前〜1時間前 にずらしておく（準備）
    await owner(
      "update attendances set clock_in = now() - interval '4 hours', clock_out = now() - interval '1 hour' where id = $1",
      [attendanceId],
    );
    const insert = (uid: string, from: string, to: string) =>
      as(
        uid,
        `insert into attendance_breakdowns (attendance_id, start_at, end_at, kind) values ($1, now() - interval '${from}', now() - interval '${to}', 'lesson')`,
        [attendanceId],
      );
    expect((await insert(U.teacherA, "4 hours", "3 hours")).error).toBeNull();
    expect((await insert(U.teacherA, "210 minutes", "2 hours")).error).not.toBeNull(); // 重なり
    expect((await insert(U.teacherA, "5 hours", "2 hours")).error).toContain("時間内"); // 範囲外
    expect((await insert(U.teacherB, "3 hours", "2 hours")).error).not.toBeNull(); // 他人
    expect((await as(U.teacherB, "select * from attendance_breakdowns")).rows).toHaveLength(0);
  });

  it("交通費は本人だけが登録できる", async () => {
    expect((await as(U.teacherA, "select set_transport_fee($1, 480)", [attendanceId])).error).toBeNull();
    expect((await as(U.teacherB, "select set_transport_fee($1, 999)", [attendanceId])).error).toContain("見つかりません");
    expect((await owner("select transport_fee from attendances where id = $1", [attendanceId]))[0].transport_fee).toBe(480);
  });
});

describe("修正申請と承認（要件 3.3.5）", () => {
  let attendanceId: string;
  let requestId: string;

  beforeAll(async () => {
    [{ id: attendanceId }] = (await owner("select id from attendances where user_id = $1", [U.teacherA])) as { id: string }[];
  });

  it("本人は申請できるが、承認済みとして作ったり、自分で承認したりはできない", async () => {
    const r = await as(
      U.teacherA,
      `insert into correction_requests (attendance_id, work_date, requested_clock_in, requested_clock_out, reason)
       values ($1, public.jst_today(), ${todayAt("16:50")}, ${todayAt("21:40")}, '退勤の押し忘れ') returning id, status`,
      [attendanceId],
    );
    expect(r.rows[0]?.status).toBe("pending");
    requestId = r.rows[0].id as string;

    expect(
      (await as(U.teacherA, `insert into correction_requests (work_date, requested_clock_in, requested_clock_out, reason, status)
        values (public.jst_today(), ${todayAt("09:00")}, ${todayAt("10:00")}, 'x', 'approved')`)).error,
    ).not.toBeNull();
    expect((await as(U.teacherA, "update correction_requests set status = 'approved' where id = $1", [requestId])).error).not.toBeNull();
    expect((await as(U.teacherA, "select review_correction($1, true)", [requestId])).error).toContain("職員だけ");
  });

  it("他人の勤怠についての申請はできない", async () => {
    const r = await as(
      U.teacherB,
      `insert into correction_requests (attendance_id, work_date, requested_clock_in, requested_clock_out, reason)
       values ($1, public.jst_today(), ${todayAt("09:00")}, ${todayAt("10:00")}, 'x')`,
      [attendanceId],
    );
    expect(r.error).not.toBeNull();
  });

  it("職員が承認すると勤怠に反映され、二重には処理できない", async () => {
    expect((await as(U.staff1, "select review_correction($1, true)", [requestId])).error).toBeNull();
    const [row] = await owner(
      "select to_char(clock_in at time zone 'Asia/Tokyo', 'HH24:MI') as i, to_char(clock_out at time zone 'Asia/Tokyo', 'HH24:MI') as o from attendances where id = $1",
      [attendanceId],
    );
    expect(row).toEqual({ i: "16:50", o: "21:40" });
    expect((await as(U.staff2, "select review_correction($1, false)", [requestId])).error).toContain("すでに");
  });

  it("打刻漏れの申請は、承認すると勤怠が新しく作られる", async () => {
    const r = await as(
      U.teacherC,
      `insert into correction_requests (work_date, requested_clock_in, requested_clock_out, reason)
       values (public.jst_today() - 2, ((public.jst_today() - 2)::text || ' 17:00+09')::timestamptz,
               ((public.jst_today() - 2)::text || ' 21:00+09')::timestamptz, '打刻忘れ') returning id`,
    );
    expect((await as(U.staff1, "select review_correction($1, true)", [r.rows[0].id])).error).toBeNull();
    expect((await as(U.teacherC, "select * from attendances")).rows).toHaveLength(1);
  });

  it("職員は自分の申請を承認できず、却下された申請は反映されない", async () => {
    const r = await as(
      U.staff1,
      `insert into correction_requests (work_date, requested_clock_in, requested_clock_out, reason)
       values (public.jst_today(), ${todayAt("09:00")}, ${todayAt("18:00")}, 'x') returning id`,
    );
    const id = r.rows[0].id;
    expect((await as(U.staff1, "select review_correction($1, true)", [id])).error).toContain("別の職員");
    expect((await as(U.staff2, "select review_correction($1, false)", [id])).error).toBeNull();
    expect((await as(U.staff1, "select * from attendances where user_id = $1", [U.staff1])).rows).toHaveLength(0);
  });
});

describe("未ログイン（要件 5.2）", () => {
  const tables = ["profiles", "placements", "placement_meetings", "substitution_requests", "attendances", "attendance_breakdowns", "correction_requests"];
  it.each(tables)("%s を読めない", async (table) => {
    expect((await as(null, `select * from ${table}`)).error).not.toBeNull();
  });

  it.each(["clock_in()", "clock_out()", "jst_today()", "is_admin()"])("%s を呼べない", async (fn) => {
    expect((await as(null, `select ${fn}`)).error).not.toBeNull();
  });
});

describe("管理用ロール service_role（シード用）", () => {
  // 本番では権限の自動付与をオフにしているので、マイグレーションの grant だけで足りることを確かめる
  const tables = ["profiles", "placements", "placement_meetings", "substitution_requests", "attendances", "attendance_breakdowns", "correction_requests"];
  it.each(tables)("%s を読み書きできる", async (table) => {
    const [row] = await owner(
      `select bool_and(has_table_privilege('service_role', 'public.${table}', p)) as ok
         from unnest(array['select', 'insert', 'update', 'delete']) as p`,
    );
    expect(row.ok).toBe(true);
  });
});
