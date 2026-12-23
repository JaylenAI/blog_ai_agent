import { usePipelineGuide } from "../../hooks/use-pipeline-guide";
import type { ArticleRun, SourceResult } from "../../services/pipeline/run-state";
import type { ResearchSource } from "../../types/pipeline";
import { LoadedView } from "../common/LoadedView";

interface ResearchCellsProps {
  research: ArticleRun["research"];
  /** 아직 찾는 중 */
  searching: boolean;
}

/** 자료를 찾는 곳마다 한 칸. 몇 건 찾았는지, 실패했으면 왜 실패했는지 보여 준다. */
export function ResearchCells({ research, searching }: ResearchCellsProps) {
  return (
    <LoadedView loaded={usePipelineGuide()} what="자료를 찾는 곳을">
      {({ sources }) => (
        <>
          <ul className="lib-grid">
            {sources.map((source) => (
              <ResearchCell
                key={source.id}
                source={source}
                result={research[source.id]}
                searching={searching}
              />
            ))}
          </ul>
          {sources.map(({ id, label }) => {
            const error = research[id]?.error;
            return (
              error && (
                <p key={id} className="lib-reason">
                  <strong>{label}</strong> {error}
                </p>
              )
            );
          })}
        </>
      )}
    </LoadedView>
  );
}

interface ResearchCellProps {
  source: ResearchSource;
  result: SourceResult | undefined;
  searching: boolean;
}

function ResearchCell({ source, result, searching }: ResearchCellProps) {
  const { state, text } = cellOf(result, searching);
  return (
    <li className={`lib-card ${state}`}>
      <div className="lib-name">{source.label}</div>
      <div className="lib-stat">{text}</div>
    </li>
  );
}

function cellOf(result: SourceResult | undefined, searching: boolean) {
  if (!result) return searching ? { state: "busy", text: "찾는 중" } : { state: "", text: "기록 없음" };
  if (result.error) return { state: "failed", text: "실패" };
  return { state: result.count > 0 ? "done" : "", text: `${result.count}건` };
}
