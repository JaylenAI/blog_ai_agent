import type { PipelineEvent } from "../../types/pipeline";
import { ApiError, NetworkError } from "../../api/errors";
import { API_BASE_URL, errorMessageOf } from "../../api/http";

/** 글마다 연결 하나. 같은 글을 다시 시작하면 이전 연결을 끊는다. */
const connections = new Map<number, AbortController>();

export function closeRunStream(articleId: number): void {
  connections.get(articleId)?.abort();
  connections.delete(articleId);
}

async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<PipelineEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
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

/** POST 로 실행을 요청하고 돌아오는 이벤트를 끝까지 전달한다. 끊긴 연결은 조용히 끝난다. */
export async function openRunStream(
  articleId: number,
  path: string,
  body: unknown,
  onEvent: (event: PipelineEvent) => void,
): Promise<void> {
  closeRunStream(articleId);
  const controller = new AbortController();
  connections.set(articleId, controller);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new ApiError(response.status, await errorMessageOf(response));
    }
    if (!response.body) throw new NetworkError("서버가 진행 상황을 보내지 않았습니다");
    for await (const event of readEvents(response.body)) onEvent(event);
  } catch (err) {
    if (controller.signal.aborted) return;
    if (err instanceof TypeError) throw new NetworkError();
    throw err;
  } finally {
    if (connections.get(articleId) === controller) connections.delete(articleId);
  }
}
