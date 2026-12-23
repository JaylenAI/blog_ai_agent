import type { ApiResponse } from "../types/article";

/** 응답에서 값만 꺼낸다. 비어 있으면 읽지 못한 것으로 본다. */
export async function dataOf<T>(response: Promise<ApiResponse<T>>): Promise<T> {
  const { data, error } = await response;
  if (data == null) throw new Error(error ?? "서버가 빈 답을 보냈습니다");
  return data;
}
