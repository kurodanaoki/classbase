// デモ用データを作るスクリプト（npm run seed）。
//
// - 登場する氏名・番号・Zoom の URL はすべて架空（scripts/demo-data.ts）。
// - 何度実行しても同じ状態になるよう、まず既存のデータとデモアカウントを消してから作り直す。
// - 講師配置は「実行した日から1週間分」を作る。いつ試しても「本日の担当」が表示されるようにするため。
// - 書き込みには管理者用の秘密キー（SUPABASE_SECRET_KEY）を使う。
//   このキーは RLS を無視できるので、画面側のコードでは絶対に使わない。

import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";
import { isInternalEmail, toInternalEmail } from "../src/lib/user-number";
import { addDays, todayInTokyo, toTokyoTimestamp } from "../src/lib/date";
import {
  DEMO_GRADES,
  DEMO_LESSON_TIME,
  DEMO_PASSWORD,
  DEMO_REGULAR_TEACHERS,
  DEMO_SUBJECTS,
  DEMO_USERS,
  demoZoomUrl,
} from "./demo-data";

const NO_ID = "00000000-0000-0000-0000-000000000000"; // 全件削除するための条件（delete には条件が必須）

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error(".env.local に NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SECRET_KEY を設定してください");
  }

  // 管理者権限のクライアント（RLS を通らない）
  const admin = createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 結果を確認し、エラーなら止める小さな関数
  const check = <T>(result: { data: T | null; error: { message: string } | null }, what: string): T => {
    if (result.error) throw new Error(`${what}に失敗：${result.error.message}`);
    return result.data as T;
  };

  // ------------------------------------------------------------------
  // 1. 既存データの削除（参照されている側を後に消す）
  // ------------------------------------------------------------------
  check(await admin.from("correction_requests").delete().neq("id", NO_ID), "修正申請の削除");
  check(await admin.from("attendances").delete().neq("id", NO_ID), "勤怠の削除"); // 内訳も一緒に消える
  check(await admin.from("placements").delete().neq("id", NO_ID), "講師配置の削除"); // Zoom 情報・代講募集も消える

  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const oldUsers = list.users.filter((u) => u.email && isInternalEmail(u.email));
  for (const u of oldUsers) {
    const { error } = await admin.auth.admin.deleteUser(u.id); // profiles も一緒に消える
    if (error) throw error;
  }
  console.log(`既存のデモデータを削除しました（アカウント ${oldUsers.length} 件）`);

  // ------------------------------------------------------------------
  // 2. アカウント（auth.users）とプロフィール（profiles）
  // ------------------------------------------------------------------
  const idOf: Record<string, string> = {}; // 個人番号 → id
  for (const demo of DEMO_USERS) {
    const { data, error } = await admin.auth.admin.createUser({
      email: toInternalEmail(demo.userNumber),
      password: DEMO_PASSWORD,
      email_confirm: true, // メール確認は行わない（内部用アドレスのため）
    });
    if (error) throw new Error(`${demo.userNumber} の作成に失敗：${error.message}`);
    idOf[demo.userNumber] = data.user.id;

    check(
      await admin.from("profiles").insert({
        id: data.user.id,
        user_number: demo.userNumber,
        name: demo.name,
        category: demo.category,
        role: demo.role,
      }),
      `${demo.userNumber} のプロフィール作成`,
    );
  }
  console.log(`アカウントを ${DEMO_USERS.length} 件作成しました（パスワード：${DEMO_PASSWORD}）`);

  // ------------------------------------------------------------------
  // 3. 講師配置：今日から7日分 × 1日8コマ、それぞれにダミーの Zoom URL
  //    8コマは同じ時刻に始まるので、8名が1コマずつ担当する。
  //    担当の学年は日ごとに変わり、科目（理科・社会）は変わらない（2つずつずらすため）。
  // ------------------------------------------------------------------
  const today = todayInTokyo();
  const placementRows: Database["public"]["Tables"]["placements"]["Insert"][] = [];
  const roomOf: number[] = []; // 各配置が使う Zoom の部屋番号（1日に8部屋）

  for (let day = 0; day < 7; day++) {
    let lessonIndex = 0;
    for (const grade of DEMO_GRADES) {
      for (const subject of DEMO_SUBJECTS) {
        placementRows.push({
          lesson_date: addDays(today, day),
          start_time: DEMO_LESSON_TIME.start,
          end_time: DEMO_LESSON_TIME.end,
          lesson_name: `${grade} ${subject}`,
          teacher_id: idOf[DEMO_REGULAR_TEACHERS[(lessonIndex + day * 2) % DEMO_REGULAR_TEACHERS.length]],
        });
        roomOf.push(lessonIndex + 1);
        lessonIndex++;
      }
    }
  }
  const placements = check(
    await admin.from("placements").insert(placementRows).select("id, lesson_date, teacher_id, start_time"),
    "講師配置の作成",
  );
  check(
    await admin
      .from("placement_meetings")
      .insert(placements.map((p, i) => ({ placement_id: p.id, join_url: demoZoomUrl(roomOf[i]) }))),
    "Zoom 情報の作成",
  );
  console.log(`講師配置を ${placements.length} 件作成しました（${today} から7日分）`);

  // ------------------------------------------------------------------
  // 4. 代講募集の見本：明日の 1002 の授業を「募集中」に
  // ------------------------------------------------------------------
  const tomorrowOf1002 = placements.find(
    (p) => p.lesson_date === addDays(today, 1) && p.teacher_id === idOf["1002"],
  );
  if (tomorrowOf1002) {
    check(
      await admin
        .from("substitution_requests")
        .insert({ placement_id: tomorrowOf1002.id, requested_by: idOf["1002"] }),
      "代講募集の作成",
    );
  }

  // ------------------------------------------------------------------
  // 5. 勤怠の見本：1001 の過去3日分（内訳の登録済み・途中・未登録）と、修正申請
  // ------------------------------------------------------------------
  const pastDays = [1, 2, 3].map((n) => addDays(today, -n));
  const attendances = check(
    await admin
      .from("attendances")
      .insert(
        pastDays.map((d) => ({
          user_id: idOf["1001"],
          work_date: d,
          clock_in: toTokyoTimestamp(d, "18:30"),
          clock_out: toTokyoTimestamp(d, "20:45"),
          transport_fee: d === pastDays[2] ? null : 480,
        })),
      )
      .select("id, work_date"),
    "勤怠の作成",
  );

  const [yesterday, twoDaysAgo, threeDaysAgo] = pastDays.map((d) => attendances.find((a) => a.work_date === d)!);
  const b = (attendanceId: string, d: string, start: string, end: string, kind: "office" | "lesson" | "break") => ({
    attendance_id: attendanceId,
    start_at: toTokyoTimestamp(d, start),
    end_at: toTokyoTimestamp(d, end),
    kind,
  });
  check(
    await admin.from("attendance_breakdowns").insert([
      // 2日前：すべて割り振り済み
      b(twoDaysAgo.id, twoDaysAgo.work_date, "18:30", "19:00", "office"),
      b(twoDaysAgo.id, twoDaysAgo.work_date, "19:00", "20:00", "lesson"),
      b(twoDaysAgo.id, twoDaysAgo.work_date, "20:00", "20:10", "break"),
      b(twoDaysAgo.id, twoDaysAgo.work_date, "20:10", "20:45", "office"),
      // 昨日：途中まで
      b(yesterday.id, yesterday.work_date, "19:00", "20:00", "lesson"),
    ]),
    "勤怠内訳の作成",
  );

  check(
    await admin.from("correction_requests").insert([
      {
        // 1001：3日前の出勤時刻の誤り
        user_id: idOf["1001"],
        attendance_id: threeDaysAgo.id,
        work_date: threeDaysAgo.work_date,
        requested_clock_in: toTokyoTimestamp(threeDaysAgo.work_date, "18:15"),
        requested_clock_out: toTokyoTimestamp(threeDaysAgo.work_date, "20:45"),
        reason: "到着後すぐに打刻するのを忘れたため（実際は 18:15 から勤務）",
      },
      {
        // 1003：昨日の打刻漏れ
        user_id: idOf["1003"],
        attendance_id: null,
        work_date: yesterday.work_date,
        requested_clock_in: toTokyoTimestamp(yesterday.work_date, "18:40"),
        requested_clock_out: toTokyoTimestamp(yesterday.work_date, "20:20"),
        reason: "出勤・退勤ともに押し忘れました",
      },
    ]),
    "修正申請の作成",
  );
  console.log("代講募集・勤怠・修正申請の見本を作成しました");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
