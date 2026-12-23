/** 브라우저에 남겨 두는 값의 이름. */
export const STORAGE_KEYS = {
  theme: "blog-agent:theme",
  docked: "blog-agent:docked",
  pageSize: "blog-agent:page-size",
} as const;

export const checklistKey = (runId: number) => `gate2-checklist-${runId}`;
export const draftKey = (articleId: number) => `blog-agent:draft:${articleId}`;
