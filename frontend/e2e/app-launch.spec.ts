import { test, expect } from "@playwright/test";
import { mockArticleAPIs } from "./fixtures";

test.describe("앱 초기 로딩", () => {
  test.beforeEach(async ({ page }) => {
    await mockArticleAPIs(page);
  });

  test("메인 페이지가 정상 로딩된다", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();
  });

  test("Launcher 주제 입력 textarea가 표시된다", async ({ page }) => {
    await page.goto("/");
    const textarea = page.locator("textarea");
    await expect(textarea).toBeVisible({ timeout: 5000 });
  });

  test("주제 없이 시작하면 이유를 말하고, 적으면 사라진다", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /생성 시작/ }).click();
    const reason = page.getByText("주제를 적어 주세요");
    await expect(reason).toBeVisible();
    await expect(page.locator("textarea")).toBeFocused();
    await page.locator("textarea").fill("테스트 주제");
    await expect(reason).toHaveCount(0);
  });
});
