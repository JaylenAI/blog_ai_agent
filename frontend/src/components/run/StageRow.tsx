import type { ReactNode } from "react";
import { useJustDone } from "../../hooks/use-just-done";
import { formatDuration } from "../../services/format-time";
import type { StageProgress } from "../../services/pipeline/stage-rows";
import { DoneMark } from "../common/DoneMark";
import { Icons } from "../common/Icons";
import { Elapsed } from "./Elapsed";

interface StageRowProps extends StageProgress {
  startedAt: string | null;
  /** 실제로 일한 시간(초). 아직 모르면 없다. */
  seconds: number | undefined;
  children?: ReactNode;
}

/** 단계 하나 — 어디까지 왔고 얼마나 걸렸는지. */
export function StageRow({ stage, state, startedAt, seconds, children }: StageRowProps) {
  const { name, desc, expected, num, gate } = stage;
  const done = state === "done";
  const justDone = useJustDone(done);
  const className = ["pl-stage", state, gate && "gate"].filter(Boolean).join(" ");

  return (
    <li className={className} aria-current={state === "active" ? "step" : undefined}>
      <span className="pl-icon">
        {done ? (
          <DoneMark s={11} just={justDone} />
        ) : gate ? (
          <Icons.Lock s={10} w={2} />
        ) : (
          <span className="pl-num">{num}</span>
        )}
      </span>
      <div className="pl-title">
        {name}
        {!gate && (
          <span className="pl-time">
            {state === "active" && startedAt && <Elapsed since={startedAt} />}
            {(done || state === "error") && seconds !== undefined && formatDuration(seconds)}
          </span>
        )}
      </div>
      <div className="pl-meta">
        {desc}
        {expected && !done && ` · 보통 ${expected}`}
      </div>
      {children && <div className="pl-detail">{children}</div>}
    </li>
  );
}
