// 要件 3.3.2・5.2「Zoom の会議情報は、その授業の担当者と職員のみが参照できる」のテスト
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, todayInTokyo } from "../../src/lib/date";
import { createPlacement, deletePlacements, signIn } from "./helpers";

const JOIN_URL = "https://example.com/zoom/j/1234567890";
let placementId: string;

beforeAll(async () => {
  placementId = await createPlacement({
    teacherNumber: "1004",
    lessonDate: addDays(todayInTokyo(), 2),
    joinUrl: JOIN_URL,
  });
});

afterAll(async () => {
  await deletePlacements([placementId]);
});

async function readUrlAs(userNumber: string) {
  const client = await signIn(userNumber);
  const { data } = await client.from("placement_meetings").select("join_url").eq("placement_id", placementId);
  return data ?? [];
}

describe("Zoom の会議情報", () => {
  it("担当講師は読める", async () => {
    expect(await readUrlAs("1004")).toEqual([{ join_url: JOIN_URL }]);
  });

  it("職員は読める", async () => {
    expect(await readUrlAs("9001")).toEqual([{ join_url: JOIN_URL }]);
  });

  it("担当外の講師は読めない（行そのものが返らない）", async () => {
    expect(await readUrlAs("1005")).toEqual([]);
  });

  it("オンラインサポートは読めない", async () => {
    expect(await readUrlAs("2001")).toEqual([]);
  });

  it("講師は会議情報を書き換えられない", async () => {
    const teacher = await signIn("1004");
    const { error } = await teacher
      .from("placement_meetings")
      .update({ join_url: "https://example.com/other" })
      .eq("placement_id", placementId)
      .select();
    // RLS で対象が0件になるか、権限エラーになる
    expect(await readUrlAs("9001")).toEqual([{ join_url: JOIN_URL }]);
    expect(error === null || error.code === "42501").toBe(true);
  });
});
