import { test, expect } from "@playwright/test";
import { MOCK_ARTICLE, mockArticleAPIs, mockFormatsAPI, mockRunsAPI } from "./fixtures";

test.describe("페이지 새로고침 상태 복원", () => {
  test.beforeEach(async ({ page }) => {
    await mockFormatsAPI(page);
  });

  test("활성 run이 없으면 Launcher가 표시된다", async ({ page }) => {
    await page.route("**/api/v1/articles?*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 20, indexing: false },
        }),
      }),
    );

    await mockRunsAPI(page);

    await page.goto("/");

    const input = page.locator(
      'input[placeholder], textarea[placeholder]',
    ).first();
    await expect(input).toBeVisible({ timeout: 5000 });
  });

  test("paused 상태 run이 있으면 Gate 모달이 표시된다", async ({ page }) => {
    await page.route("**/api/v1/articles?*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { items: [], total: 0, page: 1, limit: 20, indexing: false },
        }),
      }),
    );

    await mockRunsAPI(page, [
      {
        id: 1,
        article_id: 1,
        kind: "article",
        current_stage: "gate_one",
        status: "paused",
        started_at: "2026-05-21T00:00:00",
        completed_at: null,
      },
    ]);

    await page.route("**/api/v1/articles/1", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            id: 1,
            topic: "복원 테스트",
            title: "복원 테스트",
            slug: "복원-테스트",
            status: "draft",
            created_at: "2026-05-21T00:00:00",
            updated_at: "2026-05-21T00:00:00",
          },
        }),
      }),
    );

    await page.goto("/");

    await expect(
      page.getByRole("dialog", { name: "아웃라인 검수" }),
    ).toBeVisible({ timeout: 10000 });
  });

  test("새로고침해도 연 글과 창이 그대로다", async ({ page }) => {
    await mockArticleAPIs(page);
    await page.route("**/api/v1/articles/1", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: MOCK_ARTICLE }),
      }),
    );
    await page.route("**/api/v1/articles/1/content", (route) =>
      route.fulfill({ status: 200, contentType: "text/markdown", body: "## 첫 절" }),
    );

    await page.goto("/?article=1&panel=stages");
    const panel = page.getByRole("dialog", { name: "글 작성 단계" });
    await expect(panel).toBeVisible();
    await page.reload();
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/\?article=1$/);
    await expect(page.getByRole("heading", { name: MOCK_ARTICLE.title })).toBeVisible();
  });
});
