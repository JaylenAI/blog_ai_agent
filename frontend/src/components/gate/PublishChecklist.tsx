import { useJustDone } from "../../hooks/use-just-done";
import type { PublishChecklistState } from "../../hooks/use-publish-checklist";
import type { PublishCheck } from "../../types/pipeline";
import { DoneMark } from "../common/DoneMark";
import { LoadedView } from "../common/LoadedView";

type PublishChecklistProps = Pick<PublishChecklistState, "guide" | "checked" | "toggle">;

/** 규칙이나 모델이 잴 수 없어 사람이 직접 보는 것. */
export function PublishChecklist({ guide, checked, toggle }: PublishChecklistProps) {
  return (
    <section aria-label="발행 확인">
      <p className="gate-lead">자동으로 잴 수 없는 것들입니다. 직접 보고 하나씩 눌러 주세요.</p>
      <LoadedView loaded={guide} what="확인할 항목을">
        {({ publish_checklist: items }) =>
          items.map((item) => (
            <CheckRow
              key={item.id}
              item={item}
              checked={checked.includes(item.id)}
              onToggle={() => toggle(item.id)}
            />
          ))
        }
      </LoadedView>
    </section>
  );
}

interface CheckRowProps {
  item: PublishCheck;
  checked: boolean;
  onToggle: () => void;
}

function CheckRow({ item: { label, hint }, checked, onToggle }: CheckRowProps) {
  const just = useJustDone(checked);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      aria-description={hint}
      className="check-row"
      onClick={onToggle}
    >
      <span className="check-box">{checked && <DoneMark s={11} just={just} />}</span>
      <span>
        <span className="check-label">{label}</span>
        <span className="check-hint">{hint}</span>
      </span>
    </button>
  );
}
