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

/** 이보다 닮으면 제목을 바꾼 같은 섹션이다. */
const ALIKE = 0.4;

/** 이어진 두 글자를 센다. 조사가 붙어도 낱말이 같은 줄 안다. */
function pairsOf(text: string): Set<string> {
  const letters = text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return new Set(Array.from({ length: Math.max(letters.length - 1, 0) }, (_, i) => letters.slice(i, i + 2)));
}

function likeness(a: string, b: string): number {
  const [left, right] = [pairsOf(a), pairsOf(b)];
  if (left.size + right.size === 0) return 0;
  const shared = [...left].filter((pair) => right.has(pair)).length;
  return (2 * shared) / (left.size + right.size);
}

/** 제목이나 요점이 닮은 정도. 제목을 통째로 바꿔도 요점이 그대로면 같은 섹션이다. */
function closeness(a: OutlineSection, b: OutlineSection): number {
  return Math.max(likeness(keyOf(a), keyOf(b)), likeness(a.key_points.join(), b.key_points.join()));
}

/** 제목이 사라진 섹션과 새로 생긴 섹션을 많이 닮은 것부터 짝짓는다. */
function matchRenamed(
  gone: readonly OutlineSection[],
  fresh: readonly OutlineSection[],
): Map<OutlineSection, OutlineSection> {
  const pairs = fresh
    .flatMap((next) => gone.map((old) => ({ next, old, score: closeness(old, next) })))
    .filter(({ score }) => score >= ALIKE)
    .sort((a, b) => b.score - a.score);
  const matched = new Map<OutlineSection, OutlineSection>();
  const used = new Set<OutlineSection>();
  for (const { next, old } of pairs) {
    if (matched.has(next) || used.has(old)) continue;
    matched.set(next, old);
    used.add(old);
  }
  return matched;
}

/** 제목이 같은 섹션끼리 잇고, 남은 것은 닮은 것끼리 잇는다. */
export function compareOutlines(before: Outline, after: Outline): OutlineDiff {
  const previous = new Map(before.sections.map((section) => [keyOf(section), section]));
  const current = new Set(after.sections.map(keyOf));
  const isGone = (section: OutlineSection) => !current.has(keyOf(section));

  const matched = matchRenamed(
    before.sections.filter(isGone),
    after.sections.filter((section) => !previous.has(keyOf(section))),
  );
  const renamed = new Set(matched.values());
  const compared = after.sections.map((section): ComparedSection => {
    const same = previous.get(keyOf(section));
    if (same) return { section, change: bodyOf(same) === bodyOf(section) ? "same" : "edited" };
    return { section, change: matched.has(section) ? "renamed" : "added" };
  });

  return {
    before: before.sections.map((section): ComparedSection => {
      if (!isGone(section)) return { section, change: "same" };
      return { section, change: renamed.has(section) ? "renamed" : "removed" };
    }),
    after: compared,
  };
}
