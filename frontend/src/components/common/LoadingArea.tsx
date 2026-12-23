import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LOADING_NOTICE_MS } from "../../constants/ui";
import { useSlow } from "../../hooks/use-slow";
import { cancelExit, playExit } from "../../services/motion";
import { LoadingSpinner } from "./LoadingSpinner";
import { Presence, useLeaving } from "./Presence";

type StartWaiting = () => () => void;

const LoadingContext = createContext<StartWaiting | null>(null);

/**
 * 안에 Pending 이 하나라도 있는 동안 뼈대로 덮고, 다 준비되면 내용과 겹쳐 바꾼다.
 * 기다리는 까닭이 바뀌어도 뼈대는 그대로 있다.
 */
export function LoadingArea({ skeleton, children }: { skeleton: ReactNode; children: ReactNode }) {
  const [waiting, setWaiting] = useState(0);
  const start = useCallback<StartWaiting>(() => {
    setWaiting((n) => n + 1);
    return () => setWaiting((n) => n - 1);
  }, []);
  const slow = useSlow(waiting > 0, LOADING_NOTICE_MS);

  return (
    <LoadingContext value={start}>
      {children}
      <Presence>{slow && <Veil>{skeleton}</Veil>}</Presence>
    </LoadingContext>
  );
}

function Veil({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const leave = useLeaving();
  useLayoutEffect(() => {
    if (!ref.current) return;
    if (leave) playExit(ref.current, leave);
    else cancelExit(ref.current);
  }, [leave]);
  return (
    <div ref={ref} className="veil">
      {children}
    </div>
  );
}

/** 아직 보여 줄 것이 없다. LoadingArea 안이면 그 뼈대가, 밖이면 도는 표시가 보인다. */
export function Pending({ message }: { message: string }) {
  const start = useContext(LoadingContext);
  useLayoutEffect(() => start?.(), [start]);
  if (!start) return <LoadingSpinner message={message} />;
  return (
    <p className="sr-only" role="status">
      {message}
    </p>
  );
}
