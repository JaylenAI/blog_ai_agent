import { PIPELINE_STAGES } from "../../constants/pipeline-stages";
import { formatDuration } from "../../services/format-time";
import type { ArticleRun } from "../../services/pipeline/run-state";

/** 끝난 실행의 단계별 걸린 시간. 막대는 앞 단계가 끝난 자리에서 시작한다. */
export function StageTimes({ seconds }: { seconds: ArticleRun["stageSeconds"] }) {
  const worked = PIPELINE_STAGES.filter(({ key, gate }) => !gate && seconds[key] !== undefined);
  const total = worked.reduce((sum, { key }) => sum + (seconds[key] ?? 0), 0);
  if (total === 0) return null;

  let start = 0;
  return (
    <section className="run-section">
      <h3 className="vl-section-title">
        단계별 걸린 시간 <span className="vl-count">모두 {formatDuration(total)}</span>
      </h3>
      <ul className="time-rows">
        {worked.map(({ key, name }) => {
          const spent = seconds[key] ?? 0;
          const bar = { left: `${(start / total) * 100}%`, width: `${(spent / total) * 100}%` };
          start += spent;
          return (
            <li key={key} className="time-row">
              <span>{name}</span>
              <span className="time-track">
                <span className="time-bar" style={bar} />
              </span>
              <span className="time-value">{formatDuration(spent)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
