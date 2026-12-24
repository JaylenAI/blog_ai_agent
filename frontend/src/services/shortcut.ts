/** 단축키를 적을 때 쓰는 이름. 맥만 다르다. */
export const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl";

/** Ctrl(맥은 ⌘)과 함께 누른 글쇠인지. 한글 자판이면 글자 대신 글쇠의 자리로 본다. */
export function isShortcut(e: KeyboardEvent, letter: string): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return false;
  if (/^[a-z]$/i.test(e.key)) return e.key.toLowerCase() === letter;
  return e.code === `Key${letter.toUpperCase()}`;
}
