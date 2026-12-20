// 要件 3.3.2 Zoom の起動 の E2E テスト
//   - 担当授業の Zoom が、ID・パスコードを手入力せずに起動できること
//   - 会議情報は担当者と職員以外には渡らず、講師配置の画面にも載らないこと
import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("担当者はボタンから Zoom の参加用 URL へ移動でき、担当外の講師は拒否される", async ({ page, browser }) => {
  await login(page, "1001");
  const zoomLink = page.getByRole("region", { name: "本日の担当" }).getByRole("link", { name: "Zoom を起動" }).first();
  const href = await zoomLink.getAttribute("href");
  expect(href).toMatch(/^\/zoom\/[0-9a-f-]+$/); // ボタンに URL そのものは入っていない

  // 担当者：Zoom の URL へリダイレクトされる
  const res = await page.request.get(href!, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers()["location"]).toMatch(/^https:\/\/example\.com\/zoom\/j\/\d+$/);

  // 担当外の講師（同じ時間帯の別の授業の担当）：拒否される
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await login(otherPage, "1002");
  const denied = await otherPage.request.get(href!, { maxRedirects: 0 });
  expect(denied.status()).toBe(403);
  await other.close();
});

test("講師配置の画面とダッシュボードの HTML に会議 URL が含まれない", async ({ page }) => {
  await login(page, "1001");
  for (const path of ["/", "/placements"]) {
    const res = await page.request.get(path);
    expect(await res.text()).not.toContain("example.com/zoom");
  }
});
