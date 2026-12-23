import { useCallback, useState } from "react";
import { PUBLISH_CHECKLIST } from "../constants/publish-checklist";
import { checklistKey } from "../constants/storage";
import { readSaved, save } from "../services/saved";

function restore(runId: number): Record<number, boolean> {
  const saved = readSaved(checklistKey(runId));
  return saved !== null && typeof saved === "object" ? { ...saved } : {};
}

/** 최종 검수 체크리스트. 검수 창을 닫았다 열어도 표시가 남도록 실행마다 저장한다. */
export function usePublishChecklist(runId: number) {
  const [checked, setChecked] = useState(() => restore(runId));

  const toggle = useCallback(
    (index: number) => {
      const next = { ...checked, [index]: !checked[index] };
      setChecked(next);
      save(checklistKey(runId), next);
    },
    [checked, runId],
  );

  const count = PUBLISH_CHECKLIST.filter((_, i) => checked[i]).length;
  return { checked, toggle, count, complete: count === PUBLISH_CHECKLIST.length };
}
