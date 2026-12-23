import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PIPELINE } from "../../../constants/ui";
import { makeEvent, makeServerRun, sseResponse } from "../../../test/run-fixtures";
import { isFollowing, requestRun, resumeListening } from "../run-stream";

vi.mock("../../../api/client", () => ({ api: { pipeline: { getRun: vi.fn() } } }));
import { api } from "../../../api/client";

const fetchMock = vi.fn();
const listener = { onEvent: vi.fn(), onReconnecting: vi.fn(), onSettled: vi.fn() };
const heard = () => listener.onEvent.mock.calls.map(([event]) => event.id);
const asked = () => fetchMock.mock.calls.map(([url]) => String(url).split("/pipeline")[1]);

const started = makeEvent({ id: 5, event_type: "stage_start", stage: "router", data: { run_id: 8 } });
const waiting = makeEvent({ id: 6, event_type: "gate_pending", stage: "gate_one", data: { run_id: 8 } });

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("연결이 끊기면", () => {
  it("받은 다음 이벤트부터 다시 듣는다", async () => {
    fetchMock.mockResolvedValueOnce(sseResponse([started])).mockResolvedValueOnce(sseResponse([waiting]));
    const following = requestRun(4, "/pipeline/start/stream", {}, listener);
    await vi.runAllTimersAsync();
    await following;
    expect(heard()).toEqual([5, 6]);
    expect(asked()).toEqual(["/start/stream", "/runs/8/events?after=5"]);
    expect(listener.onReconnecting.mock.calls.map(([on]) => on)).toEqual([false, true, false]);
    expect(isFollowing(4)).toBe(false);
  });

  it("서버가 꺼져 있는 동안 계속 다시 시도한다", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response("", { status: 502 }))
      .mockResolvedValueOnce(sseResponse([waiting]));
    const following = resumeListening(4, 8, 5, listener);
    await vi.runAllTimersAsync();
    await following;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(heard()).toEqual([6]);
  });

  it("신호 없이 매달린 연결을 스스로 끊는다", async () => {
    fetchMock.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("", "AbortError")));
        }),
    );
    fetchMock.mockResolvedValueOnce(sseResponse([waiting]));
    const following = resumeListening(4, 8, 5, listener);
    await vi.advanceTimersByTimeAsync(PIPELINE.STREAM_SILENCE_MS - 1);
    expect(listener.onReconnecting).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    await following;
    expect(heard()).toEqual([6]);
  });
});

it("듣는 사이에 이미 끝났으면 서버의 상태를 따른다", async () => {
  const run = makeServerRun({ id: 8, status: "interrupted" });
  fetchMock.mockResolvedValue(sseResponse([]));
  vi.mocked(api.pipeline.getRun).mockResolvedValue({ success: true, data: run });
  await resumeListening(4, 8, 5, listener);
  expect(listener.onSettled).toHaveBeenCalledWith(run);
});

it("서버가 거절하면 이유를 던지고 다시 시도하지 않는다", async () => {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ success: false, error: "이미 만들고 있는 글입니다" }), { status: 409 }),
  );
  await expect(requestRun(4, "/pipeline/start/stream", {}, listener)).rejects.toThrow(
    "이미 만들고 있는 글입니다",
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
