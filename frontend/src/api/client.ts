import type {
  ApiResponse,
  Article,
  ArticlePage,
  ArticleQuery,
  ArticleStats,
} from "../types/article";
import type { BlogFormat, FormatSuggestion } from "../types/format";
import type {
  PipelineRun,
  PipelineRunLog,
  ValidationReport,
} from "../types/pipeline";
import type { ImageMode, PublicationResult, PublishKit, ReferenceItem } from "../types/publish";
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
  ArticleStatsSchema,
  PipelineRunSchema,
  ValidationReportSchema,
  BlogFormatSchema,
  FormatSuggestionSchema,
  PublicationResultSchema,
  PublishKitSchema,
  ReferenceItemSchema,
  ObsidianSettingsSchema,
  GeneralSettingsSchema,
  ProfileSettingsSchema,
  BrandPersonaSchema,
} from "./schemas";

function toSearchParams({ status = [], ...rest }: ArticleQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(rest)) {
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  for (const one of status) params.append("status", one);
  return params;
}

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
  } catch (err) {
    // 화면이 스스로 그만둔 요청은 연결 문제가 아니다.
    if (options.signal?.aborted) throw err;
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

/** 글자로 된 응답. 서버에 아직 내용이 없으면 null. */
async function requestText(path: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`);
  } catch {
    throw new NetworkError();
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessageOf(res));
  return res.status === 204 ? null : res.text();
}

export const api = {
  articles: {
    list: (query: ArticleQuery = {}, signal?: AbortSignal) =>
      request<ArticlePage>(`/articles?${toSearchParams(query)}`, { signal }, ArticleListSchema),
    stats: (signal?: AbortSignal) =>
      request<ArticleStats>("/articles/stats", { signal }, ArticleStatsSchema),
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
      request<{ path: string; name: string }>(`/articles/${id}/save-obsidian`, {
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
    recordPublication: (id: number, url: string) =>
      request<PublicationResult>(`/articles/${id}/publication`, {
        method: "PUT",
        body: JSON.stringify({ url }),
      }, PublicationResultSchema),
    clearPublication: (id: number) =>
      request<PublicationResult>(`/articles/${id}/publication`, { method: "DELETE" }, PublicationResultSchema),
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
    reject: (runId: number) =>
      request<{ status: string }>(`/pipeline/runs/${runId}/reject`, {
        method: "POST",
      }),
    getRun: (runId: number) => request<PipelineRun>(`/pipeline/runs/${runId}`, {}, PipelineRunSchema),
    getActiveRuns: () =>
      request<PipelineRun[]>("/pipeline/runs/active", {}, PipelineRunSchema.array()),
    getLog: (runId: number) => request<PipelineRunLog>(`/pipeline/runs/${runId}/log`),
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
