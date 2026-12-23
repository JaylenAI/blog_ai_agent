import { useCallback, useState } from "react";

/** 요소의 한 변을 잰다. 아직 재지 못했거나 화면에 놓이지 않았으면 null 이다. */
function useElementSide(side: "clientWidth" | "clientHeight") {
  const [length, setLength] = useState<number | null>(null);

  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (!element || typeof ResizeObserver === "undefined") return;
      const measure = () => setLength(element[side] || null);
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    },
    [side],
  );

  return [ref, length] as const;
}

export const useElementWidth = () => useElementSide("clientWidth");
export const useElementHeight = () => useElementSide("clientHeight");
