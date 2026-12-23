import { useState } from "react";

/** 보는 동안 값이 바뀐 적이 있는지. */
export function useChanged(value: unknown): boolean {
  const [first] = useState(value);
  const [changed, setChanged] = useState(false);
  if (!changed && value !== first) setChanged(true);
  return changed;
}
