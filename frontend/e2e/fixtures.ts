import type { Page } from "@playwright/test";

/**
 * 검수를 기다리는 실행이 남아 있으면 화면을 열 때마다 검수 창이 뜨고, 떠 있는 동안에는
 * 그 밖을 누를 수 없다. 사이드바를 조작하는 시험은 들어가자마자 창을 닫는다.
 */
export async function dismissModalIfPresent(page: Page): Promise<void> {
  const dialog = page.locator("dialog[open]");
  if (await dialog.isVisible().catch(() => false)) {
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  }
}

export const MOCK_ARTICLE = {
  id: 1,
  topic: "AI란 무엇인가?",
  title: "AI란 무엇인가?",
  slug: "ai란-무엇인가",
  status: "draft",
  category: null,
  format_id: "standard",
  content_path: null,
  word_count: 0,
  image_count: 0,
  tags: [],
  reference_count: 0,
  section_count: 0,
  thumbnail_path: "",
  published_at: null,
  published_url: "",
  scheduled_at: null,
  created_at: "2026-05-21T00:00:00",
  updated_at: "2026-05-21T00:00:00",
  excerpt: null,
};

const EVENT_TIME = "2026-05-21T00:00:00Z";

export const SSE_EVENTS = {
  stageStart: (stage: string) =>
    `data: ${JSON.stringify({ event_type: "stage_start", stage, message: `${stage} 시작`, data: { run_id: 1 }, created_at: EVENT_TIME })}\n\n`,
  stageComplete: (stage: string) =>
    `data: ${JSON.stringify({ event_type: "stage_complete", stage, message: `${stage} 완료`, data: {}, created_at: EVENT_TIME })}\n\n`,
  gatePending: (gate: string) =>
    `data: ${JSON.stringify({ event_type: "gate_pending", stage: gate, message: "게이트 대기", data: { run_id: 1 }, created_at: EVENT_TIME })}\n\n`,
  pipelineComplete: () =>
    `data: ${JSON.stringify({ event_type: "pipeline_complete", stage: "publisher", message: "파이프라인 완료", data: {}, created_at: EVENT_TIME })}\n\n`,
  stageError: (msg: string) =>
    `data: ${JSON.stringify({ event_type: "stage_error", stage: "router", message: msg, data: {}, created_at: EVENT_TIME })}\n\n`,
};

export async function mockArticleAPIs(page: Page) {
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

  await page.route("**/api/v1/articles", (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: MOCK_ARTICLE }),
      });
    }
    return route.continue();
  });

  await mockRunsAPI(page);
  await mockFormatsAPI(page);
}

/** 서버에 남아 있는 실행. 화면은 새로고침 뒤 목록과 진행 기록을 차례로 읽는다. */
export async function mockRunsAPI(page: Page, runs: object[] = []) {
  const reply = (data: unknown) => ({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, data }),
  });
  const saved = runs.map((run) => ({ stage_durations: {}, ...run }));
  const items = saved.map((run) => ({
    article_title: MOCK_ARTICLE.title,
    duration_seconds: null,
    resumable: false,
    ...run,
  }));
  await page.route("**/api/v1/pipeline/runs?*", (route) =>
    route.fulfill(reply({ items, total: items.length, page: 1, limit: 20 })),
  );
  await page.route("**/api/v1/pipeline/runs/active", (route) => route.fulfill(reply(saved)));
  await page.route("**/api/v1/pipeline/runs/*/log", (route) =>
    route.fulfill(reply({ run: saved[0], events: [] })),
  );
  await page.route("**/api/v1/pipeline/guide", (route) =>
    route.fulfill(reply({ sources: [], min_references: 8, checks: [], publish_checklist: [] })),
  );
}

export async function mockFormatsAPI(page: Page) {
  await page.route("**/api/v1/formats", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [] }),
    }),
  );

  await page.route("**/api/v1/formats/suggest?*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [] }),
    }),
  );
}
