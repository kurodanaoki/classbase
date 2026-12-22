// 要件 3.3.1 認証・3.3.3 受け入れ条件 の E2E テスト
import { expect, test } from "@playwright/test";
import { DEMO_PASSWORD } from "../../scripts/demo-data";
import { toInternalEmail } from "../../src/lib/user-number";
import { adminClient } from "../db/helpers";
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

test("ログイン中に利用者の登録が消えても、画面が止まらずログイン画面に戻る", async ({ page, context }) => {
  // デモデータを作り直すと、ログイン中の人の登録（Auth と profiles）が消える。
  // 証明書（Cookie）だけが残るので、以前は「読み込み中…」のまま進めなくなっていた
  const admin = adminClient();
  const userNumber = `99${Date.now().toString().slice(-6)}`;
  const { data, error } = await admin.auth.admin.createUser({
    email: toInternalEmail(userNumber),
    password: DEMO_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: data.user.id, user_number: userNumber, name: "テスト 太郎", category: "teacher", role: "general" });
  if (profileError) throw profileError;

  await login(page, userNumber);
  await expect(page.getByText("テスト 太郎").first()).toBeVisible();

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id); // profiles も一緒に消える
  if (deleteError) throw deleteError;

  await page.goto("/");
  await expect(page.getByLabel("個人番号")).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL("/login");
  expect((await context.cookies()).filter((c) => c.name.includes("auth-token"))).toEqual([]); // 古い証明書も消えている

  // 別の人として、ログインし直せる
  await login(page, "1001");
});
