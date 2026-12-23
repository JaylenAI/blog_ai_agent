import type { Page } from "@playwright/test";
import { MOCK_ARTICLE } from "./fixtures";

const TOTAL = 40;
const STATUSES = ["draft", "review", "published", "failed"] as const;

const ARTICLES = Array.from({ length: TOTAL }, (_, i) => ({
  ...MOCK_ARTICLE,
  id: i + 1,
  title: `화면 크기를 보는 글 ${i + 1}편 — 제목이 길면 줄어드는지도 함께 본다`,
  status: STATUSES[i % STATUSES.length],
  word_count: 6_000 + i,
  tags: ["화면", "크기", "스크롤"],
}));

const RUNS = ARTICLES.map(({ id, title, status }) => ({
  id,
  article_id: id,
  kind: "article",
  current_stage: "generator",
  status: status === "failed" ? "failed" : "completed",
  started_at: "2026-05-21T00:00:00Z",
  completed_at: "2026-05-21T00:20:00Z",
  error_message: status === "failed" ? "Claude CLI 응답이 600초 안에 오지 않았습니다" : "",
  retry_count: 0,
  duration_seconds: 1200,
  stage_durations: {},
  article_title: title,
  resumable: status === "failed",
}));

const CONTENT = Array.from(
  { length: 8 },
  (_, i) => `## ${i + 1}. 절 제목\n\n${"본문이 이어집니다. ".repeat(60)}\n`,
).join("\n");

function pageOf(items: readonly object[], url: URL) {
  const limit = Number(url.searchParams.get("limit") ?? 20);
  const page = Number(url.searchParams.get("page") ?? 1);
  return {
    items: items.slice((page - 1) * limit, page * limit),
    total: items.length,
    page,
    limit,
    indexing: false,
  };
}

function answer(url: URL): unknown {
  const path = url.pathname.replace("/api/v1", "");
  if (path === "/articles") return pageOf(ARTICLES, url);
  if (path === "/pipeline/runs") {
    const wanted = url.searchParams.getAll("status");
    return pageOf(RUNS.filter(({ status }) => wanted.length === 0 || wanted.includes(status)), url);
  }
  if (path === "/pipeline/runs/active") return [];
  if (path === "/pipeline/guide") {
    return { sources: [], min_references: 8, checks: [], publish_checklist: [] };
  }
  if (path === "/articles/stats") {
    const by_status = Object.fromEntries(STATUSES.map((status) => [status, TOTAL / STATUSES.length]));
    return { total: TOTAL, total_words: 240_000, by_status };
  }
  if (path === "/settings/profile") {
    return { author: "작성자", blog_name: "블로그", blog_url: "", avatar_initials: "" };
  }
  const id = /^\/articles\/(\d+)$/.exec(path)?.[1];
  if (id) return ARTICLES[Number(id) - 1];
  return path.endsWith("/validations") ? null : [];
}

/** 글이 가득 찬 서버를 흉내 낸다. 시험마다 서버를 띄우지 않고도 긴 목록을 볼 수 있다. */
export async function mockFilledBackend(page: Page): Promise<void> {
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/content")) {
      return route.fulfill({ contentType: "text/markdown", body: CONTENT });
    }
    return route.fulfill({ json: { success: true, data: answer(url), error: null } });
  });
}
