// E2E テストの共通部品
import { expect, type Page } from "@playwright/test";
import { DEMO_PASSWORD } from "../../scripts/demo-data";

/** ログイン画面から個人番号とパスワードでログインし、ダッシュボードが開くまで待つ */
export async function login(page: Page, userNumber: string) {
  await page.goto("/login");
  await page.getByLabel("個人番号").fill(userNumber);
  await page.getByLabel("パスワード").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL("/");
}
