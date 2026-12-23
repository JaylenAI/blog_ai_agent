import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useRestorePipeline } from "../use-restore-pipeline";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { makeArticle, makeServerRun, resetRunStores } from "../../test/run-fixtures";

vi.mock("../../api/client", () => ({
  api: {
    pipeline: {
      getActiveRun: vi.fn(),
    },
    articles: {
      get: vi.fn(),
    },
  },
}));

import { api } from "../../api/client";
const mockGetActiveRun = vi.mocked(api.pipeline.getActiveRun);
const mockGetArticle = vi.mocked(api.articles.get);

describe("useRestorePipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRunStores();
  });

  it("does nothing when no active run", async () => {
    mockGetActiveRun.mockResolvedValueOnce({
      success: true,
      data: null,
    });

    renderHook(() => useRestorePipeline());

    await waitFor(() => {
      expect(mockGetActiveRun).toHaveBeenCalledOnce();
    });
    expect(mockGetArticle).not.toHaveBeenCalled();
  });

  it("restores running pipeline state", async () => {
    mockGetActiveRun.mockResolvedValueOnce({
      success: true,
      data: makeServerRun({ id: 5, article_id: 3, current_stage: "researcher", status: "running" }),
    });
    mockGetArticle.mockResolvedValueOnce({
      success: true,
      data: makeArticle({ id: 3, slug: "test", topic: "test", title: "Test", status: "draft" }),
    });

    renderHook(() => useRestorePipeline());

    await waitFor(() => {
      expect(usePipelineStore.getState().runs[3]).toMatchObject({
        runId: 5,
        stage: "researcher",
        status: "running",
      });
    });
  });

  it("opens gate modal for paused gate_one run", async () => {
    mockGetActiveRun.mockResolvedValueOnce({
      success: true,
      data: makeServerRun({ id: 10, article_id: 2, current_stage: "gate_one", status: "paused" }),
    });
    mockGetArticle.mockResolvedValueOnce({
      success: true,
      data: makeArticle({ id: 2, slug: "s", topic: "t", title: "T", status: "draft" }),
    });

    renderHook(() => useRestorePipeline());

    await waitFor(() => {
      expect(useArticleStore.getState().gateModal).toEqual({
        gate: "gate_one",
        runId: 10,
        articleId: 2,
      });
    });
  });

  it("opens gate modal for paused gate_two run", async () => {
    mockGetActiveRun.mockResolvedValueOnce({
      success: true,
      data: makeServerRun({ id: 11, article_id: 4, current_stage: "gate_two", status: "paused" }),
    });
    mockGetArticle.mockResolvedValueOnce({ success: true, data: makeArticle({ id: 4 }) });

    renderHook(() => useRestorePipeline());

    await waitFor(() => {
      expect(useArticleStore.getState().gateModal?.gate).toBe("gate_two");
    });
    expect(useArticleStore.getState().activeArticle?.id).toBe(4);
  });

  it("handles restore failure gracefully", async () => {
    mockGetActiveRun.mockRejectedValueOnce(new Error("network"));

    renderHook(() => useRestorePipeline());

    await waitFor(() => {
      expect(mockGetActiveRun).toHaveBeenCalledOnce();
    });
  });
});
