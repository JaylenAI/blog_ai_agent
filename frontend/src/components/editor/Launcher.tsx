import { useId, useRef, useState, type KeyboardEvent } from "react";
import { useWritingOptions } from "../../hooks/use-writing-options";
import type { StartOptions } from "../../services/pipeline/run-actions";
import type { BlogFormat } from "../../types/format";
import { Icons } from "../common/Icons";
import { StartForm } from "./StartForm";

interface LauncherProps {
  /** 시작하지 못하면 이유를 던진다. */
  onStart: (options: StartOptions) => Promise<void>;
}

function submitOnModEnter(e: KeyboardEvent<HTMLTextAreaElement>) {
  if (!(e.metaKey || e.ctrlKey) || e.key !== "Enter") return;
  e.preventDefault();
  e.currentTarget.form?.requestSubmit();
}

/** 새 글을 시작하는 화면. */
export function Launcher({ onStart }: LauncherProps) {
  const inputId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [topic, setTopic] = useState("");
  const writing = useWritingOptions(topic);

  const fillExample = ({ id, example_topic }: BlogFormat) => {
    setTopic(example_topic);
    writing.setFormatId(id);
    input.current?.focus();
  };
  const examples = writing.formats.data?.filter((format) => format.example_topic) ?? [];

  return (
    <div className="launcher">
      <div className="launcher-mark">B</div>
      <h1>오늘은 어떤 주제로 쓸까요?</h1>
      <p className="sub">
        주제 한 줄이면 자료 조사부터 발행 준비까지 이어집니다.
        <br />
        아웃라인과 완성된 글은 직접 확인한 뒤 넘어갑니다.
      </p>

      <StartForm
        topic={topic}
        writing={writing}
        onStart={(options) => onStart({ ...options, topic: topic.trim() })}
      >
        <label className="field-label" htmlFor={inputId}>주제</label>
        <textarea
          ref={input}
          id={inputId}
          className="composer-input"
          rows={2}
          placeholder="예: 에이전틱 RAG에 대해 다이어그램 포함해서 깊게 정리해줘"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={submitOnModEnter}
        />
      </StartForm>

      <p className="launcher-tip">
        <Icons.CheckCircle s={12} /> 편당 추가 비용 없음 · Claude Code 구독만 씁니다
      </p>

      {examples.length > 0 && (
        <section className="topic-examples">
          <h2>이런 주제는 어떠세요</h2>
          {examples.map((format) => (
            <button key={format.id} type="button" onClick={() => fillExample(format)}>
              <span aria-hidden="true">{format.icon}</span>
              <span className="topic-example-name">{format.example_topic}</span>
              <span className="topic-example-format">{format.name}</span>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
