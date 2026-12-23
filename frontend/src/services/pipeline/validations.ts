import { api } from "../../api/client";
import { usePipelineStore } from "../../stores/pipeline-store";
import type { ValidationReport } from "../../types/pipeline";

/** 글 하나의 검증 결과를 읽은 상태. 아직 묻지 않았으면 상태 자체가 없다. */
export type ValidationState =
  | { status: "loading"; report: ValidationReport | null }
  /** report 가 null 이면 한 번도 검증하지 않은 글이다. */
  | { status: "ready"; report: ValidationReport | null }
  | { status: "failed"; report: ValidationReport | null; error: string };

/** 글의 가장 최근 검증 결과를 다시 읽는다. 읽는 동안에는 전에 읽은 결과를 그대로 보여 준다. */
export async function loadValidations(articleId: number): Promise<void> {
  const { setValidation, validations } = usePipelineStore.getState();
  const report = validations[articleId]?.report ?? null;
  const loading: ValidationState = { status: "loading", report };
  setValidation(articleId, loading);
  // 그 사이 같은 글을 다시 읽기 시작했으면 늦게 온 답은 버린다.
  const isLatest = () => usePipelineStore.getState().validations[articleId] === loading;
  try {
    const res = await api.articles.getValidations(articleId);
    if (!isLatest()) return;
    if (!res.success) throw new Error(res.error ?? "서버가 요청을 거부했습니다");
    setValidation(articleId, { status: "ready", report: res.data ?? null });
  } catch (err) {
    if (!isLatest()) return;
    const error = err instanceof Error ? err.message : "알 수 없는 오류";
    setValidation(articleId, { status: "failed", report, error });
  }
}
