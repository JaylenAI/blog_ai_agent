export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

/** 실패 응답에서 서버가 말한 이유를 꺼낸다. 없으면 상태 코드로 대신한다. */
export async function errorMessageOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown; detail?: unknown };
    if (typeof body.error === "string" && body.error) return body.error;
    if (typeof body.detail === "string" && body.detail) return body.detail;
  } catch {
    /* JSON 이 아닌 응답 */
  }
  return `HTTP ${response.status}`;
}
