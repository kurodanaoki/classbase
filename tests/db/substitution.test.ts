// 要件 3.3.4 代講の調整のテスト
//   - 先着1名で確定する：複数の講師がほぼ同時に「代講可能」を押しても、確定するのは1人だけ
//   - 同じ時間帯に授業がある講師は立候補できない
//   - 確定したら講師配置の担当者が変わり、募集は「募集中」から外れる
import { afterEach, describe, expect, it } from "vitest";
import { addDays, todayInTokyo } from "../../src/lib/date";
import { adminClient, createPlacement, deletePlacements, signIn, userIdOf } from "./helpers";

// 1つのテストが終わるたびに片付ける（残っていると、次のテストで同じ時間帯の授業を作れない）
const created: string[] = [];
afterEach(() => deletePlacements(created.splice(0)));

/** 1002 の授業を作り、1002 として欠勤を登録して、募集の id を返す */
async function openRequest(): Promise<{ placementId: string; requestId: string }> {
  const placementId = await createPlacement({ teacherNumber: "1002", lessonDate: addDays(todayInTokyo(), 1) });
  created.push(placementId);
  const absent = await signIn("1002");
  const { data, error } = await absent
    .from("substitution_requests")
    .insert({ placement_id: placementId })
    .select("id")
    .single();
  if (error) throw error;
  return { placementId, requestId: data.id };
}

describe("代講の掲示", () => {
  it("担当外の講師は、他人の授業の欠勤を登録できない", async () => {
    const placementId = await createPlacement({ teacherNumber: "1002", lessonDate: addDays(todayInTokyo(), 1) });
    created.push(placementId);
    const other = await signIn("1003");
    const { error } = await other.from("substitution_requests").insert({ placement_id: placementId });
    expect(error?.code).toBe("42501");
  });
});

describe("代講への立候補（同時押し）", () => {
  // 4人の講師が同時に押す、を5回繰り返して、毎回1人だけが確定することを確かめる
  it.each([1, 2, 3, 4, 5])("4人が同時に押しても確定は1人だけ（%i 回目）", async () => {
    const { placementId, requestId } = await openRequest();
    const candidates = ["1009", "1010", "1011", "1012"];
    const clients = await Promise.all(candidates.map((n) => signIn(n)));

    // ほぼ同時に送信する
    const results = await Promise.all(
      clients.map((c) => c.rpc("claim_substitution", { p_request_id: requestId })),
    );

    const winners = results.flatMap((r, i) => (r.error ? [] : [candidates[i]]));
    const losers = results.filter((r) => r.error);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(3);
    losers.forEach((r) => expect(r.error?.message).toContain("すでに確定"));

    // 講師配置の担当者が、確定した1人に変わっている
    const { data: placement } = await adminClient()
      .from("placements")
      .select("teacher_id")
      .eq("id", placementId)
      .single();
    expect(placement?.teacher_id).toBe(await userIdOf(winners[0]));

    // 他の講師から見て、この募集はもう「募集中」ではない（画面から消える）
    const other = await signIn("1003");
    const { data: open } = await other
      .from("substitution_requests")
      .select("id")
      .eq("status", "open")
      .eq("id", requestId);
    expect(open).toEqual([]);
  });
});

describe("同じ時間帯の授業", () => {
  it("同じ時間帯に担当がある講師は断られ、募集は「募集中」のまま残る", async () => {
    const { requestId } = await openRequest();
    created.push(await createPlacement({ teacherNumber: "1003", lessonDate: addDays(todayInTokyo(), 1) }));

    const busy = await signIn("1003");
    const { error } = await busy.rpc("claim_substitution", { p_request_id: requestId });
    expect(error?.message).toContain("同じ時間帯");

    // 途中まで進んだ「確定」も取り消されているので、手の空いている講師は立候補できる
    const free = await signIn("1009");
    expect((await free.rpc("claim_substitution", { p_request_id: requestId })).error).toBeNull();
  });

  it("1人が同じ時間帯の2つの募集を同時に押しても、引き受けられるのは1つだけ", async () => {
    const lessonDate = addDays(todayInTokyo(), 1);
    const requestIds = await Promise.all(
      ["1002", "1003"].map(async (teacherNumber) => {
        const placementId = await createPlacement({ teacherNumber, lessonDate });
        created.push(placementId);
        const absent = await signIn(teacherNumber);
        const { data, error } = await absent
          .from("substitution_requests")
          .insert({ placement_id: placementId })
          .select("id")
          .single();
        if (error) throw error;
        return data.id;
      }),
    );

    const free = await signIn("1009");
    const results = await Promise.all(
      requestIds.map((id) => free.rpc("claim_substitution", { p_request_id: id })),
    );
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    expect(results.find((r) => r.error)?.error?.message).toContain("同じ時間帯");
  });
});

describe("立候補できない場合", () => {
  it("自分の欠勤には立候補できない", async () => {
    const { requestId } = await openRequest();
    const absent = await signIn("1002");
    expect((await absent.rpc("claim_substitution", { p_request_id: requestId })).error).not.toBeNull();
  });

  it("オンラインサポートは立候補できない", async () => {
    const { requestId } = await openRequest();
    const support = await signIn("2001");
    const { error } = await support.rpc("claim_substitution", { p_request_id: requestId });
    expect(error?.message).toContain("講師だけ");
  });

  it("募集を直接「確定」に書き換えることはできない", async () => {
    const { requestId } = await openRequest();
    const teacher = await signIn("1005");
    const { error } = await teacher
      .from("substitution_requests")
      .update({ status: "filled" })
      .eq("id", requestId);
    expect(error).not.toBeNull();
  });
});
