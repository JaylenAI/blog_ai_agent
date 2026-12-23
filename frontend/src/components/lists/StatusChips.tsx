interface Chip {
  id: string;
  label: string;
  /** 아직 세지 못했으면 비워 둔다. */
  count?: number;
}

interface StatusChipsProps {
  chips: readonly Chip[];
  total?: number;
  chosen: readonly string[];
  onChange: (chosen: readonly string[]) => void;
}

/** 상태로 거르는 단추. 여럿을 함께 고를 수 있고, 하나도 고르지 않으면 전체다. */
export function StatusChips({ chips, total, chosen, onChange }: StatusChipsProps) {
  const toggle = (id: string) =>
    onChange(chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id]);

  return (
    <div className="chips" role="group" aria-label="상태로 거르기">
      <ChipButton label="전체" count={total} pressed={chosen.length === 0} onClick={() => onChange([])} />
      {chips.map(({ id, label, count }) => (
        <ChipButton
          key={id}
          label={label}
          count={count}
          pressed={chosen.includes(id)}
          onClick={() => toggle(id)}
        />
      ))}
    </div>
  );
}

interface ChipButtonProps {
  label: string;
  count?: number;
  pressed: boolean;
  onClick: () => void;
}

function ChipButton({ label, count, pressed, onClick }: ChipButtonProps) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick}>
      {label}
      {count !== undefined && <span className="chip-count">{count.toLocaleString()}</span>}
    </button>
  );
}
