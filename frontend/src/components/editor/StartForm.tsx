import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { reasonOf } from "../../api/errors";
import { useSlidingMark } from "../../hooks/use-sliding-mark";
import type { WritingOptions } from "../../hooks/use-writing-options";
import { shake } from "../../services/motion";
import type { RunOptions } from "../../services/pipeline/run-actions";
import { MOD_KEY } from "../../services/shortcut";
import type { ArticleLength } from "../../types/article";
import { Button } from "../common/Button";
import { ErrorState } from "../common/ErrorState";
import { Icons } from "../common/Icons";
import { Segmented, type SegmentedOption } from "../common/Segmented";

const LENGTHS: readonly SegmentedOption<ArticleLength>[] = [
  { id: "standard", label: "표준" },
  { id: "long", label: "장문" },
];

interface StartFormProps {
  topic: string;
  writing: WritingOptions;
  onStart: (options: RunOptions) => Promise<void>;
  /** 형식 위에 놓이는 것. 새 글이면 주제를 적는 칸이다. */
  children: ReactNode;
}

/** 형식과 분량을 골라 글을 시작한다. 시작하지 못하면 이유를 그 자리에 적는다. */
export function StartForm({ topic, writing, onStart, children }: StartFormProps) {
  const form = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => setProblem(null), [topic]);
  useEffect(() => {
    if (problem !== null) form.current?.querySelector("textarea")?.focus();
  }, [problem]);

  const refuse = (reason: string) => {
    setProblem(reason);
    shake(form.current);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      refuse("주제를 적어 주세요");
      return;
    }
    setBusy(true);
    onStart({
      formatId: writing.formatId ?? undefined,
      length: writing.length,
      autoGateOne: writing.autoGateOne,
    })
      .catch((err: unknown) => refuse(reasonOf(err)))
      .finally(() => setBusy(false));
  };

  return (
    <form ref={form} className="composer" onSubmit={submit}>
      <fieldset disabled={busy}>
        {children}
        {problem !== null && (
          <p className="composer-problem" role="alert">{problem}</p>
        )}
        <FormatPicker writing={writing} />
        <div className="composer-foot">
          <Segmented
            label="분량"
            options={LENGTHS}
            value={writing.length}
            onChange={writing.setLength}
          />
          <label
            className="field-check"
            data-tip="아웃라인을 확인하지 않고 바로 본문을 씁니다. 최종 검수는 건너뛸 수 없습니다"
          >
            <input
              type="checkbox"
              checked={writing.autoGateOne}
              onChange={(e) => writing.setAutoGateOne(e.target.checked)}
            />
            아웃라인 검수 건너뛰기
          </label>
          <Button type="submit" tone="primary" busy={busy} icon={<Icons.Sparkle s={12} />}>
            생성 시작
            <span className="kbd">{MOD_KEY} ↵</span>
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function FormatPicker({ writing }: { writing: WritingOptions }) {
  const { formats, formatId, setFormatId } = writing;
  const list = useSlidingMark<HTMLDivElement>(formatId ?? "");
  return (
    <>
      <div ref={list} className="format-bar" role="group" aria-label="글 형식">
        <button
          type="button"
          className="fmt"
          aria-pressed={formatId === null}
          onClick={() => setFormatId(null)}
        >
          자동
        </button>
        {formats.data?.map(({ id, icon, name }) => (
          <button
            key={id}
            type="button"
            className="fmt"
            aria-pressed={formatId === id}
            onClick={() => setFormatId(id)}
          >
            <span aria-hidden="true">{icon}</span> {name}
          </button>
        ))}
      </div>
      {formats.failure === null ? (
        <FormatPlan writing={writing} />
      ) : (
        <ErrorState
          className="inline"
          message={`글 형식을 불러오지 못했습니다: ${formats.failure}`}
          onRetry={formats.reload}
        />
      )}
    </>
  );
}

/** 이대로 시작하면 어떤 글이 나오는지. 늘 두 줄이라 아래 단추가 움직이지 않는다. */
function FormatPlan({ writing: { expected, formatId, length } }: { writing: WritingOptions }) {
  if (!expected) {
    return (
      <div className="format-plan">
        <strong>주제를 읽고 형식을 정합니다</strong>
        <span>주제를 적으면 예상 형식과 분량이 보입니다</span>
      </div>
    );
  }
  const { chars, sections } = expected.plans[length];
  const [least, most] = chars.map((n) => n.toLocaleString("ko-KR"));
  return (
    <div className="format-plan" aria-live="polite">
      <strong>
        {formatId === null && "예상: "}
        {expected.name} · {sections.min}~{sections.max}섹션 · {least}~{most}자
      </strong>
      <span>{expected.description}</span>
    </div>
  );
}
