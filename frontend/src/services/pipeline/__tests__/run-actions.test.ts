import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useArticleStore } from "../../../stores/article-store";
import { useNotificationStore } from "../../../stores/notification-store";
import { usePipelineStore } from "../../../stores/pipeline-store";
import { useToastStore } from "../../../stores/toast-store";
import {
  makeArticle,
  makeEvent,
  makeReport,
  openArticleWithEvents,
  resetRunStores,
  sseResponse as sse,
} from "../../../test/run-fixtures";
import { checklistKey } from "../../../constants/storage";
import { approveGate, cancelRun, retryRun, revalidate, reviseContent, startArticle } from "../run-actions";

vi.mock("../../../api/client", () => ({
  api: {
    pipeline: { cancel: vi.fn() },
    articles: { create: vi.fn(), get: vi.fn(), getContent: vi.fn(), getValidations: vi.fn() },
  },
}));
import { api } from "../../../api/client";

const fetchMock = vi.fn();
const run = (articleId: number) => usePipelineStore.getState().runs[articleId];
const toasts = () => useToastStore.getState().toasts.map((t) => [t.type, t.message]);

function refusal(status: number, error: string): Response {
  return new Response(JSON.stringify({ success: false, error }), { status });
}

const gatePending = (runId: number, stage = "gate_one") =>
  makeEvent({ event_type: "gate_pending", stage, message: "검수 대기", data: { run_id: runId } });

const started = (runId: number) =>
  makeEvent({ event_type: "stage_start", stage: "router", data: { run_id: runId } });

beforeEach(() => {
  vi.clearAllMocks();
  resetRunStores();
  useToastStore.setState({ toasts: [] });
  useNotificationStore.setState({ notifications: [] });
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(api.articles.get).mockResolvedValue({ success: false });
  vi.mocked(api.articles.getContent).mockResolvedValue("# 본문");
  vi.mocked(api.articles.getValidations).mockResolvedValue({ success: true, data: makeReport() });
});
afterEach(() => vi.unstubAllGlobals());

describe("startArticle", () => {
  const options = { topic: "주제", autoGateOne: false, formatId: "concept", length: "long" as const };

  it("글을 만들어 열고, 검수 대기가 오면 검수 창을 저절로 연다", async () => {
    vi.mocked(api.articles.create).mockResolvedValue({
      success: true,
      data: makeArticle({ id: 4, title: "새 글" }),
    });
    fetchMock.mockResolvedValue(
      sse([makeEvent({ event_type: "stage_start", stage: "gate_one", data: { run_id: 8 } }), gatePending(8)]),
    );

    await startArticle(options);

    expect(useArticleStore.getState().activeArticle?.id).toBe(4);
    expect(useArticleStore.getState().gateModal).toEqual({ gate: "gate_one", runId: 8, articleId: 4 });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      article_id: 4,
      auto_gate_one: false,
      format_id: "concept",
      length: "long",
    });
  });

  it("글을 만들지 못하면 서버가 말한 이유를 던진다", async () => {
    vi.mocked(api.articles.create).mockResolvedValue({ success: false, error: "주제가 비었습니다" });
    await expect(startArticle(options)).rejects.toThrow("주제가 비었습니다");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("다른 글을 보고 있을 때", () => {
  it("검수 창을 띄우지 않고 알림으로 알린다", async () => {
    openArticleWithEvents([gatePending(8)], makeArticle({ id: 4, title: "뒤에서 도는 글" }));
    useArticleStore.setState({ activeArticle: makeArticle({ id: 5 }), articleContent: "# 5번 글" });
    fetchMock.mockResolvedValue(sse([gatePending(8, "gate_two")]));

    await approveGate(4, 8);

    const state = useArticleStore.getState();
    expect(state.gateModal).toBeNull();
    expect(state.articleContent).toBe("# 5번 글");
    expect(toasts()).toEqual([["info", "「뒤에서 도는 글」 최종 검수를 기다립니다"]]);
    expect(useNotificationStore.getState().notifications[0]).toMatchObject({ articleId: 4, runId: 8 });
    expect(run(5)).toBeUndefined();
  });
});

describe("서버가 거절하면", () => {
  it("검수 대기 상태를 되돌리고 이유를 보여준다", async () => {
    openArticleWithEvents([gatePending(8)], makeArticle({ id: 4 }));
    fetchMock.mockResolvedValue(refusal(400, "승인할 수 없는 상태입니다"));
    await approveGate(4, 8);
    expect(run(4)).toMatchObject({ status: "paused", stage: "gate_one", runId: 8 });
    expect(toasts()).toEqual([["error", "승인할 수 없는 상태입니다"]]);
  });

  it("이미 도는 중이면 오류가 아니라 안내로 알린다", async () => {
    fetchMock.mockResolvedValue(refusal(409, "이미 실행 중입니다"));
    await retryRun(4, 8);
    expect(toasts()).toEqual([["info", "이미 실행 중입니다"]]);
  });
});

describe("cancelRun", () => {
  it("성공했을 때만 취소로 바꾼다", async () => {
    openArticleWithEvents([started(8)], makeArticle({ id: 4 }));
    vi.mocked(api.pipeline.cancel).mockResolvedValueOnce({ success: false, error: "이미 끝났습니다" });
    expect(await cancelRun(4, 8)).toBe(false);
    expect(run(4)?.status).toBe("running");
    expect(toasts()).toEqual([["error", "취소 실패: 이미 끝났습니다"]]);

    vi.mocked(api.pipeline.cancel).mockResolvedValueOnce({ success: true });
    expect(await cancelRun(4, 8)).toBe(true);
    expect(run(4)?.status).toBe("cancelled");
  });

  it("그새 새 실행이 시작됐으면 그 실행을 취소로 바꾸지 않는다", async () => {
    openArticleWithEvents([started(9)], makeArticle({ id: 4 }));
    vi.mocked(api.pipeline.cancel).mockResolvedValueOnce({ success: true });
    expect(await cancelRun(4, 8)).toBe(true);
    expect(run(4)).toMatchObject({ runId: 9, status: "running" });
  });
});

describe("reviseContent", () => {
  const saved = () => JSON.parse(localStorage.getItem(checklistKey(8)) ?? "null");

  beforeEach(() => {
    openArticleWithEvents([gatePending(8, "gate_two")], makeArticle({ id: 4 }));
    localStorage.setItem(checklistKey(8), JSON.stringify(["read"]));
  });

  it("요청과 섹션을 보내고 앞서 확인한 표시를 비운다", async () => {
    fetchMock.mockResolvedValue(sse([gatePending(8, "gate_two")]));
    await reviseContent(4, 8, "예시를 더 넣어 주세요", [2, 4]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toContain("/pipeline/runs/8/reject-and-revise/stream");
    expect(JSON.parse(String(init?.body))).toEqual({
      feedback: "예시를 더 넣어 주세요",
      sections: [2, 4],
    });
    expect(run(4)).toMatchObject({ status: "paused", stage: "gate_two" });
    expect(saved()).toEqual([]);
  });

  it("서버가 거절하면 검수 대기와 확인한 표시를 되돌린다", async () => {
    fetchMock.mockResolvedValue(refusal(422, "없는 섹션입니다"));
    await reviseContent(4, 8, "예시를 더 넣어 주세요", [99]);
    expect(run(4)).toMatchObject({ status: "paused", stage: "gate_two" });
    expect(saved()).toEqual(["read"]);
    expect(toasts()).toEqual([["error", "없는 섹션입니다"]]);
  });
});

describe("revalidate", () => {
  it("끝나면 이전 상태로 돌아오고 발행 완료로 바뀌지 않는다", async () => {
    openArticleWithEvents([gatePending(8, "gate_two")], makeArticle({ id: 4 }));
    fetchMock.mockResolvedValue(
      sse([
        makeEvent({ event_type: "stage_start", stage: "validator", data: { run_id: 9 } }),
        makeEvent({ event_type: "pipeline_complete", stage: "validator", data: { run_id: 9 } }),
      ]),
    );
    await revalidate(4);
    expect(run(4)).toMatchObject({ status: "paused", stage: "gate_two", runId: 8 });
    expect(toasts()).toEqual([["success", "재검증 완료"]]);
  });

  it("검증이 실패하면 이유를 알린다", async () => {
    fetchMock.mockResolvedValue(
      sse([makeEvent({ event_type: "stage_error", stage: "validator", message: "본문이 없습니다" })]),
    );
    await revalidate(4);
    expect(toasts()).toEqual([["error", "재검증을 마치지 못했습니다: 본문이 없습니다"]]);
  });
});

describe("검증 결과", () => {
  const validated = makeEvent({ event_type: "stage_complete", stage: "validator" });
  const resultOf = (articleId: number) => usePipelineStore.getState().validations[articleId];

  it("검증 단계가 끝나면 그 글의 결과를 읽어 둔다", async () => {
    fetchMock.mockResolvedValue(sse([validated, gatePending(4, "gate_two")]));
    await approveGate(7, 4);
    await vi.waitFor(() => expect(resultOf(7)).toMatchObject({ status: "ready" }));
    expect(api.articles.getValidations).toHaveBeenCalledWith(7);
    expect(resultOf(8)).toBeUndefined();
  });

  it("재검증이 끝나면 새 결과를 읽는다", async () => {
    fetchMock.mockResolvedValue(
      sse([validated, makeEvent({ event_type: "pipeline_complete", stage: "validator" })]),
    );
    await revalidate(7);
    await vi.waitFor(() => expect(resultOf(7)).toMatchObject({ status: "ready" }));
  });
});
