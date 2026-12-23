import { PUBLISH_CHECKLIST } from "../../constants/publish-checklist";
import type { usePublishChecklist } from "../../hooks/use-publish-checklist";
import { Icons } from "../common/Icons";

type PublishChecklistProps = Pick<
  ReturnType<typeof usePublishChecklist>,
  "checked" | "toggle" | "count"
>;

export function PublishChecklist({ checked, toggle, count }: PublishChecklistProps) {
  return (
    <section className="check-card" aria-label="발행 직전 확인">
      <div className="check-head">
        <span>발행 직전 확인</span>
        <span className="check-count">
          {count}/{PUBLISH_CHECKLIST.length}
        </span>
      </div>
      {PUBLISH_CHECKLIST.map((item, i) => (
        <button
          key={item}
          type="button"
          role="checkbox"
          aria-checked={Boolean(checked[i])}
          className="check-row"
          onClick={() => toggle(i)}
        >
          <span className="check-box">{checked[i] && <Icons.Check s={9} w={2.5} />}</span>
          <span>{item}</span>
        </button>
      ))}
    </section>
  );
}
