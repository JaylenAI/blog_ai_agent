import { memo, useEffect, useMemo, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import type { Components, Options } from "react-markdown";
import { jumpToSection } from "../../services/sections";
import { BLOCKED_ELEMENTS, rehypeDropHandlers, remarkUnknownTags } from "./markdown-safety";
import { MarkdownImage } from "./MarkdownImage";
import { MermaidBlock } from "./MermaidBlock";
import { remarkKoreanEmphasis } from "./remark-korean-emphasis";
import { stripWrappingCodeFence } from "./strip-fence";
import "../../styles/markdown.css";

// 「7~9개」의 물결표는 취소선이 아니다. 취소선은 ~~ 두 개만 받는다.
const REMARK_PLUGINS: Options["remarkPlugins"] = [
  [remarkGfm, { singleTilde: false }],
  remarkKoreanEmphasis,
  remarkUnknownTags,
];

const REHYPE_PLUGINS: Options["rehypePlugins"] = [rehypeRaw, rehypeDropHandlers, rehypeHighlight];

interface MarkdownRendererProps {
  content: string;
  articleId?: number;
  /** 본문이 그려지면 옮겨 갈 섹션의 번호(1부터). */
  section?: number;
}

function buildComponents(articleId?: number): Partial<Components> {
  return {
    a({ children, href }) {
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
    table({ children }) {
      return (
        <div className="md-table">
          <table>{children}</table>
        </div>
      );
    },
    img({ src, alt }) {
      return <MarkdownImage src={src ?? ""} alt={alt ?? ""} articleId={articleId} />;
    },
    code({ className, children }) {
      const match = /language-(\w+)/.exec(className ?? "");
      const lang = match ? match[1] : "";
      const text = String(children).replace(/\n$/, "");

      if (lang === "mermaid") {
        return <MermaidBlock code={text} />;
      }

      return <code className={className}>{children}</code>;
    },
    pre({ children }) {
      return <pre>{children}</pre>;
    },
  };
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  articleId,
  section,
}: MarkdownRendererProps) {
  const components = useMemo(() => buildComponents(articleId), [articleId]);
  // 이미 ```markdown 으로 감싸여 저장된 글도 정상 렌더링되도록 방어한다.
  const cleaned = useMemo(() => stripWrappingCodeFence(content), [content]);

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (section !== undefined) jumpToSection(root.current, section);
  }, [section]);

  return (
    <div ref={root} className="markdown-body">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        disallowedElements={BLOCKED_ELEMENTS}
        rehypePlugins={REHYPE_PLUGINS}
        components={components}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
});
