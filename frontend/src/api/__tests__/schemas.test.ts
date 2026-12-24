import { describe, it, expect } from "vitest";
import {
  ArticleSchema,
  ArticleListSchema,
  PipelineRunSchema,
  ValidationItemSchema,
  ValidationSummarySchema,
  ValidationReportSchema,
  BlogFormatSchema,
  FormatSuggestionSchema,
  PublishKitSchema,
  ObsidianSettingsSchema,
  GeneralSettingsSchema,
} from "../schemas";

describe("ArticleSchema", () => {
  const valid = {
    id: 1,
    slug: "test",
    title: "제목",
    topic: "주제",
    category: "AI",
    format_id: "concept",
    status: "draft",
    content_path: null,
    word_count: 5000,
    image_count: 3,
    tags: [],
    reference_count: 0,
    section_count: 0,
    thumbnail_path: "",
    published_at: null,
    published_url: "",
    scheduled_at: null,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
  };

  it("accepts valid article", () => {
    expect(ArticleSchema.parse(valid)).toEqual(valid);
  });

  it("accepts nullable title", () => {
    const result = ArticleSchema.parse({ ...valid, title: null });
    expect(result.title).toBeNull();
  });

  it("accepts optional tags", () => {
    const result = ArticleSchema.parse({ ...valid, tags: ["AI", "RAG"] });
    expect(result.tags).toEqual(["AI", "RAG"]);
  });

  it("rejects invalid status", () => {
    expect(() =>
      ArticleSchema.parse({ ...valid, status: "invalid_status" }),
    ).toThrow();
  });

  it("rejects missing required fields", () => {
    expect(() => ArticleSchema.parse({ id: 1 })).toThrow();
  });
});

describe("ArticleListSchema", () => {
  it("accepts valid article list", () => {
    const data = {
      items: [
        {
          id: 1,
          slug: "a",
          title: null,
          topic: "t",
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
          created_at: "",
          updated_at: "",
          excerpt: "본문에서 찾은 문장",
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      indexing: false,
    };
    expect(ArticleListSchema.parse(data)).toEqual(data);
  });
});

describe("PipelineRunSchema", () => {
  const run = {
    id: 1,
    article_id: 2,
    kind: "article",
    current_stage: "researcher",
    status: "running",
    started_at: "2026-01-01T00:00:00",
    completed_at: null,
    stage_durations: { router: 12.5 },
  };

  it("서버가 보내는 상태를 모두 받는다", () => {
    for (const status of ["pending", "running", "paused", "completed", "failed", "cancelled", "interrupted"]) {
      expect(PipelineRunSchema.parse({ ...run, status }).status).toBe(status);
    }
    expect(PipelineRunSchema.safeParse({ ...run, status: "unknown" }).success).toBe(false);
  });

  it("아직 차례를 기다리는 실행은 시작 시각이 없다", () => {
    expect(PipelineRunSchema.parse({ ...run, status: "pending", started_at: null }).started_at).toBeNull();
  });

  it("끝난 시각과 실패 이유를 그대로 둔다", () => {
    const failed = { ...run, completed_at: "2026-01-01T01:00:00", error_message: "timeout" };
    expect(PipelineRunSchema.parse(failed)).toMatchObject(failed);
  });

  it("글 작성인지 재검증인지 알 수 없으면 받지 않는다", () => {
    expect(PipelineRunSchema.safeParse({ ...run, kind: undefined }).success).toBe(false);
  });
});

describe("ValidationSchemas", () => {
  it("accepts valid validation item", () => {
    const item = {
      category: "style",
      item: "제목 길이",
      passed: true,
      score: 0.95,
      message: "통과",
      sections: [],
    };
    expect(ValidationItemSchema.parse(item).passed).toBe(true);
  });

  it("rejects invalid category", () => {
    expect(() =>
      ValidationItemSchema.parse({
        category: "invalid",
        item: "x",
        passed: true,
        score: 1,
        message: "",
      }),
    ).toThrow();
  });

  it("accepts valid validation summary", () => {
    const summary = {
      total: 22,
      passed: 20,
      failed: 2,
      score: 0.91,
      by_category: {
        style: { total: 14, passed: 13 },
        seo: { total: 4, passed: 4 },
      },
    };
    expect(ValidationSummarySchema.parse(summary).total).toBe(22);
  });

  it("accepts valid validation result", () => {
    const result = {
      validations: [
        {
          category: "seo",
          item: "메타 디스크립션",
          passed: true,
          score: 1,
          message: "OK",
          sections: [3],
        },
      ],
      summary: {
        total: 1,
        passed: 1,
        failed: 0,
        score: 1,
        by_category: { seo: { total: 1, passed: 1 } },
      },
      rewrite: {
        attempts: 1,
        score_before: 0.8,
        score_after: 0.96,
        sections: [2],
        kept_reason: "",
      },
      revision: { request: "예시를 더", sections: [2], figures: 1, kept_reason: "" },
      outdated: false,
    };
    const report = ValidationReportSchema.parse(result);
    expect(report.validations).toHaveLength(1);
    expect(report.rewrite?.sections).toEqual([2]);
    const untouched = ValidationReportSchema.parse({ ...result, rewrite: null, revision: null });
    expect(untouched.rewrite).toBeNull();
    expect(untouched.revision).toBeNull();
  });
});

describe("BlogFormatSchema", () => {
  it("accepts valid format", () => {
    const format = {
      id: "concept",
      name: "개념형",
      name_en: "Concept",
      description: "개념 해설",
      icon: "📚",
      example_topic: "RAG 완벽 가이드",
      plans: {
        standard: { chars: [6000, 8000], sections: { min: 7, max: 9 } },
        long: { chars: [10000, 13000], sections: { min: 9, max: 11 } },
      },
    };
    expect(BlogFormatSchema.parse(format).id).toBe("concept");
  });

  it("rejects a format without a long plan", () => {
    expect(() =>
      BlogFormatSchema.parse({
        id: "x",
        name: "x",
        name_en: "x",
        description: "",
        icon: "",
        example_topic: "",
        plans: { standard: { chars: [1000, 2000], sections: { min: 1, max: 2 } } },
      }),
    ).toThrow();
  });
});

describe("FormatSuggestionSchema", () => {
  it("accepts valid suggestion", () => {
    const s = {
      format_id: "tutorial",
      name: "튜토리얼형",
      icon: "🛠️",
      confidence: 0.85,
      reason: "실습 중심",
    };
    expect(FormatSuggestionSchema.parse(s).confidence).toBe(0.85);
  });
});

describe("PublishKitSchema", () => {
  it("accepts valid publish kit", () => {
    const kit = {
      title: "제목",
      category: "AI",
      tags: ["tag1"],
      markdown: "# content",
      images: [{ name: "a.svg", url: "/img/a.svg", drawing_key: "k1", drawing_url: null }],
      diagrams: [
        { name: "다이어그램 1", content: "graph TD", drawing_key: "k2", drawing_url: "/d/k2" },
      ],
      drawing_style: { theme: "dark", background: "#1a1a2e", width: 1200, padding: 32, max_scale: 1.6 },
      references: [{ url: "https://example.com", title: "참고", summary: "요약", relevance_score: 0.9, source_type: "web" }],
      thumbnail_url: "/api/v1/articles/1/images/thumbnail.png",
      word_count: 5000,
      status: "ready",
      published_url: "",
      published_at: null,
    };
    expect(PublishKitSchema.parse(kit).word_count).toBe(5000);
  });

  it("accepts null markdown", () => {
    const kit = {
      title: "",
      category: "",
      tags: [],
      markdown: null,
      images: [],
      diagrams: [],
      drawing_style: { theme: "dark", background: "#1a1a2e", width: 1200, padding: 32, max_scale: 1.6 },
      references: [],
      thumbnail_url: null,
      word_count: 0,
      status: "draft",
      published_url: "",
      published_at: null,
    };
    expect(PublishKitSchema.parse(kit).markdown).toBeNull();
  });
});

describe("ObsidianSettingsSchema", () => {
  it("accepts valid settings", () => {
    const s = {
      vault_path: "/vault",
      frontmatter_tags: ["project/blog"],
      auto_save: true,
    };
    expect(ObsidianSettingsSchema.parse(s).auto_save).toBe(true);
  });
});

describe("GeneralSettingsSchema", () => {
  it("accepts valid settings", () => {
    const s = {
      stage_timeout: 600,
      image_generation_enabled: true,
      max_images_per_article: 10,
      max_rewrites: 2,
      log_level: "INFO",
    };
    expect(GeneralSettingsSchema.parse(s).stage_timeout).toBe(600);
  });
});
