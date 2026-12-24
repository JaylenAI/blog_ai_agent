import { useCallback, useState } from "react";
import { checklistKey } from "../constants/storage";
import { readSaved, save } from "../services/saved";
import type { PipelineGuide } from "../types/pipeline";
import type { Loaded } from "./use-loaded";
import { usePipelineGuide } from "./use-pipeline-guide";

export interface PublishChecklistState {
  /** 확인할 항목은 서버가 정한다. */
  guide: Loaded<PipelineGuide>;
  checked: readonly string[];
  toggle: (id: string) => void;
  count: number;
  total: number;
  /** 항목을 읽지 못했으면 다 확인한 것이 아니다. */
  complete: boolean;
}

function restore(runId: number): readonly string[] {
  const saved = readSaved(checklistKey(runId));
  return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
}

/** 최종 검수에서 사람이 확인한 항목. 검수 창을 닫았다 열어도 표시가 남도록 실행마다 저장한다. */
export function usePublishChecklist(runId: number): PublishChecklistState {
  const guide = usePipelineGuide();
  const [checked, setChecked] = useState(() => restore(runId));

  const toggle = useCallback(
    (id: string) => {
      const next = checked.includes(id) ? checked.filter((each) => each !== id) : [...checked, id];
      setChecked(next);
      save(checklistKey(runId), next);
    },
    [checked, runId],
  );

  const items = guide.data?.publish_checklist;
  const total = items?.length ?? 0;
  const count = items?.filter(({ id }) => checked.includes(id)).length ?? 0;
  return { guide, checked, toggle, count, total, complete: items !== undefined && count === total };
}
