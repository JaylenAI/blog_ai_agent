import { api } from "../../api/client";
import { usePipelineStore } from "../../stores/pipeline-store";

/** 실행 하나의 검증 결과를 읽어 화면에 올린다. */
export async function loadValidations(runId: number): Promise<void> {
  const res = await api.pipeline.getValidations(runId);
  if (res.success && res.data) {
    usePipelineStore.getState().setValidations(res.data.validations, res.data.summary);
  }
}
