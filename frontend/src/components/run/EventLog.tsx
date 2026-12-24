import { useState } from "react";
import { PIPELINE } from "../../constants/ui";
import { formatClock } from "../../services/format-time";
import { lastEvent } from "../../services/pipeline/run-state";
import { eventText } from "../../services/pipeline/run-text";
import type { PipelineEvent } from "../../types/pipeline";

/** 최근에 있었던 일. 보는 동안 새로 들어온 줄은 잠깐 밝아진다. */
export function EventLog({ events }: { events: readonly PipelineEvent[] }) {
  const [seen] = useState(() => lastEvent(events)?.id ?? 0);
  const rows = events
    .flatMap((event) => {
      const text = eventText(event);
      return text === null ? [] : [{ event, text }];
    })
    .slice(-PIPELINE.LOG_ROWS);
  if (rows.length === 0) return null;

  return (
    <section className="run-section">
      <h3 className="vl-section-title">진행 기록</h3>
      <ol className="log-stream" role="log" aria-label="진행 기록">
        {rows.map(({ event, text }, i) => (
          <li key={event.id ?? i} className={event.id !== undefined && event.id > seen ? "fresh" : ""}>
            <time className="ts" dateTime={event.created_at}>
              {formatClock(event.created_at)}
            </time>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
