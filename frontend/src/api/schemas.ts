import { z } from "zod";
import { LOG_LEVELS } from "../types/settings";

export const ArticleStatusSchema = z.enum([
  "draft",
  "researching",
  "outlining",
  "generating",
  "validating",
  "review",
  "gate_one",
  "ready",
  "published",
  "failed",
]);

export const ArticleSchema = z.object({
  id: z.number(),
  slug: z.string(),
  title: z.string().nullable(),
  topic: z.string(),
  category: z.string().nullable(),
  format_id: z.string(),
  status: ArticleStatusSchema,
  content_path: z.string().nullable(),
  word_count: z.number(),
  image_count: z.number(),
  tags: z.array(z.string()),
  reference_count: z.number(),
  section_count: z.number(),
  thumbnail_path: z.string(),
  published_at: z.string().nullable(),
  published_url: z.string(),
  scheduled_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

function pageOf<Item extends z.ZodType>(item: Item) {
  return z.object({
    items: z.array(item),
    total: z.number(),
    page: z.number(),
    limit: z.number(),
  });
}

export const ArticleListSchema = pageOf(
  ArticleSchema.extend({ excerpt: z.string().nullable() }),
).extend({ indexing: z.boolean() });

export const ArticleStatsSchema = z.object({
  total: z.number(),
  total_words: z.number(),
  by_status: z.record(ArticleStatusSchema, z.number()),
});

export const PipelineRunSchema = z.object({
  id: z.number(),
  article_id: z.number(),
  kind: z.enum(["article", "validation"]),
  current_stage: z.string(),
  status: z.enum([
    "pending",
    "running",
    "paused",
    "completed",
    "failed",
    "cancelled",
    "interrupted",
  ]),
  error_message: z.string().optional(),
  started_at: z.string().nullable(),
  completed_at: z.string().nullable(),
  stage_durations: z.record(z.string(), z.number()),
});

export const PipelineRunListSchema = pageOf(
  PipelineRunSchema.extend({
    article_title: z.string(),
    duration_seconds: z.number().nullable(),
    resumable: z.boolean(),
  }),
);

const ValidationCategorySchema = z.enum(["style", "seo", "aeo", "geo"]);

export const PipelineGuideSchema = z.object({
  sources: z.array(z.object({ id: z.string(), label: z.string(), description: z.string() })),
  min_references: z.number(),
  checks: z.array(
    z.object({ category: ValidationCategorySchema, item: z.string(), by: z.enum(["rule", "model"]) }),
  ),
  publish_checklist: z.array(
    z.object({ id: z.string(), label: z.string(), hint: z.string() }),
  ),
});

export const ValidationItemSchema = z.object({
  category: ValidationCategorySchema,
  item: z.string(),
  passed: z.boolean(),
  score: z.number(),
  message: z.string(),
  sections: z.array(z.number()),
});

export const ValidationSummarySchema = z.object({
  total: z.number(),
  passed: z.number(),
  failed: z.number(),
  score: z.number(),
  by_category: z.record(
    z.string(),
    z.object({ total: z.number(), passed: z.number() }),
  ),
});

export const RewriteSummarySchema = z.object({
  attempts: z.number(),
  score_before: z.number(),
  score_after: z.number(),
  sections: z.array(z.number()),
  kept_reason: z.string(),
});

export const RevisionSummarySchema = z.object({
  request: z.string(),
  sections: z.array(z.number()),
  figures: z.number(),
  kept_reason: z.string(),
});

export const ValidationReportSchema = z.object({
  validations: z.array(ValidationItemSchema),
  summary: ValidationSummarySchema,
  rewrite: RewriteSummarySchema.nullable(),
  revision: RevisionSummarySchema.nullable(),
  outdated: z.boolean(),
});

const LengthPlanSchema = z.object({
  chars: z.tuple([z.number(), z.number()]),
  sections: z.object({ min: z.number(), max: z.number() }),
});

export const BlogFormatSchema = z.object({
  id: z.string(),
  name: z.string(),
  name_en: z.string(),
  description: z.string(),
  icon: z.string(),
  example_topic: z.string(),
  plans: z.object({ standard: LengthPlanSchema, long: LengthPlanSchema }),
});

export const FormatSuggestionSchema = z.object({
  format_id: z.string(),
  name: z.string(),
  icon: z.string(),
  confidence: z.number(),
  reason: z.string(),
});

const HealthCheckSchema = z.object({
  status: z.enum(["ok", "warning", "error", "disabled"]),
  message: z.string(),
  target: z.string(),
  version: z.string(),
});

export const HealthReportSchema = z.object({
  status: z.enum(["healthy", "degraded"]),
  timestamp: z.string(),
  version: z.string(),
  checks: z.object({
    database: HealthCheckSchema,
    claude_cli: HealthCheckSchema,
    mermaid_cli: HealthCheckSchema,
    browser: HealthCheckSchema,
    obsidian_vault: HealthCheckSchema,
    tistory: HealthCheckSchema,
  }),
});

export const ReferenceItemSchema = z.object({
  url: z.string(),
  title: z.string(),
  summary: z.string(),
  relevance_score: z.number(),
  source_type: z.string(),
});

export const PublishKitSchema = z.object({
  title: z.string(),
  category: z.string(),
  tags: z.array(z.string()),
  markdown: z.string().nullable(),
  images: z.array(
    z.object({
      name: z.string(),
      url: z.string(),
      drawing_key: z.string().nullable(),
      drawing_url: z.string().nullable(),
    }),
  ),
  diagrams: z.array(
    z.object({
      name: z.string(),
      content: z.string(),
      drawing_key: z.string(),
      drawing_url: z.string().nullable(),
    }),
  ),
  drawing_style: z.object({
    theme: z.string(),
    background: z.string(),
    width: z.number(),
    padding: z.number(),
    max_scale: z.number(),
  }),
  references: z.array(ReferenceItemSchema),
  thumbnail_url: z.string().nullable(),
  word_count: z.number(),
  status: ArticleStatusSchema,
  published_url: z.string(),
  published_at: z.string().nullable(),
});

export const PublicationResultSchema = z.object({
  article: ArticleSchema,
  obsidian_error: z.string(),
});

export const ObsidianSettingsSchema = z.object({
  vault_path: z.string(),
  frontmatter_tags: z.array(z.string()),
  auto_save: z.boolean(),
});

export const GeneralSettingsSchema = z.object({
  stage_timeout: z.number(),
  image_generation_enabled: z.boolean(),
  max_images_per_article: z.number(),
  max_rewrites: z.number(),
  log_level: z.enum(LOG_LEVELS),
});

export const ProfileSettingsSchema = z.object({
  author: z.string(),
  blog_name: z.string(),
  blog_url: z.string(),
  avatar_initials: z.string(),
});

export const BrandPersonaSchema = z.object({
  name: z.string(),
  tone: z.string(),
  writing_style: z.string(),
  target_audience: z.string(),
  vocabulary_level: z.string(),
  emoji_usage: z.boolean(),
  first_person: z.string(),
});
