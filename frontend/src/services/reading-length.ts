// 서버의 app/utils/markdown.py 의 reading_length 와 같은 규칙이다. 한쪽을 고치면 함께 고친다.
const FENCED_BLOCK = /^```.*?^```[ \t]*$/gms;
const IMAGE = /!\[[^\]]*\]\([^)\s]+[^)]*\)/g;
const LINK = /\[([^\]]*)\]\([^)]*\)/g;
const TAG = /<\/?[a-zA-Z][^>]*>/g;
const LINE_BREAKS = /\s*\n\s*/g;

/** 독자가 읽는 글자 수. 코드, 그림, 링크 주소, 표 태그는 세지 않는다. */
export function readingLength(content: string): number {
  const text = content
    .replace(FENCED_BLOCK, "")
    .replace(IMAGE, "")
    .replace(LINK, "$1")
    .replace(TAG, "")
    .replace(LINE_BREAKS, "\n")
    .trim();
  return [...text].length;
}
