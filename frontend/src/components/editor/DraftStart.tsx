import { useWritingOptions } from "../../hooks/use-writing-options";
import { startRun } from "../../services/pipeline/run-actions";
import type { Article } from "../../types/article";
import { StartForm } from "./StartForm";

/** 주제만 있고 아직 한 번도 쓰지 않은 글. 여기서 바로 시작한다. */
export function DraftStart({ article: { id, topic } }: { article: Article }) {
  const writing = useWritingOptions(topic);
  return (
    <StartForm topic={topic} writing={writing} onStart={(options) => startRun(id, options)}>
      <h2 className="draft-start-title">아직 쓰지 않은 글입니다</h2>
    </StartForm>
  );
}
