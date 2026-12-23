import { createContext, useContext, useState, type ReactElement } from "react";

const LeavingContext = createContext<(() => void) | null>(null);

/** 떠나는 중이면, 다 떠났다고 알리는 함수. 머무는 중이면 null. */
export function useLeaving(): (() => void) | null {
  return useContext(LeavingContext);
}

/**
 * 조건이 거짓이 된 창을 닫히는 움직임이 끝날 때까지 남겨 둔다.
 * 안에 든 창(Dialog)이 다 닫히고 나서 스스로 알린다.
 */
export function Presence({ children }: { children: ReactElement | false | null }) {
  const [last, setLast] = useState<ReactElement | null>(children || null);
  if (children && children !== last) setLast(children);

  const [leave] = useState(() => () => setLast(null));
  return <LeavingContext value={children ? null : leave}>{children || last}</LeavingContext>;
}
