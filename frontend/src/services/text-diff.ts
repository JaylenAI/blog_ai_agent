import { DIFF } from "../constants/ui";

type Kind = "same" | "removed" | "added";

interface Part {
  readonly kind: Kind;
  readonly text: string;
}

/** 견준 본문의 한 줄. 고친 줄이면 parts 에 어느 낱말이 달라졌는지 있다. */
export interface DiffLine extends Part {
  readonly parts?: readonly Part[];
}

/** 이어진 같은 줄. 몇 줄인지만 보여 준다. */
interface SkippedLines {
  readonly kind: "skipped";
  readonly count: number;
}

export interface TextDiff {
  readonly rows: readonly (DiffLine | SkippedLines)[];
  /** 달라진 자리의 수. 이어진 줄은 한 곳으로 센다. */
  readonly changes: number;
  readonly removed: number;
  readonly added: number;
}

const mark = (texts: readonly string[], kind: Kind): Part[] => texts.map((text) => ({ kind, text }));

/** 두 줄기에서 순서를 지키며 가장 많이 겹치는 것을 찾는다. */
function align(before: readonly string[], after: readonly string[]): Part[] {
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end++;
  }
  const old = before.slice(start, before.length - end);
  const next = after.slice(start, after.length - end);
  return [
    ...mark(before.slice(0, start), "same"),
    ...alignMiddle(old, next),
    ...mark(before.slice(before.length - end), "same"),
  ];
}

function alignMiddle(old: readonly string[], next: readonly string[]): Part[] {
  const width = next.length + 1;
  // 너무 길면 견주지 않고 통째로 바뀐 것으로 본다.
  if (old.length * next.length > DIFF.MAX_CELLS) {
    return [...mark(old, "removed"), ...mark(next, "added")];
  }
  // lengths[i][j] 는 old 의 i 번째부터와 next 의 j 번째부터가 겹치는 수.
  const lengths = new Uint16Array((old.length + 1) * width);
  const at = (i: number, j: number) => lengths[i * width + j] ?? 0;
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = next.length - 1; j >= 0; j--) {
      lengths[i * width + j] =
        old[i] === next[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }

  const parts: Part[] = [];
  let i = 0;
  let j = 0;
  while (i < old.length && j < next.length) {
    if (old[i] === next[j]) {
      parts.push(...mark(old.slice(i, i + 1), "same"));
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) parts.push(...mark(old.slice(i, ++i), "removed"));
    else parts.push(...mark(next.slice(j, ++j), "added"));
  }
  return [...parts, ...mark(old.slice(i), "removed"), ...mark(next.slice(j), "added")];
}

const sizeOf = (parts: readonly Part[]) => parts.reduce((sum, { text }) => sum + text.trim().length, 0);

/** 고친 줄에서 달라진 낱말을 찾는다. 거의 다른 줄이면 낱말로 나누지 않는다. */
function compareWords(removed: Part, added: Part): [DiffLine, DiffLine] {
  const parts = align(removed.text.split(/(\s+)/), added.text.split(/(\s+)/));
  const same = sizeOf(parts.filter(({ kind }) => kind === "same"));
  const longer = Math.max(sizeOf([removed]), sizeOf([added]));
  if (same < longer * DIFF.MIN_SIMILARITY) return [removed, added];
  return [
    { ...removed, parts: parts.filter(({ kind }) => kind !== "added") },
    { ...added, parts: parts.filter(({ kind }) => kind !== "removed") },
  ];
}

/** 이어진 같은 종류끼리 묶는다. */
function groupByChange(lines: readonly Part[]): Part[][] {
  const groups: Part[][] = [];
  for (const line of lines) {
    const last = groups[groups.length - 1];
    if (last?.[0] && (last[0].kind === "same") === (line.kind === "same")) last.push(line);
    else groups.push([line]);
  }
  return groups;
}

function changedRows(group: readonly Part[]): DiffLine[] {
  const removed = group.filter(({ kind }) => kind === "removed");
  const added = group.filter(({ kind }) => kind === "added");
  const pairs = removed.map((line, i): [DiffLine, DiffLine] | [DiffLine] => {
    const partner = added[i];
    return partner ? compareWords(line, partner) : [line];
  });
  return [...pairs.flat(), ...added.slice(removed.length)];
}

function foldSame(group: readonly Part[], first: boolean, last: boolean): TextDiff["rows"] {
  const head = first ? 0 : DIFF.CONTEXT_LINES;
  const tail = last ? 0 : DIFF.CONTEXT_LINES;
  const count = group.length - head - tail;
  if (count <= 1) return group;
  return [...group.slice(0, head), { kind: "skipped", count }, ...group.slice(group.length - tail)];
}

/** before 를 after 로 바꾸면 무엇이 달라지는지. 빈 줄은 보지 않는다. */
export function compareTexts(before: string, after: string): TextDiff {
  const linesOf = (text: string) => text.split("\n").filter((line) => line.trim() !== "");
  const lines = align(linesOf(before), linesOf(after));
  const groups = groupByChange(lines);
  const count = (kind: Kind) => lines.filter((line) => line.kind === kind).length;
  return {
    rows: groups.flatMap((group, i) =>
      group[0]?.kind === "same"
        ? foldSame(group, i === 0, i === groups.length - 1)
        : changedRows(group),
    ),
    changes: groups.filter((group) => group[0]?.kind !== "same").length,
    removed: count("removed"),
    added: count("added"),
  };
}
