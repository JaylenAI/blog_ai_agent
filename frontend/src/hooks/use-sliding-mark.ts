import { useLayoutEffect, useRef } from "react";
import { animate } from "../services/motion";

/** 고른 것에 그려진 표시(`::after`)가 이전 자리에서 새 자리로 미끄러져 온다. */
export function useSlidingMark<T extends HTMLElement>(value: string) {
  const list = useRef<T>(null);
  const last = useRef<{ left: number; top: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const chosen = list.current?.querySelector<HTMLElement>(
      ':is([aria-selected="true"], [aria-pressed="true"])',
    );
    const from = last.current;
    last.current = chosen
      ? { left: chosen.offsetLeft, top: chosen.offsetTop, width: chosen.offsetWidth }
      : null;
    if (!chosen || !from || !chosen.offsetWidth) return;
    const x = from.left - chosen.offsetLeft;
    const y = from.top - chosen.offsetTop;
    if (x === 0 && y === 0) return;
    const start = `translate(${x}px, ${y}px) scaleX(${from.width / chosen.offsetWidth})`;
    animate(chosen, [{ transform: start }, { transform: "none" }], "--t-enter", {
      pseudoElement: "::after",
    });
  }, [value]);

  return list;
}
