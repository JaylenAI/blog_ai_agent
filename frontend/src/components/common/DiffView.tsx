import type { DiffLine, TextDiff } from "../../services/text-diff";

const SPOKEN = { same: "", removed: "사라짐: ", added: "생김: " } as const;

/** 본문이 어떻게 달라지는지. 달라진 줄과 그 앞뒤만 보여 준다. */
export function DiffView({ diff }: { diff: TextDiff }) {
  return (
    <div className="diff">
      {diff.rows.map((row, i) =>
        row.kind === "skipped" ? (
          <p key={i} className="diff-skip">
            같은 줄 {row.count.toLocaleString()}개
          </p>
        ) : (
          <Line key={i} line={row} />
        ),
      )}
    </div>
  );
}

function Line({ line: { kind, text, parts } }: { line: DiffLine }) {
  return (
    <p className="diff-line" data-kind={kind}>
      <span className="sr-only">{SPOKEN[kind]}</span>
      {parts
        ? parts.map((part, i) => (part.kind === "same" ? part.text : <mark key={i}>{part.text}</mark>))
        : text}
    </p>
  );
}
