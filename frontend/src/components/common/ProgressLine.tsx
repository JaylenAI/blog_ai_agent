interface ProgressLineProps {
  text: string;
  done: number;
  total: number;
}

/** 한 줄 설명과 진행 막대 */
export function ProgressLine({ text, done, total }: ProgressLineProps) {
  return (
    <div>
      <div className="pl-meta">{text}</div>
      <div
        className="progress-track"
        role="progressbar"
        aria-label={text}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="progress-fill" style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </div>
    </div>
  );
}
