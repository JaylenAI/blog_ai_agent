/** 브라우저에 남겨 둔 값. 없거나 읽을 수 없으면 null 이다. 모양은 부른 쪽이 확인한다. */
export function readSaved(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

export function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 막혀 있으면 남긴 것도 없다 */
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 공간이 없거나 막혀 있으면 이번에만 기억한다 */
  }
}
