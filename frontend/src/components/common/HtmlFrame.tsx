import { useEffect, useRef, useState, type SyntheticEvent } from "react";

const FRAME_STYLE =
  "<style>html{overflow-y:hidden}body{display:flow-root;margin:0;padding:16px}</style>";

/**
 * HTML 을 화면과 떼어 놓고 보여 준다. 안의 스크립트는 실행되지 않는다.
 * 높이를 내용에 맞춰, 스크롤은 바깥 하나만 남긴다.
 */
export function HtmlFrame({ html, title }: { html: string; title: string }) {
  const [height, setHeight] = useState(0);
  const observer = useRef<ResizeObserver>(null);
  useEffect(() => () => observer.current?.disconnect(), []);

  const handleLoad = ({ currentTarget: frame }: SyntheticEvent<HTMLIFrameElement>) => {
    observer.current?.disconnect();
    const page = frame.contentDocument;
    if (!page) return;
    observer.current = new ResizeObserver(() => {
      // 가로로 넘치면 안쪽에 생기는 가로 스크롤바만큼 더 준다.
      const scrollbar = frame.offsetHeight - page.documentElement.clientHeight;
      setHeight(page.body.offsetHeight + scrollbar);
    });
    observer.current.observe(page.body);
  };

  return (
    <iframe
      className="html-frame"
      title={title}
      sandbox="allow-same-origin"
      srcDoc={FRAME_STYLE + html}
      style={{ height }}
      onLoad={handleLoad}
    />
  );
}
