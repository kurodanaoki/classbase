// 要件 3.3.4 受け入れ条件「代講が確定した時点で、他の講師の画面からその募集が表示されなくなること」
import { expect, test } from "@playwright/test";
import { addDays, todayInTokyo } from "../../src/lib/date";
import { adminClient, createPlacement, deletePlacements, userIdOf } from "../db/helpers";
import { login } from "./helpers";

test("1人が代講を確定すると、もう1人の画面から再読み込みなしで募集が消える", async ({ browser }) => {
  // 準備：1002 の授業に代講募集を出す
  const lessonName = `E2E代講テスト${Date.now()}`;
  const placementId = await createPlacement({
    teacherNumber: "1002",
    lessonDate: addDays(todayInTokyo(), 1),
    lessonName,
  });
  await adminClient()
    .from("substitution_requests")
    .insert({ placement_id: placementId, requested_by: await userIdOf("1002") });

  try {
    // 講師A（1003）と講師B（1005）が、それぞれ自分のスマートフォンで掲示板を開いている
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    await login(pageA, "1003");
    await login(pageB, "1005");
    await pageA.goto("/substitutions");
    await pageB.goto("/substitutions");

    const openA = pageA.getByRole("region", { name: "募集中の代講" }).getByRole("listitem").filter({ hasText: lessonName });
    const openB = pageB.getByRole("region", { name: "募集中の代講" }).getByRole("listitem").filter({ hasText: lessonName });
    await expect(openA).toBeVisible();
    await expect(openB).toBeVisible();

    // 講師Aが「代講可能」を押す（確認ダイアログは OK）
    pageA.once("dialog", (dialog) => dialog.accept());
    await openA.getByRole("button", { name: "代講可能" }).click();

    // 講師Aの画面：引き受けた代講に移る
    await expect(
      pageA.getByRole("region", { name: "あなたが引き受けた代講" }).getByText(lessonName),
    ).toBeVisible();

    // 講師Bの画面：再読み込みしなくても募集が消える（Realtime）
    await expect(openB).toHaveCount(0, { timeout: 15_000 });

    await contextA.close();
    await contextB.close();
  } finally {
    await deletePlacements([placementId]);
  }
});
