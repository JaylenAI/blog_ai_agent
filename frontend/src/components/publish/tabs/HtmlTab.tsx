import { useEffect, useState } from "react";
import { api } from "../../../api/client";
import type { ImageMode } from "../../../types/publish";
import { HtmlFrame } from "../../common/HtmlFrame";
import { Icons } from "../../common/Icons";
import { LoadingSpinner } from "../../common/LoadingSpinner";
import { Segmented, type SegmentedOption } from "../../common/Segmented";
import type { CopyText } from "../copy-text";
import { EmptyState } from "../EmptyState";

type HtmlView = "source" | "preview";

const VIEWS: readonly SegmentedOption<HtmlView>[] = [
  { id: "source", label: "코드" },
  { id: "preview", label: "미리보기" },
];

const IMAGE_MODES: readonly (SegmentedOption<ImageMode> & { hint: string })[] = [
  {
    id: "embed",
    label: "그림 포함",
    hint: "그림이 HTML 안에 들어 있습니다. 붙여 넣은 뒤 그림이 안 보이면 「그림 자리」로 바꿔 주세요.",
  },
  {
    id: "placeholder",
    label: "그림 자리",
    hint: "그림이 들어갈 자리만 표시합니다. 「이미지」에서 내려받아 그 자리에 올려 주세요.",
  },
];

const DATA_URI = /(data:image\/[\w+.-]+;base64,)([A-Za-z0-9+/=]+)/g;

/** 그림 데이터는 수십만 자라 화면에는 크기만 적는다. 복사할 때는 원본을 쓴다. */
export function shortenDataUris(html: string): string {
  return html.replace(
    DATA_URI,
    (_, prefix: string, data: string) => `${prefix}…(${Math.ceil((data.length * 3) / 4096)}KB)`,
  );
}

interface Props {
  articleId: number;
  hasContent: boolean;
  drawingsReady: boolean;
  failedDrawings: number;
  copyText: CopyText;
}

export function HtmlTab({
  articleId,
  hasContent,
  drawingsReady,
  failedDrawings,
  copyText,
}: Props) {
  const [view, setView] = useState<HtmlView>("source");
  const [mode, setMode] = useState<ImageMode>("embed");
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasContent || !drawingsReady) return;
    let current = true;
    setHtml(null);
    setError(null);
    api.articles
      .getHtml(articleId, mode)
      .then((response) => {
        if (current) setHtml(response.data ?? "");
      })
      .catch((reason: unknown) => {
        if (current) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      current = false;
    };
  }, [articleId, hasContent, drawingsReady, mode]);

  if (!hasContent) {
    return (
      <EmptyState
        icon={<Icons.Hash s={28} w={1} />}
        title="HTML 콘텐츠 없음"
        description="파이프라인을 실행하여 콘텐츠를 생성해 주세요."
      />
    );
  }

  return (
    <>
      <div className="pk-toolbar">
        <div className="pk-toolbar-left">
          <Segmented label="보기" options={VIEWS} value={view} onChange={setView} />
          <Segmented label="그림 넣는 방법" options={IMAGE_MODES} value={mode} onChange={setMode} />
        </div>
        <button
          className="pk-copy-btn"
          disabled={!html}
          onClick={() => html && copyText(html, "HTML")}
        >
          <Icons.Share s={13} /> 복사
        </button>
      </div>
      <p className="pk-hint">{IMAGE_MODES.find(({ id }) => id === mode)?.hint}</p>
      {failedDrawings > 0 && (
        <p className="pk-hint pk-hint-warn" role="status">
          다이어그램 {failedDrawings}개는 그림으로 바꾸지 못해 원본 그대로 들어갑니다.
        </p>
      )}
      <div className="pk-scroll">
        {error ? (
          <div className="empty" role="alert">
            HTML 을 만들지 못했습니다. {error}
          </div>
        ) : html === null ? (
          <LoadingSpinner
            message={drawingsReady ? "HTML 을 만드는 중..." : "다이어그램을 그림으로 바꾸는 중..."}
          />
        ) : view === "source" ? (
          <pre className="pk-source">{shortenDataUris(html)}</pre>
        ) : (
          <HtmlFrame html={html} title="HTML 미리보기" />
        )}
      </div>
    </>
  );
}
