import { expect, test, type Page } from "@playwright/test";

/**
 * デモ業務フロー（13ステップ）を管理画面の操作だけで実行します。
 *  1. ログイン
 *  2. ATBBから取得  3. ITANDI BBから取得
 *  4. 物件を選択  5. 掲載文を生成  6. プレビューを確認  7. 投稿する
 *  8. 取得元で賃料を変更  9. 再取得して変更を検知  10. 掲載を更新
 *  11. 取得元で募集終了に変更  12. 募集状況の監視を実行  13. 停止処理を実行 → 停止済み
 */

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@tadaheya.jp";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Tadaheya!2026";

async function login(page: Page) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(ADMIN_EMAIL);
  await page.locator('input[name="password"]').fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "ダッシュボード" })).toBeVisible();
}

async function collect(page: Page, source: "ATBB" | "ITANDI") {
  await page.goto("/collection");
  const label = source === "ATBB" ? "ATBBから取得" : "ITANDI BBから取得";
  await page.getByRole("button", { name: label, exact: true }).click();
  const card = page.getByTestId(`job-COLLECT_${source}`);
  await expect(card).toHaveAttribute("data-status", "SUCCEEDED", { timeout: 120_000 });
  await expect(card).toContainText("取得件数");
}

test("デモ業務フロー: 取得 → 生成 → 投稿 → 変更検知・更新 → 募集終了 → 停止", async ({ page }) => {
  // 1. ログイン
  await login(page);

  // 2-3. 物件取得
  await collect(page, "ATBB");
  await collect(page, "ITANDI");

  // 4. 未投稿・募集中で投稿可能な物件を選ぶ
  await page.goto("/properties?pub=unpublished&status=AVAILABLE");
  const hrefs = await page.locator('table a[href^="/properties/"]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("href")!))]);
  expect(hrefs.length).toBeGreaterThan(0);
  let propertyUrl: string | null = null;
  for (const href of hrefs.slice(0, 15)) {
    await page.goto(href);
    const publish = page.getByRole("button", { name: "投稿する", exact: true });
    if ((await publish.count()) && (await publish.isEnabled())) {
      propertyUrl = href;
      break;
    }
  }
  expect(propertyUrl, "投稿可能な物件が見つかりません").not.toBeNull();
  const subtitle = (await page.locator("main p", { hasText: "・" }).first().textContent()) ?? "";
  const source: "ATBB" | "ITANDI" = subtitle.includes("ITANDI") ? "ITANDI" : "ATBB";

  // 5. 掲載文を生成
  await page.getByRole("button", { name: "掲載文を生成" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "生成する" }).click();
  await expect(page.getByText(/掲載文を生成しました/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "投稿詳細・編集" })).toBeVisible();

  // 6. プレビュー
  await page.getByText("掲載プレビューを表示").click();
  await expect(page.getByText("掲載プレビュー", { exact: true })).toBeVisible();

  // 7. 投稿（模擬ジモティー）
  await page.getByRole("button", { name: "投稿する", exact: true }).click();
  const publishDialog = page.getByRole("dialog");
  await expect(publishDialog.getByText("実際のジモティーには掲載されません")).toBeVisible();
  await publishDialog.getByRole("button", { name: "投稿を実行" }).click();
  await expect(publishDialog.getByText("模擬掲載ID")).toBeVisible();
  await expect(publishDialog.locator(".font-mono", { hasText: /^DEMO-JMT-\d+$/ })).toBeVisible();
  await publishDialog.getByText("閉じる", { exact: true }).click();
  await expect(page.getByRole("button", { name: "掲載内容を再送信" })).toBeVisible();

  // 8. 取得元（模擬）で賃料を変更
  await page.getByRole("link", { name: "取得元データを変更（デモ）" }).click();
  const simDialog = page.getByRole("dialog");
  await expect(simDialog.getByText("取得元データの変更（デモ）")).toBeVisible();
  const rentInput = simDialog.locator('input[type="number"]').first();
  const oldRent = Number(await rentInput.inputValue());
  const newRent = oldRent - 3000;
  await rentInput.fill(String(newRent));
  await simDialog.getByRole("button", { name: "変更を保存" }).click();
  await expect(page.getByText(/次回の取得・監視で検知されます/).first()).toBeVisible();

  // 9. 再取得で変更を検知 → 更新待ち
  await collect(page, source);
  await page.goto(propertyUrl!);
  await expect(page.getByText(`${newRent.toLocaleString("ja-JP")}円`).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "掲載を更新する" })).toBeVisible();
  await page.getByRole("tab", { name: /価格変更履歴/ }).click();
  await expect(page.getByRole("tabpanel").getByText(`${newRent.toLocaleString("ja-JP")}円`).first()).toBeVisible();

  // 10. 掲載を更新
  await page.getByRole("button", { name: "掲載を更新する" }).click();
  await expect(page.getByText("掲載内容を更新しました。").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "掲載内容を再送信" })).toBeVisible();

  // 11. 取得元（模擬）で募集終了に変更
  await page.getByRole("link", { name: "取得元データを変更（デモ）" }).click();
  const simDialog2 = page.getByRole("dialog");
  await simDialog2.locator("select").selectOption({ label: "募集終了" });
  await simDialog2.getByRole("button", { name: "変更を保存" }).click();
  await expect(page.getByText(/掲載状態を「募集終了」/).first()).toBeVisible();

  // 12. 募集状況の監視 → 停止待ち
  await page.goto("/collection/monitoring");
  await page.getByRole("button", { name: "募集状況の監視を実行" }).click();
  await expect(page.getByText("募集状況の監視が完了しました").first()).toBeVisible({ timeout: 180_000 });
  const row = page
    .getByRole("row")
    .filter({ has: page.locator(`a[href="${propertyUrl}"]`) })
    .filter({ has: page.getByRole("button", { name: "停止処理を実行" }) });
  await expect(row).toBeVisible();
  await expect(row.getByText("募集終了", { exact: true })).toBeVisible();

  // 13. 停止処理を実行 → 停止済み
  await row.getByRole("button", { name: "停止処理を実行" }).click();
  await expect(page.getByText("掲載を停止しました。").first()).toBeVisible();
  await page.goto(propertyUrl!);
  await expect(page.locator("main").getByText("停止済み").first()).toBeVisible();
  await expect(page.locator("main").getByText("募集終了").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "再投稿する" })).toBeDisabled();
});

test("閲覧ユーザーは操作ボタンが表示されず、APIも拒否される", async ({ page, request }) => {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill("viewer@tadaheya.jp");
  await page.locator('input[name="password"]').fill("Viewer!2026");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/collection");
  await expect(page.getByRole("button", { name: "ATBBから取得", exact: true })).toBeDisabled();
  const res = await page.request.post("/api/collection/run", { data: { source: "ATBB" } });
  expect(res.status()).toBe(403);
  const anon = await request.post("/api/collection/run", { data: { source: "ATBB" }, headers: { cookie: "" } });
  expect([401, 403]).toContain(anon.status());
});
