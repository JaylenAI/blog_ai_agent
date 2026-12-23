import { VALIDATION_CATEGORIES } from "../../constants/validation-categories";
import { usePipelineGuide } from "../../hooks/use-pipeline-guide";
import type { CheckItem } from "../../types/pipeline";
import { Badge } from "../common/Badge";
import { LoadedView } from "../common/LoadedView";

const CHECKED_BY: Record<CheckItem["by"], string> = { rule: "계산", model: "Claude" };

/** 본문을 다 쓴 뒤 자동으로 검증하는 항목. */
export function EvalPanel() {
  return (
    <LoadedView loaded={usePipelineGuide()} what="검증 항목을">
      {({ checks }) => (
        <div className="sp-eval">
          <p className="sb-panel-note">
            본문을 다 쓰면 {checks.length}개 항목을 자동으로 검증하고, 기준에 못 미친 섹션은 고쳐
            씁니다. 분량과 섹션 수의 기준은 글의 형식과 길이에 따라 달라집니다.
          </p>
          {VALIDATION_CATEGORIES.map(({ key, title, note }) => {
            const items = checks.filter(({ category }) => category === key);
            return (
              <section key={key}>
                <h3 className="vl-section-title">
                  {title} <Badge>{note}</Badge>
                  <span className="vl-count">{items.length}개</span>
                </h3>
                <ul className="check-names">
                  {items.map(({ item, by }) => (
                    <li key={item}>
                      <span>{item}</span>
                      <span className="check-by">{CHECKED_BY[by]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </LoadedView>
  );
}
