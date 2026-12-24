import { api } from "../../api/client";
import { ApiError, NetworkError } from "../../api/errors";
import { API_BASE_URL, errorMessageOf } from "../../api/http";
import { PIPELINE } from "../../constants/ui";
import type { EventType, PipelineEvent, PipelineRun } from "../../types/pipeline";
import { runIdOf } from "./run-state";

/** 이 이벤트 뒤에는 사람이 무언가 하기 전까지 아무것도 오지 않는다. */
const STOPPING: ReadonlySet<EventType> = new Set<EventType>([
  "gate_pending",
  "pipeline_complete",
  "stage_error",
  "pipeline_error",
  "pipeline_cancelled",
  "pipeline_interrupted",
]);

export interface RunListener {
  onEvent: (event: PipelineEvent) => void;
  /** 연결이 끊겨 다시 잇는 동안 true */
  onReconnecting: (reconnecting: boolean) => void;
  /** 멈췄다는 이벤트를 받지 못했는데 서버에서는 이미 멈춘 실행 */
  onSettled: (run: PipelineRun) => void;
}

/** 어디까지 받았는지. 다시 이을 때 이 다음부터 받는다. */
interface Cursor {
  runId: number | null;
  after: number;
}

/** 글마다 연결 하나. 같은 글을 다시 시작하면 이전 연결을 끊는다. */
const connections = new Map<number, AbortController>();

function closeRunStream(articleId: number): void {
  connections.get(articleId)?.abort();
  connections.delete(articleId);
}

export function isFollowing(articleId: number): boolean {
  return connections.has(articleId);
}

/**
 * 서버의 신호가 한동안 없으면 스스로 끊는 연결.
 * 프록시가 죽은 연결을 붙들고 있거나 절전에서 깨어나면 요청도 읽기도 끝나지 않는다.
 */
class Connection {
  private readonly controller = new AbortController();
  private timer: ReturnType<typeof setTimeout>;

  constructor(private readonly owner: AbortSignal) {
    this.timer = setTimeout(this.close, PIPELINE.STREAM_SILENCE_MS);
    owner.addEventListener("abort", this.close);
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  /** 서버가 살아 있다는 신호를 받았다. */
  heard(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.close, PIPELINE.STREAM_SILENCE_MS);
  }

  readonly close = (): void => {
    clearTimeout(this.timer);
    this.owner.removeEventListener("abort", this.close);
    this.controller.abort();
  };
}

async function* readEvents(
  body: ReadableStream<Uint8Array>,
  onSignal: () => void,
): AsyncGenerator<PipelineEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    onSignal();
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const json = line.slice("data:".length).trim();
      if (!json) continue;
      try {
        yield JSON.parse(json) as PipelineEvent;
      } catch (err) {
        if (import.meta.env.DEV) console.warn("[SSE] 읽을 수 없는 이벤트:", json, err);
      }
    }
  }
}

async function open(path: string, init: RequestInit): Promise<ReadableStream<Uint8Array>> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) throw new ApiError(response.status, await errorMessageOf(response));
  if (!response.body) throw new NetworkError("서버가 진행 상황을 보내지 않았습니다");
  return response.body;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done);
  });
}

async function follow(
  articleId: number,
  first: { path: string; init: RequestInit },
  cursor: Cursor,
  listener: RunListener,
): Promise<void> {
  closeRunStream(articleId);
  const controller = new AbortController();
  const { signal } = controller;
  connections.set(articleId, controller);

  let { path, init } = first;
  let attempt = 0;
  try {
    for (;;) {
      let received = 0;
      const connection = new Connection(signal);
      try {
        const body = await open(path, { ...init, signal: connection.signal });
        listener.onReconnecting(false);
        for await (const event of readEvents(body, () => connection.heard())) {
          received += 1;
          attempt = 0;
          cursor.after = event.id ?? cursor.after;
          cursor.runId = runIdOf(event) ?? cursor.runId;
          listener.onEvent(event);
          if (STOPPING.has(event.event_type)) return;
        }
        if (received === 0 && cursor.runId !== null) {
          const { data: run } = await api.pipeline.getRun(cursor.runId);
          if (run && run.status !== "pending" && run.status !== "running") {
            listener.onSettled(run);
            return;
          }
        }
      } catch (err) {
        if (signal.aborted) return;
        if (err instanceof ApiError && !err.isServerError) throw err;
        if (cursor.runId === null) throw err instanceof ApiError ? err : new NetworkError();
      } finally {
        connection.close();
      }
      if (signal.aborted) return;
      if (cursor.runId === null) throw new NetworkError("서버가 진행 상황을 보내지 않았습니다");

      listener.onReconnecting(true);
      const delays = PIPELINE.RECONNECT_DELAYS_MS;
      await wait(delays[Math.min(attempt, delays.length - 1)] ?? 0, signal);
      if (signal.aborted) return;
      attempt += 1;
      path = `/pipeline/runs/${cursor.runId}/events?after=${cursor.after}`;
      init = {};
    }
  } finally {
    if (connections.get(articleId) === controller) connections.delete(articleId);
  }
}

/** 실행을 요청하고 멈출 때까지 이벤트를 전달한다. 도중에 끊기면 받은 다음부터 다시 잇는다. */
export function requestRun(
  articleId: number,
  path: string,
  body: unknown,
  listener: RunListener,
): Promise<void> {
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  return follow(articleId, { path, init }, { runId: null, after: 0 }, listener);
}

/** 이미 도는 실행을 after 다음 이벤트부터 이어 듣는다. */
export function resumeListening(
  articleId: number,
  runId: number,
  after: number,
  listener: RunListener,
): Promise<void> {
  const path = `/pipeline/runs/${runId}/events?after=${after}`;
  return follow(articleId, { path, init: {} }, { runId, after }, listener);
}
