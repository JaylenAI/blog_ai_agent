import { useEffect, useState } from "react";

const SECOND_MS = 1_000;

/** 1초마다 새로 읽는 지금. 흐르는 시간을 보여 줄 때만 쓴다. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
