import type { ApiResponse, Article } from "../types/article";
import type { BlogFormat, FormatSuggestion } from "../types/format";
import type {
  PipelineEvent,
  PipelineRun,
  ValidationReport,
} from "../types/pipeline";
import type { ImageMode, PublishKit, ReferenceItem } from "../types/publish";
import type {
  BatchUpdateRequest,
  BatchUpdateResult,
  BrandPersona,
  GeneralSettings,
  ObsidianSettings,
  ProfileSettings,
} from "../types/settings";
import { ApiError, NetworkError } from "./errors";
import { API_BASE_URL, errorMessageOf } from "./http";
import type { z } from "zod";
import {
  ArticleSchema,
  ArticleListSchema,
  PipelineRunSchema,
  ValidationReportSchema,
  BlogFormatSchema,
  FormatSuggestionSchema,
  PublishKitSchema,
  ReferenceItemSchema,
  ObsidianSettingsSchema,
  GeneralSettingsSchema,
  ProfileSettingsSchema,
  BrandPersonaSchema,
} from "./schemas";

async function request<T>(
  path: string,
  options: RequestInit = {},
  schema?: z.ZodType<T>,
): Promise<ApiResponse<T>> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
    });
  } catch {
    throw new NetworkError();
  }

  if (!res.ok) {
    throw new ApiError(res.status, await errorMessageOf(res));
  }

  const json = (await res.json()) as ApiResponse<T>;

  if (schema && json.data != null) {
    const result = schema.safeParse(json.data);
    if (result.success) {
      return { ...json, data: result.data };
    }
    if (import.meta.env.DEV) {
      console.warn("[API] validation failed:", path, result.error.issues);
    }
    return { ...json, data: json.data as T };
  }

  return json;
}

async function requestText(path: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new NetworkError();
  }
  if (!res.ok) return null;
  return res.text();
}

export const api = {
  articles: {
    list: (page = 1, limit = 20) =>
      request<{ items: Article[]; total: number; page: number; limit: number }>(
        `/articles?page=${page}&limit=${limit}`,
        {},
        ArticleListSchema,
      ),
    get: (id: number) => request<Article>(`/articles/${id}`, {}, ArticleSchema),
    /** 가장 최근 검증 결과. 검증한 적이 없으면 null. */
    getValidations: (id: number) =>
      request<ValidationReport | null>(
        `/articles/${id}/validations`,
        {},
        ValidationReportSchema.nullable(),
      ),
    create: (topic: string, title?: string, formatId?: string) =>
      request<Article>("/articles", {
        method: "POST",
        body: JSON.stringify({ topic, title, format_id: formatId }),
      }, ArticleSchema),
    getContent: (id: number) => requestText(`/articles/${id}/content`),
    /** 지금 본문으로 만든 발행용 HTML. */
    getHtml: (id: number, images: ImageMode) =>
      request<string>(`/articles/${id}/html?images=${images}`),
    listImages: (id: number) =>
      request<string[]>(`/articles/${id}/images`),
    imageUrl: (id: number, filename: string) =>
      `${API_BASE_URL}/articles/${id}/images/${encodeURIComponent(filename)}`,
    delete: (id: number) =>
      request<{ deleted: boolean }>(`/articles/${id}`, { method: "DELETE" }),
    updateContent: (id: number, content: string) =>
      request<{ word_count: number }>(`/articles/${id}/content`, {
        method: "PUT",
        body: JSON.stringify({ content }),
      }),
    saveObsidian: (id: number) =>
      request<{ success: boolean; path?: string }>(`/articles/${id}/save-obsidian`, {
        method: "POST",
      }),
    listVersions: (id: number) =>
      request<{ version_id: string; timestamp: string; size: number; word_count: number }[]>(
        `/articles/${id}/versions`,
      ),
    getVersionContent: (id: number, versionId: string) =>
      requestText(`/articles/${id}/versions/${versionId}`),
    restoreVersion: (id: number, versionId: string) =>
      request<{ restored: boolean; word_count: number }>(
        `/articles/${id}/versions/${versionId}/restore`,
        { method: "POST" },
      ),
    update: (id: number, data: { title?: string; category?: string; status?: string; tags?: string[] }) =>
      request<Article>(`/articles/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }, ArticleSchema),
    getReferences: (id: number) =>
      request<ReferenceItem[]>(`/articles/${id}/references`, {}, ReferenceItemSchema.array()),
  },

  publishKit: {
    get: (id: number) => request<PublishKit>(`/articles/${id}/publish-kit`, {}, PublishKitSchema),
    saveDrawing: (id: number, key: string, png: Blob) =>
      request<{ url: string }>(`/articles/${id}/drawings/${key}`, {
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: png,
      }),
  },

  formats: {
    list: () => request<BlogFormat[]>("/formats", {}, BlogFormatSchema.array()),
    suggest: (topic: string) =>
      request<FormatSuggestion[]>(
        `/formats/suggest?topic=${encodeURIComponent(topic)}`,
        {},
        FormatSuggestionSchema.array(),
      ),
  },

  pipeline: {
    start: (articleId: number, autoGateOne = false, formatId?: string) =>
      request<{ events: PipelineEvent[]; run_id: number }>("/pipeline/start", {
        method: "POST",
        body: JSON.stringify({
          article_id: articleId,
          auto_gate_one: autoGateOne,
          format_id: formatId,
        }),
      }),
    approve: (runId: number) =>
      request<{ events: PipelineEvent[] }>(
        `/pipeline/runs/${runId}/approve`,
        { method: "POST" },
      ),
    reject: (runId: number) =>
      request<{ status: string }>(`/pipeline/runs/${runId}/reject`, {
        method: "POST",
      }),
    getRun: (runId: number) => request<PipelineRun>(`/pipeline/runs/${runId}`, {}, PipelineRunSchema),
    getActiveRun: () =>
      request<PipelineRun | null>("/pipeline/runs/active", {}, PipelineRunSchema.nullable()),
    cancel: (runId: number) =>
      request<{ status: string }>(`/pipeline/runs/${runId}/cancel`, {
        method: "POST",
      }),
    listRuns: (articleId?: number, limit = 20, offset = 0) => {
      const params = new URLSearchParams();
      if (articleId != null) params.set("article_id", String(articleId));
      params.set("limit", String(limit));
      params.set("offset", String(offset));
      return request<PipelineRun[]>(`/pipeline/runs?${params}`, {}, PipelineRunSchema.array());
    },
  },

  health: {
    detailed: () => request<{
      status: string;
      timestamp: string;
      version: string;
      checks: Record<string, { status: string; message?: string; blog_url?: string; http_status?: number; path?: string; version?: string }>;
    }>("/health/detailed"),
  },

  settings: {
    getStyleGuide: () => requestText("/settings/style-guide"),
    getProfile: () =>
      request<ProfileSettings>("/settings/profile", {}, ProfileSettingsSchema),
    updateProfile: (data: ProfileSettings) =>
      request<ProfileSettings>("/settings/profile", {
        method: "PUT",
        body: JSON.stringify(data),
      }, ProfileSettingsSchema),
    getPersona: () =>
      request<BrandPersona>("/settings/brand-persona", {}, BrandPersonaSchema),
    updatePersona: (data: BrandPersona) =>
      request<BrandPersona>("/settings/brand-persona", {
        method: "PUT",
        body: JSON.stringify(data),
      }, BrandPersonaSchema),
    getObsidian: () =>
      request<ObsidianSettings>("/settings/obsidian", {}, ObsidianSettingsSchema),
    updateObsidian: (data: ObsidianSettings) =>
      request<ObsidianSettings>("/settings/obsidian", {
        method: "PUT",
        body: JSON.stringify(data),
      }, ObsidianSettingsSchema),
    getGeneral: () =>
      request<GeneralSettings>("/settings/general", {}, GeneralSettingsSchema),
    updateGeneral: (data: GeneralSettings) =>
      request<GeneralSettings>("/settings/general", {
        method: "PUT",
        body: JSON.stringify(data),
      }, GeneralSettingsSchema),
    batchUpdate: (data: BatchUpdateRequest) =>
      request<BatchUpdateResult>("/settings/batch-update", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },
};
