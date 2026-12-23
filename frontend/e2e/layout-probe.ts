export interface LayoutProblems {
  /** 화면 밖으로 넘친 크기(px). */
  overflow: number;
  /** 스크롤되는 칸 안에서 또 스크롤되는 칸. */
  nestedScroll: string[];
  /** 끝까지 스크롤해도 누를 수 없는 단추. */
  unreachable: string[];
}

/**
 * 지금 화면에서 닿지 않는 단추, 겹친 스크롤, 넘친 칸을 찾는다.
 * page.evaluate 로 브라우저 안에서 돌기 때문에 바깥 것을 쓰지 않는다.
 */
export function probeLayout(): LayoutProblems {
  const ACTIONS = "button, a[href], input, select, textarea, summary, [role=button], [role=tab]";
  // 자판으로 옮겨 갔을 때만 나타나는 단추. 화면 밖에 있는 것이 정상이다.
  const FOCUS_ONLY = ".skip-link";
  const nameOf = (e: Element) =>
    `${e.tagName.toLowerCase()}.${e.classList.value.replace(/\s+/g, ".")}「${(
      e.getAttribute("aria-label") ??
      e.textContent ??
      ""
    )
      .trim()
      .slice(0, 16)}」`;
  const isShown = (e: Element) => {
    const { width, height } = e.getBoundingClientRect();
    return width > 0 && height > 0 && getComputedStyle(e).visibility !== "hidden";
  };

  const scrollers = [...document.querySelectorAll("*")].filter(
    (e) =>
      /auto|scroll/.test(getComputedStyle(e).overflowY) &&
      e.scrollHeight > e.clientHeight + 1 &&
      isShown(e),
  );
  const nestedScroll = scrollers
    .filter((e) => scrollers.some((other) => other !== e && other.contains(e)))
    .map(nameOf);

  const dialogs = document.querySelectorAll("dialog[open]");
  const root = dialogs[dialogs.length - 1] ?? document.body;
  const before = scrollers.map((e) => [e, e.scrollTop] as const);
  const unreachable = [...root.querySelectorAll(ACTIONS)]
    .filter((e) => isShown(e) && !e.matches(FOCUS_ONLY))
    .filter((e) => {
      e.scrollIntoView({ block: "center", inline: "nearest" });
      const box = e.getClientRects()[0] ?? e.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + Math.min(box.height, window.innerHeight) / 2;
      const hit = document.elementFromPoint(x, y);
      return !hit || !(e.contains(hit) || (hit.tagName === "LABEL" && hit.contains(e)));
    })
    .map(nameOf);
  before.forEach(([e, top]) => (e.scrollTop = top));

  const page = document.documentElement;
  const clipped = getComputedStyle(document.body).overflowY === "hidden";
  const overflow = clipped
    ? 0
    : Math.max(page.scrollWidth - window.innerWidth, page.scrollHeight - window.innerHeight, 0);
  return { overflow, nestedScroll, unreachable };
}
