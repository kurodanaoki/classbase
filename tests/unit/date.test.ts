// 日付まわりの関数のテスト（日本時間で正しく扱えているか）
import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  formatMinutes,
  formatTimeJa,
  isHourMinute,
  isIsoDate,
  minutesBetween,
  monthRange,
  todayInTokyo,
  toTokyoTimestamp,
} from "../../src/lib/date";

describe("todayInTokyo", () => {
  it("UTC で前日の 15:00 以降は、日本時間では翌日になる", () => {
    // UTC 2026-12-20 15:30 ＝ 日本時間 2026-12-21 00:30
    expect(todayInTokyo(new Date("2026-12-20T15:30:00Z"))).toBe("2026-12-21");
    // UTC 2026-12-20 14:59 ＝ 日本時間 2026-12-20 23:59
    expect(todayInTokyo(new Date("2026-12-20T14:59:00Z"))).toBe("2026-12-20");
  });
});

describe("日付の計算", () => {
  it("月末・年末をまたいで日数を足し引きできる", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("月の初日と末日を求められる（うるう年を含む）", () => {
    expect(monthRange("2028-02")).toEqual({ first: "2028-02-01", last: "2028-02-29" });
    expect(monthRange("2026-12")).toEqual({ first: "2026-12-01", last: "2026-12-31" });
  });

  it("月をまたいで足し引きできる", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
  });
});

describe("入力の形式チェック", () => {
  it("存在しない日付は不正", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-12-21")).toBe(true);
    expect(isIsoDate("20261221")).toBe(false);
  });

  it("HH:MM 形式の時刻だけを受け付ける", () => {
    expect(isHourMinute("09:05")).toBe(true);
    expect(isHourMinute("24:00")).toBe(false);
    expect(isHourMinute("9:05")).toBe(false);
  });
});

describe("時刻の表示と計算", () => {
  it("勤務日と時刻から日本時間の日時を作り、日本時間で表示できる", () => {
    const ts = toTokyoTimestamp("2026-12-21", "16:45");
    expect(ts).toBe("2026-12-21T16:45:00+09:00");
    expect(formatTimeJa(ts)).toBe("16:45");
    // UTC で表された同じ時刻も日本時間で表示される
    expect(formatTimeJa("2026-12-21T07:45:00Z")).toBe("16:45");
  });

  it("勤務時間を分で求めて表示できる", () => {
    const minutes = minutesBetween("2026-12-21T16:45:00+09:00", "2026-12-21T21:40:00+09:00");
    expect(minutes).toBe(295);
    expect(formatMinutes(minutes)).toBe("4時間55分");
    expect(formatMinutes(60)).toBe("1時間");
    expect(formatMinutes(15)).toBe("15分");
  });
});
