import { memo, useEffect, useMemo, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import type { MermaidConfig } from "mermaid";
import type { Components, Options } from "react-markdown";
import { api } from "../../api/client";
import { renderMermaid } from "../../services/diagrams/mermaid";
import { useUIStore } from "../../stores/ui-store";
import { BLOCKED_ELEMENTS, rehypeDropHandlers, remarkUnknownTags } from "./markdown-safety";
import { remarkKoreanEmphasis } from "./remark-korean-emphasis";
import { stripWrappingCodeFence } from "./strip-fence";
import "../../styles/markdown.css";

const MERMAID_THEMES: Record<"light" | "dark", MermaidConfig> = {
  dark: {
    theme: "dark",
    themeVariables: {
      primaryColor: "#3b82f6",
      primaryTextColor: "#e2e8f0",
      primaryBorderColor: "#475569",
      lineColor: "#64748b",
      secondaryColor: "#1e293b",
      tertiaryColor: "#0f172a",
      fontFamily: "'Pretendard', sans-serif",
    },
  },
  light: {
    theme: "default",
    themeVariables: {
      primaryColor: "#3b82f6",
      primaryTextColor: "#1e293b",
      primaryBorderColor: "#cbd5e1",
      lineColor: "#94a3b8",
      secondaryColor: "#f1f5f9",
      tertiaryColor: "#e2e8f0",
      fontFamily: "'Pretendard', sans-serif",
    },
  },
};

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
}

function MermaidBlock({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useUIStore((s) => s.theme);

  useEffect(() => {
    let current = true;
    renderMermaid(code, MERMAID_THEMES[theme])
      .then((svg) => {
        if (current && ref.current) ref.current.innerHTML = svg;
      })
      .catch(() => {
        if (!current || !ref.current) return;
        ref.current.textContent = code;
        ref.current.style.whiteSpace = "pre";
      });
    return () => {
      current = false;
    };
  }, [code, theme]);

  return (
    <div
      ref={ref}
      style={{
        display: "flex",
        justifyContent: "center",
        margin: "1.5rem 0",
        overflow: "auto",
      }}
    />
  );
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
        <div style={{ overflowX: "auto" }}>
          <table>{children}</table>
        </div>
      );
    },
    img({ src, alt }) {
      let resolvedSrc = src ?? "";
      if (articleId && resolvedSrc.startsWith("images/")) {
        const filename = resolvedSrc.slice("images/".length);
        resolvedSrc = api.articles.imageUrl(articleId, filename);
      }
      return (
        <img
          src={resolvedSrc}
          alt={alt ?? ""}
          loading="lazy"
          style={{
            maxWidth: "100%",
            height: "auto",
            borderRadius: "var(--radius)",
            margin: "1rem 0",
          }}
        />
      );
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
}: MarkdownRendererProps) {
  const components = useMemo(() => buildComponents(articleId), [articleId]);
  // 이미 ```markdown 으로 감싸여 저장된 글도 정상 렌더링되도록 방어한다.
  const cleaned = useMemo(() => stripWrappingCodeFence(content), [content]);

  return (
    <div className="markdown-body">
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
