import { useLayoutEffect, useRef } from "react";
import { animate } from "../services/motion";

/**
 * 목록이 바뀌면 남은 줄은 새 자리로 옮겨 가고 새 줄은 나타난다.
 * 남은 줄이 하나도 없으면(쪽을 넘기면) 움직이지 않는다.
 */
export function useRowMotion(rows: readonly { id: number }[]) {
  const body = useRef<HTMLTableSectionElement>(null);
  const shown = useRef({ rows, tops: new Map<number, number>() });

  useLayoutEffect(() => {
    const lines = [...(body.current?.rows ?? [])];
    const { rows: before, tops } = shown.current;
    const now = new Map(rows.map(({ id }, i) => [id, lines[i]?.offsetTop ?? 0]));
    shown.current = { rows, tops: now };
    if (rows === before || !rows.some(({ id }) => tops.has(id))) return;

    rows.forEach(({ id }, i) => {
      const line = lines[i];
      const from = tops.get(id);
      const to = now.get(id) ?? 0;
      if (!line || from === to) return;
      const start =
        from === undefined ? { opacity: 0 } : { transform: `translateY(${from - to}px)` };
      const end = from === undefined ? { opacity: 1 } : { transform: "none" };
      animate(line, [start, end], "--t-enter");
    });
  });

  return body;
}
