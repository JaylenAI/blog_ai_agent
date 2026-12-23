import type { ApiResponse, Article, ArticleListItem, ArticlePage, Page } from "../types/article";
import type {
  PipelineEvent,
  PipelineGuide,
  PipelineRun,
  PipelineRunListItem,
  ValidationItem,
  ValidationReport,
} from "../types/pipeline";
import { useArticleStore } from "../stores/article-store";
import { usePipelineStore } from "../stores/pipeline-store";

export function makeArticle(overrides: Partial<Article> = {}): Article {
  return {
    id: 1,
    slug: "test",
    title: "테스트 글",
    topic: "테스트",
    category: null,
    format_id: "concept",
    status: "draft",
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
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeListItem(overrides: Partial<ArticleListItem> = {}): ArticleListItem {
  return { ...makeArticle(overrides), excerpt: null, ...overrides };
}

/** 목록 API 의 답. */
export function pageOf(
  items: ArticleListItem[],
  overrides: Partial<ArticlePage> = {},
): ApiResponse<ArticlePage> {
  return {
    success: true,
    data: { items, total: items.length, page: 1, limit: 20, indexing: false, ...overrides },
  };
}

export function makeServerRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    id: 1,
    article_id: 1,
    kind: "article",
    current_stage: "router",
    status: "running",
    started_at: "2026-01-01T00:00:00Z",
    completed_at: null,
    stage_durations: {},
    ...overrides,
  };
}

/** 파이프라인 안내 API 의 답. */
export function makeGuide(overrides: Partial<PipelineGuide> = {}): PipelineGuide {
  return {
    sources: [
      { id: "official", label: "공식 문서", description: "공식 가이드" },
      { id: "github", label: "GitHub", description: "예제 코드" },
      { id: "blog", label: "영문 블로그", description: "해외 기술 블로그" },
    ],
    min_references: 8,
    checks: [
      { category: "seo", item: "제목 길이", by: "rule" },
      { category: "geo", item: "인용할 만한 문장", by: "model" },
    ],
    publish_checklist: [
      { id: "read", label: "처음부터 끝까지 읽어 봤습니다", hint: "어색한 문장" },
      { id: "facts", label: "수치와 날짜가 맞습니다", hint: "원문과 견주기" },
    ],
    ...overrides,
  };
}

export function makeRunItem(overrides: Partial<PipelineRunListItem> = {}): PipelineRunListItem {
  return {
    ...makeServerRun(overrides),
    article_title: "테스트 글",
    error_message: "",
    duration_seconds: null,
    resumable: false,
    ...overrides,
  };
}

/** 실행 기록 API 의 답. */
export function runPageOf(
  runs: PipelineRunListItem[],
  total = runs.length,
): ApiResponse<Page<PipelineRunListItem>> {
  return { success: true, data: { items: runs, total, page: 1, limit: 50 } };
}

export function makeEvent(
  overrides: Partial<PipelineEvent> & Pick<PipelineEvent, "event_type" | "stage">,
): PipelineEvent {
  return { message: "", data: {}, created_at: "2026-01-01T00:00:00Z", ...overrides };
}

/** 서버가 보내는 SSE 응답. 이벤트 하나를 두 조각으로 잘라 보내 이어 붙이는지도 본다. */
export function sseResponse(events: PipelineEvent[]): Response {
  const text = events.map((e) => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  const bytes = new TextEncoder().encode(text);
  const half = Math.floor(bytes.length / 2);
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(bytes.slice(0, half));
        c.enqueue(bytes.slice(half));
        c.close();
      },
    }),
  );
}

export function makeValidation(overrides: Partial<ValidationItem> = {}): ValidationItem {
  return {
    category: "seo",
    item: "제목 길이",
    passed: true,
    score: 0.9,
    message: "적절한 길이",
    sections: [],
    ...overrides,
  };
}

export function makeReport(validations: ValidationItem[] = [makeValidation()]): ValidationReport {
  const passed = validations.filter((v) => v.passed).length;
  const total = validations.length;
  return {
    validations,
    summary: {
      total,
      passed,
      failed: total - passed,
      score: total === 0 ? 0 : passed / total,
      by_category: {},
    },
    rewrite: null,
    revision: null,
    outdated: false,
  };
}

export function resetRunStores(): void {
  usePipelineStore.getState().reset();
  useArticleStore.setState({
    view: "write",
    activeArticle: null,
    opening: null,
    articleContent: null,
    gateModal: null,
    revision: 0,
    names: {},
  });
}

/** 글을 열고 그 글에 이벤트를 차례로 흘려 넣는다. */
export function openArticleWithEvents(events: PipelineEvent[], article = makeArticle()): Article {
  useArticleStore.getState().setActiveArticle(article);
  for (const event of events) usePipelineStore.getState().addEvent(article.id, event);
  return article;
}
