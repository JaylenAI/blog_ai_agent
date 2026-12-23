import { useEffect, useRef, useState } from "react";
import type { MermaidConfig } from "mermaid";
import { reasonOf } from "../../api/errors";
import { renderMermaid } from "../../services/diagrams/mermaid";
import { useUIStore } from "../../stores/ui-store";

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


/** 본문 속 다이어그램. 그리지 못하면 이유와 원본을 보여 준다. */
export function MermaidBlock({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useUIStore((s) => s.theme);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setFailure(null);
    renderMermaid(code, MERMAID_THEMES[theme])
      .then((svg) => {
        if (current && ref.current) ref.current.innerHTML = svg;
      })
      .catch((err: unknown) => {
        if (current) setFailure(reasonOf(err));
      });
    return () => {
      current = false;
    };
  }, [code, theme]);

  if (failure !== null) {
    return (
      <figure className="md-diagram-failed">
        <figcaption>다이어그램을 그리지 못했습니다. 문법을 확인해 주세요.</figcaption>
        <pre>{code}</pre>
        <details>
          <summary>자세한 이유</summary>
          <pre>{failure}</pre>
        </details>
      </figure>
    );
  }
  return <div ref={ref} className="md-diagram" />;
}
