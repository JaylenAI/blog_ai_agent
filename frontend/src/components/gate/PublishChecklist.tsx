import { PUBLISH_CHECKLIST } from "../../constants/publish-checklist";
import type { usePublishChecklist } from "../../hooks/use-publish-checklist";
import { Icons } from "../common/Icons";

type PublishChecklistProps = Pick<
  ReturnType<typeof usePublishChecklist>,
  "checked" | "toggle"
>;

export function PublishChecklist({ checked, toggle }: PublishChecklistProps) {
  return (
    <section aria-label="발행 직전 확인">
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
