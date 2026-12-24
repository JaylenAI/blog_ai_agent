import type { ReactNode } from "react";
import type { Loaded } from "../../hooks/use-loaded";
import { ErrorState } from "./ErrorState";
import { LoadingSpinner } from "./LoadingSpinner";

interface LoadedViewProps<T> {
  loaded: Loaded<T>;
  /** 「저장된 버전을」 처럼 조사까지 붙인 이름. */
  what: string;
  children: (data: T) => ReactNode;
}

/** 서버에서 읽은 것을 보여 준다. 읽지 못하면 이유를 말하고, 앞서 읽은 것이 있으면 그대로 둔다. */
export function LoadedView<T>({ loaded, what, children }: LoadedViewProps<T>) {
  const { data, failure, reload } = loaded;
  return (
    <>
      {failure !== null && (
        <ErrorState message={`${what} 불러오지 못했습니다: ${failure}`} onRetry={reload} />
      )}
      {data !== null
        ? children(data)
        : failure === null && <LoadingSpinner message={`${what} 불러오는 중...`} />}
    </>
  );
}
