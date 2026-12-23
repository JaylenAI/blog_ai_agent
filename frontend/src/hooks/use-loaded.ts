import { useCallback, useEffect, useState } from "react";
import { reasonOf } from "../api/errors";
import type { ApiResponse } from "../types/article";

export interface Loaded<T> {
  /** 마지막으로 읽은 값. 다시 읽는 동안에도 그대로 둔다. */
  data: T | null;
  loading: boolean;
  /** 읽지 못한 이유. 0건과 구분해서 보여 준다. */
  failure: string | null;
  reload: () => void;
}

/** load 나 version 이 바뀔 때마다 다시 읽는다. 그 전에 보낸 요청은 그만둔다. load 가 null 이면 기다린다. */
export function useLoaded<T>(
  load: ((signal: AbortSignal) => Promise<ApiResponse<T>>) | null,
  version: number,
): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!load) return;
    const abort = new AbortController();
    setLoading(true);
    load(abort.signal)
      .then((res) => {
        if (!res.data) throw new Error(res.error ?? "서버가 빈 답을 보냈습니다");
        if (abort.signal.aborted) return;
        setData(res.data);
        setFailure(null);
      })
      .catch((err: unknown) => {
        if (!abort.signal.aborted) setFailure(reasonOf(err));
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [load, version, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, loading, failure, reload };
}
