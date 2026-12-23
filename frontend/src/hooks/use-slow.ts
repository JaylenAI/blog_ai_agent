import { useEffect, useState } from "react";

/** 눈에 띌 만큼 오래 걸리고 있는지. 금방 끝나는 일에 기다리라는 표시가 번쩍이지 않게 한다. */
export function useSlow(working: boolean, afterMs: number): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [working, afterMs]);
  return working && slow;
}
