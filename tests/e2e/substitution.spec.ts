// 要件 3.3.4 受け入れ条件「代講が確定した時点で、他の講師の画面からその募集が表示されなくなること」
import { expect, test } from "@playwright/test";
import { addDays, todayInTokyo } from "../../src/lib/date";
import { adminClient, createPlacement, deletePlacements, signIn, userIdOf } from "../db/helpers";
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
    // 講師A（1009）と講師B（1010）が、それぞれ自分のスマートフォンで掲示板を開いている
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    await login(pageA, "1009");
    await login(pageB, "1010");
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

test("購読の準備が整う前に確定した募集も、画面から消える（通信が遅い端末）", async ({ page }) => {
  const lessonName = `E2E代講遅延テスト${Date.now()}`;
  const placementId = await createPlacement({
    teacherNumber: "1002",
    lessonDate: addDays(todayInTokyo(), 1),
    lessonName,
  });
  await adminClient()
    .from("substitution_requests")
    .insert({ placement_id: placementId, requested_by: await userIdOf("1002") });

  try {
    // Realtime へ送る通信を、合図するまで止めておく（購読がまだ始まっていない状態を作る）
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.routeWebSocket(/\/realtime\//, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage(async (message) => {
        await released;
        server.send(message);
      });
    });

    await login(page, "1010");
    await page.goto("/substitutions");
    const open = page.getByRole("region", { name: "募集中の代講" }).getByRole("listitem").filter({ hasText: lessonName });
    await expect(open).toBeVisible();

    // 購読が始まる前に、別の講師（1009）が確定する
    const teacher = await signIn("1009");
    const { data: request } = await teacher
      .from("substitution_requests")
      .select("id")
      .eq("placement_id", placementId)
      .single();
    const { error } = await teacher.rpc("claim_substitution", { p_request_id: request!.id });
    expect(error).toBeNull();

    // 確定の通知が流れ終わるまで待つ（この端末は受け取れていない）
    await page.waitForTimeout(5_000);
    await expect(open).toBeVisible();

    // 通信を再開する。確定の通知そのものは届かないが、購読が始まった時点で最新の一覧になる
    release();
    await expect(open).toHaveCount(0, { timeout: 15_000 });
  } finally {
    await deletePlacements([placementId]);
  }
});

test("掲示板の購読は、未ログインではなくログイン中の利用者として始まる", async ({ page }) => {
  // 未ログイン（anon）として購読すると、RLS により変更の通知が1件も届かない。
  // 購読開始のメッセージ（phx_join）に、利用者のアクセストークン（JWT）が入っていることを確かめる。
  const joinTokens: string[] = [];
  page.on("websocket", (ws) =>
    ws.on("framesent", ({ payload }) => {
      const text = String(payload);
      if (text.includes("phx_join")) joinTokens.push(text.match(/"access_token":"([^"]+)"/)?.[1] ?? "");
    }),
  );
  await login(page, "1010");
  await page.goto("/substitutions");
  await expect.poll(() => joinTokens.length, { timeout: 15_000 }).toBeGreaterThan(0);

  const claims = JSON.parse(Buffer.from(joinTokens[0].split(".")[1] ?? "", "base64url").toString() || "{}");
  expect(claims.role).toBe("authenticated");
});

test("同じ時間帯に担当がある講師には、「代講可能」ボタンの代わりに理由が出る", async ({ page }) => {
  const lessonName = `E2E代講重複テスト${Date.now()}`;
  const lessonDate = addDays(todayInTokyo(), 1);
  const placementId = await createPlacement({ teacherNumber: "1002", lessonDate, lessonName });
  const ownPlacementId = await createPlacement({ teacherNumber: "1003", lessonDate }); // 1003 も同じ時間帯に授業がある
  await adminClient()
    .from("substitution_requests")
    .insert({ placement_id: placementId, requested_by: await userIdOf("1002") });

  try {
    await login(page, "1003");
    await page.goto("/substitutions");
    const open = page.getByRole("region", { name: "募集中の代講" }).getByRole("listitem").filter({ hasText: lessonName });
    await expect(open.getByText("同じ時間帯に担当の授業があるため、立候補できません。")).toBeVisible();
    await expect(open.getByRole("button", { name: "代講可能" })).toHaveCount(0);
  } finally {
    await deletePlacements([placementId, ownPlacementId]);
  }
});
