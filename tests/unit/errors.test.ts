// データベースのエラーを、利用者向けの言葉に変える部分のテスト
import { describe, expect, it } from "vitest";
import { toUserMessage } from "../../src/lib/errors";

describe("toUserMessage", () => {
  it("時間帯の重なりは、講師配置と勤怠の内訳で別の言葉にする", () => {
    const overlap = (constraint: string) =>
      toUserMessage({ code: "23P01", message: `conflicting key value violates exclusion constraint "${constraint}"` });
    expect(overlap("placements_teacher_no_overlap")).toContain("別の授業を担当");
    expect(overlap("breakdowns_no_overlap")).toContain("他の内訳");
  });

  it("想定外のエラーの中身は、そのまま見せない", () => {
    const message = toUserMessage({ code: "XX000", message: "internal table name: secret_table" });
    expect(message).not.toContain("secret_table");
  });
});
