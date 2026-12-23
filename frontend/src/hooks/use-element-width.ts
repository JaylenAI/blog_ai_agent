import { useCallback, useState } from "react";

/** 요소의 폭을 잰다. 아직 재지 못했거나 화면에 놓이지 않았으면 null 이다. */
export function useElementWidth() {
  const [width, setWidth] = useState<number | null>(null);

  const ref = useCallback((element: HTMLElement | null) => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => setWidth(element.clientWidth || null);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}
