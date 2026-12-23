import { animate } from "./motion";

const LEADING_NUMBER = /^\d+\.\s*/;
const FENCE = /^```/;
const SECTION_HEADING = /^## +(.+)$/;

/** 번호는 화면이 따로 붙이므로 제목에서 뗀다. */
export function plainHeading(heading: string): string {
  return heading.replace(LEADING_NUMBER, "");
}

/** 본문의 섹션 제목. 코드 안에서 ## 로 시작하는 주석은 제목이 아니다. */
export function sectionHeadings(content: string): readonly string[] {
  const headings: string[] = [];
  let fenced = false;
  for (const line of content.split("\n")) {
    if (FENCE.test(line)) fenced = !fenced;
    const heading = fenced ? undefined : SECTION_HEADING.exec(line)?.[1];
    if (heading !== undefined) headings.push(plainHeading(heading.trim()));
  }
  return headings;
}

/** 그려 둔 본문에서 그 번호(1부터)의 섹션으로 옮기고 어디인지 잠깐 표시한다. */
export function jumpToSection(body: Element | null, section: number): void {
  const heading = body?.querySelectorAll<HTMLElement>("h2")[section - 1];
  if (!heading) return;
  // 이어서 Tab 을 누르면 그 섹션부터 돌고, 화면 읽기 프로그램은 제목을 읽는다.
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: "start" });
  animate(
    heading,
    [{ backgroundColor: "var(--accent-soft)" }, { backgroundColor: "transparent" }],
    "--t-flash",
  );
}
