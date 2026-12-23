/** 브라우저에 남겨 두는 값의 이름. */
export const STORAGE_KEYS = {
  theme: "blog-agent:theme",
  docked: "blog-agent:docked",
} as const;

export const checklistKey = (runId: number) => `gate2-checklist-${runId}`;
