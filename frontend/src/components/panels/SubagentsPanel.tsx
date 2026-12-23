import { usePipelineGuide } from "../../hooks/use-pipeline-guide";
import { LoadedView } from "../common/LoadedView";

/** 자료를 찾는 곳. */
export function SubagentsPanel() {
  return (
    <LoadedView loaded={usePipelineGuide()} what="자료를 찾는 곳을">
      {({ sources, min_references: least }) => (
        <div className="sp-cards">
          <p className="sb-panel-note">
            자료 조사 단계에서 {sources.length}곳을 동시에 찾습니다. 모두 합쳐 {least}건이 안 되면
            글을 쓰지 않고 멈춥니다.
          </p>
          {sources.map(({ id, label, description }) => (
            <div key={id} className="sp-card">
              <div className="sp-card-name">{label}</div>
              <div className="sp-card-desc">{description}</div>
            </div>
          ))}
        </div>
      )}
    </LoadedView>
  );
}
