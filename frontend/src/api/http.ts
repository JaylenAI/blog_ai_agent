export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

/** 실패 응답에서 서버가 말한 이유를 꺼낸다. 이유가 없는 답은 서버까지 가지 못하고 중간에서 온 것이다. */
export async function errorMessageOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string" && body.error) return body.error;
  } catch {
    /* JSON 이 아닌 응답 */
  }
  return `서버에 연결하지 못했습니다 (HTTP ${response.status})`;
}
