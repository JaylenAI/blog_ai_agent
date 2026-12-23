import { useState } from "react";

/** 보는 동안 끝난 것인지. 화면을 열 때 이미 끝나 있던 것은 아니다. */
export function useJustDone(done: boolean): boolean {
  const [seenUndone, setSeenUndone] = useState(!done);
  if (!done && !seenUndone) setSeenUndone(true);
  return done && seenUndone;
}
