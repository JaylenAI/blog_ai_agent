import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useRestorePipeline } from "../use-restore-pipeline";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import {
  makeArticle,
  makeEvent,
  makeServerRun,
  resetRunStores,
  sseResponse,
} from "../../test/run-fixtures";
import type { PipelineEvent, PipelineRun } from "../../types/pipeline";

vi.mock("../../api/client", () => ({
  api: {
    pipeline: { getActiveRuns: vi.fn(), getLog: vi.fn(), listRuns: vi.fn(), getRun: vi.fn() },
    articles: { get: vi.fn(), getContent: vi.fn(), getValidations: vi.fn() },
  },
}));
import { api } from "../../api/client";

const fetchMock = vi.fn();
const runs = () => usePipelineStore.getState().runs;

function serverHas(active: PipelineRun[], events: PipelineEvent[] = [], past: PipelineRun[] = []) {
  vi.mocked(api.pipeline.getActiveRuns).mockResolvedValue({ success: true, data: active });
  vi.mocked(api.pipeline.listRuns).mockResolvedValue({ success: true, data: past });
  vi.mocked(api.pipeline.getLog).mockImplementation(async (id) => {
    const run = [...active, ...past].find((r) => r.id === id);
    return run ? { success: true, data: { run, events } } : { success: false };
  });
  vi.mocked(api.articles.get).mockImplementation(async (id) => ({
    success: true,
    data: makeArticle({ id }),
  }));
}

describe("useRestorePipeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRunStores();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("도는 실행이 없으면 글을 열지 않는다", async () => {
    serverHas([]);
    renderHook(() => useRestorePipeline());
    await waitFor(() => expect(api.pipeline.getActiveRuns).toHaveBeenCalledOnce());
    expect(useArticleStore.getState().activeArticle).toBeNull();
  });

  it("도는 실행은 지난 진행을 되살리고 그다음부터 이어 듣는다", async () => {
    const started = makeEvent({ id: 7, event_type: "stage_start", stage: "researcher", data: { run_id: 5 } });
    const waiting = makeEvent({ id: 8, event_type: "gate_pending", stage: "gate_one", data: { run_id: 5 } });
    serverHas([makeServerRun({ id: 5, article_id: 3, current_stage: "researcher" })], [started]);
    fetchMock.mockResolvedValue(sseResponse([waiting]));

    renderHook(() => useRestorePipeline());

    await waitFor(() => expect(runs()[3]).toMatchObject({ runId: 5, status: "paused" }));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/pipeline/runs/5/events?after=7");
    expect(runs()[3]?.events.map((e) => e.id)).toEqual([7, 8]);
  });

  it.each(["gate_one", "gate_two"] as const)("%s 검수를 기다리면 검수 창을 연다", async (gate) => {
    serverHas([makeServerRun({ id: 10, article_id: 2, current_stage: gate, status: "paused" })]);
    renderHook(() => useRestorePipeline());
    await waitFor(() =>
      expect(useArticleStore.getState().gateModal).toEqual({ gate, runId: 10, articleId: 2 }),
    );
    expect(useArticleStore.getState().activeArticle?.id).toBe(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("글을 열면 그 글의 멈춘 실행을 되살린다", async () => {
    const check = makeServerRun({ id: 12, article_id: 6, kind: "validation", status: "completed" });
    const stopped = makeServerRun({ id: 11, article_id: 6, status: "interrupted" });
    serverHas([], [], [check, stopped]);
    renderHook(() => useRestorePipeline());
    useArticleStore.setState({ activeArticle: makeArticle({ id: 6 }) });
    await waitFor(() => expect(runs()[6]).toMatchObject({ runId: 11, status: "interrupted" }));
  });

  it("서버가 답하지 않아도 화면은 멈추지 않는다", async () => {
    vi.mocked(api.pipeline.getActiveRuns).mockRejectedValueOnce(new Error("network"));
    renderHook(() => useRestorePipeline());
    await waitFor(() => expect(api.pipeline.getActiveRuns).toHaveBeenCalledOnce());
    expect(runs()).toEqual({});
  });
});
