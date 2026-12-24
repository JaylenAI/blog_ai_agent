import { useDeferredValue, useEffect, useRef, useState } from "react";
import { EDITOR_SPLIT_MIN_WIDTH } from "../../constants/layout";
import { useElementWidth } from "../../hooks/use-element-size";
import { readingLength } from "../../services/reading-length";
import { Segmented, type SegmentedOption } from "../common/Segmented";
import { LazyMarkdownRenderer as MarkdownRenderer } from "./LazyMarkdownRenderer";

type EditorView = "split" | "source" | "preview";

const VIEWS: readonly SegmentedOption<EditorView>[] = [
  { id: "split", label: "나란히" },
  { id: "source", label: "편집" },
  { id: "preview", label: "미리보기" },
];

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  articleId: number;
}

export function MarkdownEditor({ value, onChange, articleId }: MarkdownEditorProps) {
  const [ref, width] = useElementWidth();
  const splittable = width === null || width >= EDITOR_SPLIT_MIN_WIDTH;
  const [chosen, setChosen] = useState<EditorView>("split");
  const view = chosen === "split" && !splittable ? "source" : chosen;
  const input = useRef<HTMLTextAreaElement>(null);
  // 긴 글은 미리보기를 그리는 데 시간이 걸린다. 타자가 밀리지 않게 한 박자 늦게 그린다.
  const preview = useDeferredValue(value);

  useEffect(() => input.current?.focus(), []);

  return (
    <div ref={ref} className="md-editor" data-view={view}>
      <div className="md-editor-toolbar">
        <Segmented
          label="보기"
          options={splittable ? VIEWS : VIEWS.filter(({ id }) => id !== "split")}
          value={view}
          onChange={setChosen}
        />
        <span className="md-editor-chars">{readingLength(preview).toLocaleString()}자</span>
      </div>
      <div className="md-editor-panes">
        {/* 미리보기로 바꿔도 되돌리기 기록과 커서 자리가 남도록 숨기기만 한다. */}
        <textarea
          ref={input}
          className="md-editor-textarea"
          aria-label="본문"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          hidden={view === "preview"}
        />
        {view !== "source" && (
          <div className="md-editor-preview">
            <MarkdownRenderer content={preview} articleId={articleId} />
          </div>
        )}
      </div>
    </div>
  );
}
