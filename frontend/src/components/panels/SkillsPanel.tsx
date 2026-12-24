import { PIPELINE_STAGES } from "../../constants/pipeline-stages";
import { Icons } from "../common/Icons";

/** 글 하나가 지나는 단계. */
export function SkillsPanel() {
  return (
    <>
      <p className="sb-panel-note">
        글 하나가 차례로 지나는 단계입니다. 자물쇠가 있는 두 단계는 사람이 확인해야 넘어갑니다.
      </p>
      <ol className="sp-skills">
        {PIPELINE_STAGES.map(({ key, num, name, desc, expected }) => (
          <li key={key} className="sp-skill-row">
            <span className="sp-skill-num">{num ?? <Icons.Lock s={11} w={2} />}</span>
            <div className="sp-skill-body">
              <div className="sp-skill-name">{name}</div>
              <div className="sp-skill-desc">
                {desc}
                {expected && ` · 보통 ${expected}`}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
