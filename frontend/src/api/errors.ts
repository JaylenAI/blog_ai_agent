export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }
}

export class NetworkError extends Error {
  constructor(message = "네트워크 연결을 확인해주세요") {
    super(message);
    this.name = "NetworkError";
  }
}

/** 화면에 보여 줄 실패 이유. */
export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : "알 수 없는 오류";
}
