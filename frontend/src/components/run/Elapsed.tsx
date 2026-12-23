import { useNow } from "../../hooks/use-now";
import { formatDuration } from "../../services/format-time";

/** 시작한 뒤로 흐른 시간. 1초마다 이 글자만 다시 그린다. */
export function Elapsed({ since }: { since: string }) {
  const seconds = Math.max(0, useNow() - Date.parse(since)) / 1000;
  return <>{formatDuration(seconds)}</>;
}
