// 要件 3.3.1 認証・3.3.3 受け入れ条件 の E2E テスト
import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD } from "../../scripts/demo-data";
import { login } from "./helpers";

test("未ログインでは、どの画面を開いてもログイン画面へ移動する", async ({ page }) => {
  for (const path of ["/", "/placements", "/substitutions", "/attendance", "/admin/placements"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
});

test("ログイン直後、追加の操作なしに当日の担当が見える（スマートフォン）", async ({ page }) => {
  await login(page, "1001"); // シードでは 1001 は毎日1コマ担当している
  const section = page.getByRole("region", { name: "本日の担当" });
  await expect(section).toBeVisible();
  await expect(section.getByRole("listitem")).not.toHaveCount(0);
  await expect(section.getByRole("link", { name: "Zoom を起動" }).first()).toBeVisible();
});

test("パスワードが違うとログインできない", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("個人番号").fill("1001");
  await page.getByLabel("パスワード").fill(`${DEMO_PASSWORD}-wrong`);
  await page.getByRole("button", { name: "ログイン" }).click();
  // Next.js も画面遷移の読み上げ用に空の alert 要素を置くので、文言で絞り込む
  await expect(page.getByRole("alert").filter({ hasText: "個人番号またはパスワードが違います" })).toBeVisible();
  await expect(page).toHaveURL("/login");
});

test("ログアウトすると、再びログイン画面へ誘導される", async ({ page }) => {
  await login(page, "1001");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("講師は職員専用の画面を開けない", async ({ page }) => {
  await login(page, "1001");
  await page.goto("/admin/placements");
  await expect(page).toHaveURL("/");
  await page.goto("/admin/corrections");
  await expect(page).toHaveURL("/");
});
