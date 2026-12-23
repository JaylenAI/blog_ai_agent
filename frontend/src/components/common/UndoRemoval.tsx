import type { SyntheticEvent } from "react";
import { REMOVAL_DELAY_MS } from "../../constants/ui";
import { holdRemoval, undoRemoval } from "../../services/removals";
import { articleTitle } from "../../stores/article-store";
import type { Removal } from "../../stores/removal-store";
import { Button } from "./Button";

const PHASE_TEXT: Record<Removal["phase"], string> = {
  waiting: `${REMOVAL_DELAY_MS / 1000}초 뒤에 지웁니다`,
  held: "지우기를 멈췄습니다",
  gone: "지웠습니다",
};

/** 지우기로 한 글의 자리. 정말 지우기 전까지 되돌릴 수 있다. */
export function UndoRemoval({ removal, autoFocus }: { removal: Removal; autoFocus: boolean }) {
  const { article, phase } = removal;
  // 자판으로 와 있거나 마우스를 올려 둔 동안에는 기다린다.
  const watch = (e: SyntheticEvent) => {
    const held = e.currentTarget.matches(":hover, :focus-visible");
    if (held !== (phase === "held")) holdRemoval(removal, held);
  };

  return (
    <div className="undo-removal" role="status">
      <span className="undo-title">{articleTitle(article)}</span>
      <span className="undo-phase">{PHASE_TEXT[phase]}</span>
      {phase !== "gone" && (
        <Button
          size="sm"
          autoFocus={autoFocus}
          onClick={() => undoRemoval(removal)}
          onPointerEnter={watch}
          onPointerLeave={watch}
          onFocus={watch}
          onBlur={watch}
        >
          되돌리기
        </Button>
      )}
    </div>
  );
}
