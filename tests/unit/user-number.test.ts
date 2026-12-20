// 個人番号 ⇔ 内部用メールアドレスの変換のテスト（要件 3.3.1「個人に割り当てられた番号でログイン」）
import { describe, expect, it } from "vitest";
import { isInternalEmail, isValidUserNumber, toInternalEmail } from "../../src/lib/user-number";

describe("個人番号", () => {
  it("半角数字4〜10桁だけを受け付ける", () => {
    expect(isValidUserNumber("1001")).toBe(true);
    expect(isValidUserNumber("123")).toBe(false);
    expect(isValidUserNumber("１００１")).toBe(false); // 全角数字
    expect(isValidUserNumber("1001@x")).toBe(false);
  });

  it("内部用メールアドレスに変換でき、判定もできる", () => {
    const email = toInternalEmail("1001");
    expect(email).toBe("1001@users.classbase.example");
    expect(isInternalEmail(email)).toBe(true);
    expect(isInternalEmail("someone@example.com")).toBe(false);
  });
});
