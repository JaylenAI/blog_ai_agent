import { expect, test, type Page } from "@playwright/test";

// 응답을 흉내 내지 않고 진짜 백엔드에 대고 누른다. CLI 만 가짜다(backend/scripts/serve_fake.py).
// 다른 시험이 남긴 검수 창이 뜨지 않도록 차례로 돈다.
test.describe.configure({ mode: "default" });

const PROFILE_NAME = "시험 작성자";

async function writeArticle(page: Page, topic: string): Promise<void> {
  await page.goto("/");
  await page.getByLabel("주제", { exact: true }).fill(topic);
  await page.getByRole("button", { name: /생성 시작/ }).click();

  const outline = page.getByRole("dialog", { name: "아웃라인 검수" });
  await outline.getByRole("button", { name: "본문 생성 시작" }).click();

  const final = page.getByRole("dialog", { name: "최종 검수" });
  await final.getByRole("tab", { name: "발행 확인" }).click();
  const approve = final.getByRole("button", { name: "발행 준비", exact: true });
  await expect(approve).toBeDisabled();
  for (const box of await final.getByRole("checkbox").all()) await box.click();
  await approve.click();
  await expect(page.locator(".pipeline-pill")).toHaveText("발행 준비 완료");
}

test("주제를 적어 발행 준비까지 마치고, 고친 뒤 보관함에서 찾는다", async ({ page }) => {
  await writeArticle(page, "진짜 서버로 쓰는 글");

  await page.getByRole("button", { name: "편집", exact: true }).first().click();
  const editor = page.locator(".md-editor-textarea");
  const added = "손으로 덧붙인 무지개 문장입니다.";
  await editor.fill(`${await editor.inputValue()}\n\n${added}`);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await page.locator(".edit-bar").getByRole("button", { name: "닫기" }).click();
  await page.reload();
  await expect(page.locator(".markdown-body").getByText(added)).toBeVisible();

  await page.goto("/?view=library");
  await page.getByRole("main").getByRole("searchbox", { name: "글 검색" }).fill("무지개");
  const rows = page.locator(".list-table tbody tr");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("진짜 서버로 쓰는 글");
});

test("저장한 설정은 새로고침해도 남는다", async ({ page }) => {
  await page.goto("/?panel=settings");
  const settings = page.getByRole("dialog");
  await settings.getByLabel("표시 이름").fill(PROFILE_NAME);
  await settings.getByRole("button", { name: /저장/ }).click();
  await expect(settings.getByText("저장했습니다")).toBeVisible();
  await page.reload();
  await expect(settings.getByLabel("표시 이름")).toHaveValue(PROFILE_NAME);
});

test("시스템 상태에 서버가 점검한 결과가 보인다", async ({ page }) => {
  await page.goto("/?panel=health");
  const health = page.getByRole("dialog");
  await expect(health.getByText("fake Claude Code")).toBeVisible();
});

test("없는 글의 주소로 들어오면 이유를 말한다", async ({ page }) => {
  await page.goto("/?article=99999");
  await expect(page.getByText("글을 찾을 수 없습니다").first()).toBeVisible();
});
