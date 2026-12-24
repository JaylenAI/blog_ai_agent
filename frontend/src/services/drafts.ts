import { draftKey } from "../constants/storage";
import { forget, readSaved, save } from "./saved";

/** 고치고 아직 저장하지 않은 본문. 창을 닫거나 새로 고쳐도 남는다. */
export interface KeptDraft {
  text: string;
  /** 고치기 시작한 본문. 그 뒤에 본문이 바뀌었는지 안다. */
  base: string;
  at: string;
}

export function keepDraft(articleId: number, draft: KeptDraft): void {
  save(draftKey(articleId), draft);
}

export function keptDraft(articleId: number): KeptDraft | null {
  const saved = readSaved(draftKey(articleId)) as Partial<KeptDraft> | null;
  const { text, base, at } = saved ?? {};
  if (typeof text !== "string" || typeof base !== "string" || typeof at !== "string") return null;
  return { text, base, at };
}

export function forgetDraft(articleId: number): void {
  forget(draftKey(articleId));
}
