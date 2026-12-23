import { test, expect } from "@playwright/test";
import { mockArticleAPIs, mockFormatsAPI, mockRunsAPI, MOCK_ARTICLE } from "./fixtures";

test.describe("사이드바 내비게이션", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/v1/articles?*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              MOCK_ARTICLE,
              { ...MOCK_ARTICLE, id: 2, topic: "MCP 서버 구축", title: "MCP 서버 구축", slug: "mcp-서버-구축" },
            ],
            total: 2,
            page: 1,
            limit: 20,
            indexing: false,
          },
        }),
      }),
    );

    await mockRunsAPI(page);

    await mockFormatsAPI(page);
  });

  test("아티클 목록이 사이드바에 표시된다", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("text=AI란 무엇인가?").first()).toBeVisible({
      timeout: 5000,
    });
    await expect(page.locator("text=MCP 서버 구축").first()).toBeVisible();
  });

  test("새 글 작성 버튼을 클릭하면 Launcher로 전환된다", async ({ page }) => {
    await page.goto("/");
    const newBtn = page.locator('[aria-label="새 글 작성"]').first();
    if (await newBtn.isVisible()) {
      await newBtn.click();
      const textarea = page.locator("textarea");
      await expect(textarea).toBeVisible({ timeout: 5000 });
    }
  });

  test("입력을 마치면 서버에 검색을 맡긴다", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "검색", exact: true }).click();
    const asked = page.waitForRequest((r) => new URL(r.url()).searchParams.get("q") === "MCP");
    await page.getByRole("searchbox", { name: "글 검색" }).fill("MCP");
    await asked;
    await expect(page.locator(".sidebar mark", { hasText: "MCP" }).first()).toBeVisible();
  });

  test("Ctrl K 로 화면을 찾아 연다", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".sidebar").getByText("MCP 서버 구축")).toBeVisible();
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "글이나 화면 찾기" }).fill("보관함");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/view=library/);
    await expect(page.locator(".quick-open")).toHaveCount(0);
  });
});

test.describe("테마 전환", () => {
  test.beforeEach(async ({ page }) => {
    await mockArticleAPIs(page);
  });

  test("페이지에 data-theme 속성이 존재한다", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const theme = await html.getAttribute("data-theme");
    expect(["light", "dark"]).toContain(theme);
  });
});
