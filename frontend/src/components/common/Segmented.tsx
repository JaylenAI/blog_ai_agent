import { useSlidingMark } from "../../hooks/use-sliding-mark";

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (id: T) => void;
}

/** 둘에서 넷 가운데 하나를 고르는 묶음 버튼. */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  const list = useSlidingMark<HTMLDivElement>(value);
  return (
    <div ref={list} className="segmented" role="group" aria-label={label}>
      {options.map(({ id, label: name }) => (
        <button
          key={id}
          type="button"
          className="segment"
          aria-pressed={id === value}
          onClick={() => onChange(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
