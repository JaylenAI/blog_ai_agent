import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { waitFor } from "@testing-library/react";
import { announceStoppedRuns, openWaitingGate, restoreActiveRuns, restoreArticleRun } from "../restore";
import { useArticleStore } from "../../../stores/article-store";
import { useNotificationStore } from "../../../stores/notification-store";
import { usePipelineStore } from "../../../stores/pipeline-store";
import {
  makeArticle,
  makeEvent,
  makeRunItem,
  makeServerRun,
  resetRunStores,
  runPageOf,
  sseResponse,
} from "../../../test/run-fixtures";
import type { PipelineEvent, PipelineRun } from "../../../types/pipeline";

vi.mock("../../../api/client", () => ({
  api: {
    pipeline: { getActiveRuns: vi.fn(), getLog: vi.fn(), listRuns: vi.fn(), getRun: vi.fn() },
    articles: { get: vi.fn(), getContent: vi.fn(), getValidations: vi.fn() },
  },
}));
import { api } from "../../../api/client";

const fetchMock = vi.fn();
const runs = () => usePipelineStore.getState().runs;

function serverHas(active: PipelineRun[], events: PipelineEvent[] = [], past: PipelineRun[] = []) {
  vi.mocked(api.pipeline.getActiveRuns).mockResolvedValue({ success: true, data: active });
  const last = past.slice(0, 1).map((run) => makeRunItem(run));
  vi.mocked(api.pipeline.listRuns).mockResolvedValue(runPageOf(last));
  vi.mocked(api.pipeline.getLog).mockImplementation(async (id) => {
    const run = [...active, ...past].find((r) => r.id === id);
    return run ? { success: true, data: { run, events } } : { success: false };
  });
  vi.mocked(api.articles.get).mockImplementation(async (id) => ({
    success: true,
    data: makeArticle({ id }),
  }));
}

describe("restore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRunStores();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("되살린 실행을 돌려주되 글을 대신 열지는 않는다", async () => {
    serverHas([makeServerRun({ id: 10, article_id: 2, current_stage: "gate_one", status: "paused" })]);
    expect((await restoreActiveRuns()).map((run) => run.id)).toEqual([10]);
    expect(runs()[2]).toMatchObject({ runId: 10, status: "paused" });
    expect(useArticleStore.getState().activeArticle).toBeNull();
  });

  it("도는 실행은 지난 진행을 되살리고 그다음부터 이어 듣는다", async () => {
    const started = makeEvent({ id: 7, event_type: "stage_start", stage: "researcher", data: { run_id: 5 } });
    const waiting = makeEvent({ id: 8, event_type: "gate_pending", stage: "gate_one", data: { run_id: 5 } });
    serverHas([makeServerRun({ id: 5, article_id: 3, current_stage: "researcher" })], [started]);
    fetchMock.mockResolvedValue(sseResponse([waiting]));

    await restoreActiveRuns();

    await waitFor(() => expect(runs()[3]).toMatchObject({ runId: 5, status: "paused" }));
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/pipeline/runs/5/events?after=7");
    expect(runs()[3]?.events.map((e) => e.id)).toEqual([7, 8]);
  });

  it("이어서 할 수 있는 멈춘 글만 알림함에 올린다", async () => {
    const stopped = { status: "interrupted", error_message: "서버가 꺼져 멈췄습니다" } as const;
    vi.mocked(api.pipeline.listRuns).mockResolvedValue(
      runPageOf([
        makeRunItem({ ...stopped, id: 9, article_id: 4, article_title: "멈춘 글", resumable: true }),
        makeRunItem({ ...stopped, id: 8, article_id: 4, resumable: false }),
      ]),
    );
    useNotificationStore.setState({ notifications: [] });
    expect(await announceStoppedRuns()).toBe(1);
    expect(useNotificationStore.getState().notifications).toMatchObject([
      { articleId: 4, runId: 9, message: "멈춘 글 — 서버가 꺼져 멈췄습니다" },
    ]);
  });

  it("같은 실행을 두 곳에서 되살려도 한 번만 읽고 한 번만 듣는다", async () => {
    const run = makeServerRun({ id: 5, article_id: 3, current_stage: "researcher" });
    serverHas([run], [], [run]);
    fetchMock.mockResolvedValue(sseResponse([]));
    await Promise.all([restoreActiveRuns(), restoreArticleRun(3)]);
    expect(api.pipeline.getLog).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each(["gate_one", "gate_two"] as const)("%s 검수를 기다리면 검수 창을 연다", async (gate) => {
    serverHas([makeServerRun({ id: 10, article_id: 2, current_stage: gate, status: "paused" })]);
    await restoreActiveRuns();
    openWaitingGate(2);
    expect(useArticleStore.getState().gateModal).toEqual({ gate, runId: 10, articleId: 2 });
  });

  it("검수를 기다리지 않으면 창을 열지 않는다", async () => {
    serverHas([], [], [makeServerRun({ id: 11, article_id: 6, status: "interrupted" })]);
    await restoreArticleRun(6);
    openWaitingGate(6);
    expect(useArticleStore.getState().gateModal).toBeNull();
  });

  it("글의 마지막 생성 실행만 물어 되살린다", async () => {
    serverHas([], [], [makeServerRun({ id: 11, article_id: 6, status: "interrupted" })]);
    await restoreArticleRun(6);
    expect(api.pipeline.listRuns).toHaveBeenCalledWith({ article_id: 6, kind: "article", limit: 1 });
    expect(runs()[6]).toMatchObject({ runId: 11, status: "interrupted" });
  });
});
