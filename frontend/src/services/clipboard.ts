/** 글을 클립보드에 담는다. 담지 못하면 사람이 알아들을 이유를 던진다. */
export async function copyText(text: string): Promise<void> {
  // 브라우저는 https 나 localhost 로 연 화면에서만 클립보드를 내준다.
  if (!navigator.clipboard) throw new Error("https 나 localhost 주소로 열어야 복사할 수 있습니다");
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new Error("브라우저가 복사를 허락하지 않았습니다. 창을 한 번 누른 뒤 다시 해 주세요");
  }
}
