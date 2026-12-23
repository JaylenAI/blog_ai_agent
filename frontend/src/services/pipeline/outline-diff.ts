import type { Outline, OutlineSection } from "./run-state";

export type OutlineChange = "same" | "added" | "renamed" | "edited" | "removed";

export interface ComparedSection {
  readonly section: OutlineSection;
  readonly change: OutlineChange;
}

export interface OutlineDiff {
  readonly before: readonly ComparedSection[];
  readonly after: readonly ComparedSection[];
}

const keyOf = ({ heading }: OutlineSection) => heading.replace(/\s+/g, " ").trim();
const bodyOf = ({ key_points, estimated_words, images }: OutlineSection) =>
  JSON.stringify([key_points, estimated_words, images?.map(({ type }) => type)]);

/** 제목이 같은 섹션끼리 잇는다. 이어지지 않은 것이 같은 자리에 있으면 제목만 바뀐 것으로 본다. */
export function compareOutlines(before: Outline, after: Outline): OutlineDiff {
  const previous = new Map(before.sections.map((section) => [keyOf(section), section]));
  const current = new Set(after.sections.map(keyOf));
  const isGone = (section: OutlineSection) => !current.has(keyOf(section));

  const renamed = new Set<OutlineSection>();
  const compared = after.sections.map((section, i): ComparedSection => {
    const same = previous.get(keyOf(section));
    if (same) return { section, change: bodyOf(same) === bodyOf(section) ? "same" : "edited" };
    const replaced = before.sections[i];
    if (!replaced || !isGone(replaced)) return { section, change: "added" };
    renamed.add(replaced);
    return { section, change: "renamed" };
  });

  return {
    before: before.sections.map((section): ComparedSection => {
      if (!isGone(section)) return { section, change: "same" };
      return { section, change: renamed.has(section) ? "renamed" : "removed" };
    }),
    after: compared,
  };
}
