import { useMemo } from "react";
import { INPUT_LIMITS } from "../../constants/ui";
import { sectionHeadings } from "../../services/sections";
import type { ValidationItem } from "../../types/pipeline";

/** 보내기 전의 수정 요청. */
export interface RevisionDraft {
  text: string;
  /** 고칠 섹션의 번호(1부터). 비어 있으면 글 전체에서 고친다. */
  sections: readonly number[];
}

export const EMPTY_REVISION: RevisionDraft = { text: "", sections: [] };

interface RevisionFormProps {
  /** 보내는 단추는 창 아래에 있다. 단추의 form 에 같은 값을 넘긴다. */
  id: string;
  draft: RevisionDraft;
  onChange: (draft: RevisionDraft) => void;
  onSubmit: () => void;
  content: string;
  /** 섹션마다 무엇이 걸렸는지 옆에 보여 준다. */
  findings: readonly ValidationItem[];
}

/** 최종 검수에서 무엇을 어디에 고칠지 적는 칸. */
export function RevisionForm({ id, draft, onChange, onSubmit, content, findings }: RevisionFormProps) {
  const headings = useMemo(() => sectionHeadings(content), [content]);
  const { text, sections } = draft;

  const pick = (section: number, picked: boolean) =>
    onChange({
      text,
      sections: picked ? [...sections, section] : sections.filter((each) => each !== section),
    });

  return (
    <form
      id={id}
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="field">
        <label className="field-label" htmlFor={`${id}-text`}>
          고칠 점
        </label>
        <textarea
          id={`${id}-text`}
          className="input"
          rows={4}
          maxLength={INPUT_LIMITS.FEEDBACK_MAX}
          placeholder="예: 설치 명령을 최신 버전으로 바꾸고 주의할 점을 하나 더 적어 줘"
          value={text}
          onChange={(e) => onChange({ text: e.target.value, sections })}
          autoFocus
        />
      </div>
      {headings.length > 0 && (
        <fieldset className="field pick-list">
          <legend className="field-label">고칠 섹션</legend>
          <p className="field-hint">고르지 않으면 글 전체에서 고칩니다. 고르면 그 섹션만 바뀝니다.</p>
          {headings.map((heading, i) => (
            <SectionPick
              key={`${i}-${heading}`}
              section={i + 1}
              heading={heading}
              findings={findings.filter((v) => v.sections.includes(i + 1))}
              picked={sections.includes(i + 1)}
              onPick={pick}
            />
          ))}
        </fieldset>
      )}
    </form>
  );
}

interface SectionPickProps {
  section: number;
  heading: string;
  findings: readonly ValidationItem[];
  picked: boolean;
  onPick: (section: number, picked: boolean) => void;
}

function SectionPick({ section, heading, findings, picked, onPick }: SectionPickProps) {
  return (
    <label className="pick-row">
      <input type="checkbox" checked={picked} onChange={(e) => onPick(section, e.target.checked)} />
      <span>
        {section}. {heading}
        {findings.map(({ item, message }) => (
          <span key={item} className="pick-finding">
            {[item, message].filter(Boolean).join(": ")}
          </span>
        ))}
      </span>
    </label>
  );
}
