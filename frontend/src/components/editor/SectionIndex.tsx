import { useEffect, useMemo, useRef, useState } from "react";
import { SECTION_INDEX } from "../../constants/ui";
import { jumpToSection, sectionAt, sectionHeadings } from "../../services/sections";

/** 긴 글에서 지금 읽는 섹션을 옆 눈금으로 보여 준다. 누르면 그 섹션으로 간다. */
export function SectionIndex({ content }: { content: string }) {
  const headings = useMemo(() => sectionHeadings(content), [content]);
  const nav = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(0);
  const bodyOf = () => nav.current?.parentElement?.querySelector(".markdown-body") ?? null;

  useEffect(() => {
    const scroller = nav.current?.closest<HTMLElement>(".main");
    if (!scroller) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setCurrent(sectionAt(bodyOf(), scroller)));
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <nav
      ref={nav}
      className="section-index"
      aria-label="목차"
      hidden={headings.length < SECTION_INDEX.MIN_SECTIONS}
    >
      <ol>
        {headings.map((heading, i) => (
          <li key={`${i}-${heading}`}>
            <button
              type="button"
              aria-label={heading}
              aria-current={i + 1 === current ? "true" : undefined}
              data-tip={heading}
              onClick={() => jumpToSection(bodyOf(), i + 1)}
            />
          </li>
        ))}
      </ol>
    </nav>
  );
}
