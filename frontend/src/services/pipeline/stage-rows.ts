import { PIPELINE_STAGES, type PipelineStage, type StageKey } from "../../constants/pipeline-stages";
import { isBusy, waitingGate, type ArticleRun } from "./run-state";

export type StageState = "queued" | "active" | "done" | "error";

export interface StageProgress {
  stage: PipelineStage;
  state: StageState;
}

function finishedStages(run: ArticleRun): ReadonlySet<string> {
  const finished = new Set<string>();
  for (const { event_type: type, stage } of run.events) {
    if (type === "stage_start") finished.delete(stage);
    if (type === "stage_complete") finished.add(stage);
  }
  return finished;
}

/** 단계마다 어디까지 왔는지. */
export function stageProgress(run: ArticleRun): readonly StageProgress[] {
  const finished = finishedStages(run);
  const current = PIPELINE_STAGES.findIndex(({ key }) => key === run.stage);

  const stateOf = (key: StageKey, index: number): StageState => {
    if (index === current && !finished.has(key)) {
      if (run.status === "failed" || run.status === "interrupted") return "error";
      if (isBusy(run) || waitingGate(run) === key) return "active";
      if (run.status === "completed") return "done";
    }
    // 검수 단계는 완료 이벤트를 보내지 않는다 — 뒤 단계로 넘어갔으면 통과한 것이다.
    return finished.has(key) || index < current ? "done" : "queued";
  };
  return PIPELINE_STAGES.map((stage, index) => ({ stage, state: stateOf(stage.key, index) }));
}
