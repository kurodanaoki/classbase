// 要件 3.3.5 受け入れ条件「出勤・退勤が1回の操作で記録でき、後から内訳を登録できること」
import { expect, test } from "@playwright/test";
import { addDays, todayInTokyo, toTokyoTimestamp } from "../../src/lib/date";
import { adminClient, userIdOf } from "../db/helpers";
import { login } from "./helpers";

const USER = "1008";

test.beforeEach(async () => {
  // 1008 の勤怠を消してから始める
  await adminClient().from("attendances").delete().eq("user_id", await userIdOf(USER));
});

test("出勤・退勤はそれぞれボタン1回で記録できる", async ({ page }) => {
  await login(page, USER);
  await page.goto("/attendance");

  // 出勤：1回押すだけ（確認や入力は無い）
  await page.getByRole("button", { name: "出勤する" }).click();
  await expect(page.getByText(/勤務中（出勤 \d{2}:\d{2}）/)).toBeVisible();

  // 退勤：1回押すだけ
  await page.getByRole("button", { name: "退勤する" }).click();
  await expect(page.getByText("本日の勤務は記録済みです", { exact: false })).toBeVisible();
});

test("後日、勤務時間の内訳を登録できる", async ({ page }) => {
  // 前日 17:00〜21:00 の勤怠があるとする
  const date = addDays(todayInTokyo(), -1);
  await adminClient().from("attendances").insert({
    user_id: await userIdOf(USER),
    work_date: date,
    clock_in: toTokyoTimestamp(date, "17:00"),
    clock_out: toTokyoTimestamp(date, "21:00"),
  });

  await login(page, USER);
  await page.goto("/attendance");
  await page.getByRole("link", { name: /内訳 未登録/ }).click();
  await expect(page.getByRole("heading", { name: "勤怠内訳の登録" })).toBeVisible();

  await page.getByLabel("区分").selectOption("lesson");
  await page.getByLabel("開始").fill("17:00");
  await page.getByLabel("終了").fill("18:00");
  await page.getByRole("button", { name: "内訳を追加" }).click();
  await expect(page.getByText("内訳を追加しました。")).toBeVisible();
  await expect(page.getByText("授業 1時間", { exact: false })).toBeVisible();
});

test("職員は修正申請の承認画面を開ける", async ({ page }) => {
  await login(page, "9001");
  await page.goto("/admin/corrections");
  await expect(page.getByRole("heading", { name: "修正申請の承認" })).toBeVisible();
  // シードの見本：1001 と 1003 の申請が並んでいる
  await expect(page.getByRole("button", { name: "承認" }).first()).toBeVisible();
});
