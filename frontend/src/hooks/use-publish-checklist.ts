import { useCallback, useState } from "react";
import { PUBLISH_CHECKLIST } from "../constants/publish-checklist";

const storageKey = (runId: number) => `gate2-checklist-${runId}`;

function restore(runId: number): Record<number, boolean> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(runId)) ?? "{}");
    return saved !== null && typeof saved === "object" ? { ...saved } : {};
  } catch {
    return {};
  }
}

/** 최종 검수 체크리스트. 검수 창을 닫았다 열어도 표시가 남도록 실행마다 저장한다. */
export function usePublishChecklist(runId: number) {
  const [checked, setChecked] = useState(() => restore(runId));

  const toggle = useCallback(
    (index: number) => {
      const next = { ...checked, [index]: !checked[index] };
      setChecked(next);
      try {
        localStorage.setItem(storageKey(runId), JSON.stringify(next));
      } catch {
        /* 저장 공간이 없으면 이번에만 기억한다 */
      }
    },
    [checked, runId],
  );

  const count = PUBLISH_CHECKLIST.filter((_, i) => checked[i]).length;
  return { checked, toggle, count, complete: count === PUBLISH_CHECKLIST.length };
}
