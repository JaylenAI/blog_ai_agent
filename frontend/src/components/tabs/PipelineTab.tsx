import type { GateKey, StageKey } from "../../constants/pipeline-stages";
import { isBusy, waitingGate, type ArticleRun } from "../../services/pipeline/run-state";
import { sectionText } from "../../services/pipeline/run-text";
import { stageProgress, type StageState } from "../../services/pipeline/stage-rows";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun, useValidation } from "../../stores/pipeline-store";
import { Button } from "../common/Button";
import { Icons } from "../common/Icons";
import { ProgressLine } from "../common/ProgressLine";
import { ConnectionLine } from "../run/ConnectionLine";
import { EventLog } from "../run/EventLog";
import { ResearchCells } from "../run/ResearchCells";
import { StageRow } from "../run/StageRow";
import { StageTimes } from "../run/StageTimes";
import { RewriteProgressLine } from "../validation/RewriteProgressLine";
import { ValidationStats } from "../validation/ValidationStats";

/** 연 글을 만드는 과정. */
export function PipelineTab() {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  const run = useActiveRun();
  // 글이나 실행이 바뀌면 새로 그린다. 지난 일을 방금 일어난 것처럼 보이지 않게 한다.
  return <RunProgress key={`${articleId}:${run.runId}`} articleId={articleId} run={run} />;
}

interface RunProgressProps {
  articleId: number | undefined;
  run: ArticleRun;
}

function RunProgress({ articleId, run }: RunProgressProps) {
  const ended = !isBusy(run) && waitingGate(run) === null;
  return (
    <>
      <ConnectionLine reconnecting={isBusy(run) && run.reconnecting} />
      <ol className="pl-stages">
        {stageProgress(run).map(({ stage, state }) => (
          <StageRow
            key={stage.key}
            stage={stage}
            state={state}
            startedAt={run.status === "running" ? run.stageStartedAt : null}
            seconds={run.stageSeconds[stage.key]}
          >
            {stageDetail(stage.key, state, run, articleId)}
          </StageRow>
        ))}
      </ol>
      {ended && <StageTimes seconds={run.stageSeconds} />}
      <EventLog events={run.events} />
    </>
  );
}

/** 단계 아래에 펼쳐 보이는 것. 없으면 null. */
function stageDetail(
  key: StageKey,
  state: StageState,
  run: ArticleRun,
  articleId: number | undefined,
) {
  const active = state === "active";
  if (key === "researcher") {
    const failed = Object.values(run.research).some(({ error }) => error);
    return active || failed ? <ResearchCells research={run.research} searching={active} /> : null;
  }
  if (!active || articleId === undefined) return null;
  switch (key) {
    case "gate_one":
    case "gate_two":
      return <OpenGate gate={key} runId={run.runId} articleId={articleId} />;
    case "generator":
      return <SectionLine progress={run.sectionProgress} />;
    case "validator":
      return <ValidatorDetail articleId={articleId} rewrite={run.rewrite} />;
    default:
      return null;
  }
}

interface OpenGateProps {
  gate: GateKey;
  runId: number | null;
  articleId: number;
}

function OpenGate({ gate, runId, articleId }: OpenGateProps) {
  const openGateModal = useArticleStore((s) => s.openGateModal);
  const opened = useArticleStore((s) => s.gateModal !== null);
  if (runId === null) return null;
  return (
    <Button
      tone="primary"
      icon={<Icons.Eye s={13} />}
      onClick={() => openGateModal({ gate, runId, articleId })}
      disabled={opened}
    >
      {gate === "gate_one" ? "아웃라인 검수 열기" : "최종 검수 열기"}
    </Button>
  );
}

function SectionLine({ progress }: { progress: ArticleRun["sectionProgress"] }) {
  if (!progress || progress.totalSections === 0) return null;
  const { completedSections, totalSections } = progress;
  return <ProgressLine text={sectionText(progress)} done={completedSections} total={totalSections} />;
}

function ValidatorDetail({ articleId, rewrite }: { articleId: number; rewrite: ArticleRun["rewrite"] }) {
  const report = useValidation(articleId)?.report;
  return (
    <>
      {rewrite && <RewriteProgressLine rewrite={rewrite} />}
      {report && <ValidationStats summary={report.summary} compact />}
    </>
  );
}
