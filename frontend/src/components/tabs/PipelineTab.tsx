import { useActiveRun, usePipelineStore } from "../../stores/pipeline-store";
import { useAppStore } from "../../stores/app-store";
import { Icons } from "../common/Icons";
import { PIPELINE_STAGES, type StageKey } from "../../constants/pipeline-stages";
import { isBusy, waitingGate } from "../../services/pipeline/run-state";

function formatTimestamp(ts: string): string {
  try {
    const d = new Date(ts);
    const h = String(d.getHours()).padStart(2, "0");
    const m = String(d.getMinutes()).padStart(2, "0");
    const s = String(d.getSeconds()).padStart(2, "0");
    return `${h}:${m}:${s}`;
  } catch {
    return "";
  }
}

function LibrarianCards() {
  const { events } = useActiveRun();
  const librarians = [
    { id: "official", name: "librarian-official" },
    { id: "github", name: "librarian-github" },
    { id: "blog-en", name: "librarian-blog-en" },
    { id: "blog-kr", name: "librarian-blog-kr" },
  ] as const;

  return (
    <div className="lib-grid">
      {librarians.map((l) => {
        const completeEvent = events.find(
          (e) =>
            e.event_type === "stage_complete" &&
            e.stage === "researcher" &&
            e.data?.librarian === l.id,
        );
        const done = Boolean(completeEvent);
        const count =
          (completeEvent?.data?.reference_count as number | undefined) ??
          0;

        return (
          <div
            key={l.id}
            className={`lib-card ${done ? "done" : "busy"}`}
          >
            <div className="lib-name">{l.name}</div>
            <div className="lib-stat">
              {done ? `${count}건 · OK` : "수집 중…"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function EventLog() {
  const { events } = useActiveRun();
  const recentEvents = events.slice(-7);

  if (recentEvents.length === 0) return null;

  return (
    <div className="log-stream">
      {recentEvents.map((e, i) => {
        const ts = e.data?.timestamp as string | undefined;
        const timeStr = ts ? formatTimestamp(ts) : "";

        return (
          <div key={i}>
            {timeStr && <span className="ts">{timeStr}</span>}
            <span className="tag">{e.stage.toUpperCase()}</span>
            <span
              className={
                e.event_type === "stage_complete" ? "ok" : ""
              }
            >
              {e.message}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function GenerateProgress() {
  const { sectionProgress: progress } = useActiveRun();

  if (!progress || progress.totalSections === 0) return null;

  const pct = Math.round(
    (progress.completedSections / progress.totalSections) * 100,
  );

  return (
    <div style={{ marginTop: 4 }}>
      <div className="pl-meta">
        {progress.status === "writing" ? (
          <span>
            섹션 {progress.currentSection}/{progress.totalSections} 작성 중
            {progress.currentHeading && ` · ${progress.currentHeading}`}
          </span>
        ) : (
          <span>
            섹션 {progress.completedSections}/{progress.totalSections} 완료
            {progress.currentHeading && ` · ${progress.currentHeading}`}
          </span>
        )}
      </div>
      <div
        style={{
          marginTop: 4,
          height: 4,
          borderRadius: 2,
          background: "var(--bg-tertiary, #2a2a2a)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: 2,
            background: "var(--accent, #60a5fa)",
            transition: "width 0.3s ease",
          }}
        />
      </div>
    </div>
  );
}

function ValidateInline() {
  const validationSummary = usePipelineStore(
    (s) => s.validationSummary,
  );
  if (!validationSummary) return null;

  return (
    <div className="validate-grid" style={{ marginTop: 6 }}>
      <div className="vstat pass">
        <div className="label">PASS</div>
        <div className="value" style={{ fontSize: 16 }}>
          {validationSummary.passed}
        </div>
      </div>
      <div className="vstat warn">
        <div className="label">WARN</div>
        <div className="value" style={{ fontSize: 16 }}>
          {validationSummary.failed}
        </div>
      </div>
      <div className="vstat">
        <div className="label">점수</div>
        <div className="value" style={{ fontSize: 16 }}>
          {Math.round(validationSummary.score * 100)}%
        </div>
      </div>
    </div>
  );
}

export function PipelineTab() {
  const run = useActiveRun();
  const articleId = useAppStore((s) => s.activeArticle?.id);
  const openGateModal = useAppStore((s) => s.openGateModal);
  const gateModal = useAppStore((s) => s.gateModal);
  const pendingGate = waitingGate(run);
  const { runId } = run;

  const completedStages = new Set<string>();
  for (const e of run.events) {
    if (e.event_type === "stage_start") completedStages.delete(e.stage);
    if (e.event_type === "stage_complete" && !e.data?.librarian) completedStages.add(e.stage);
  }
  const currentIndex = PIPELINE_STAGES.findIndex((s) => s.key === run.stage);

  const stageState = (key: StageKey, index: number) => {
    if (run.stage === key && !completedStages.has(key)) {
      if (run.status === "failed") return "error";
      if (isBusy(run) || pendingGate === key) return "active";
      if (run.status === "completed") return "done";
    }
    // 검수 단계는 완료 이벤트를 보내지 않는다 — 뒤 단계로 넘어갔으면 통과한 것이다.
    if (completedStages.has(key) || (currentIndex >= 0 && index < currentIndex)) return "done";
    return "queued";
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        {PIPELINE_STAGES.map((p, index) => {
          const state = stageState(p.key, index);
          const cls = [
            "pl-stage",
            state,
            p.gate ? "gate" : "",
            state === "done" && p.gate ? "passed" : "",
          ]
            .filter(Boolean)
            .join(" ");

          const isPending = pendingGate === p.key;

          return (
            <div key={p.key} className={cls}>
              <span className="pl-icon">
                {state === "done" ? (
                  <Icons.Check s={11} w={2.5} />
                ) : p.gate ? (
                  <Icons.Lock s={10} w={2} />
                ) : (
                  <span style={{ fontSize: 10, fontWeight: 700 }}>
                    {p.num ?? "·"}
                  </span>
                )}
              </span>
              <div className="pl-title">
                {p.num && (
                  <span className="step">Stage {p.num}</span>
                )}
                <span>{p.name}</span>
              </div>
              <div className="pl-meta">
                {p.desc} · {p.expected}
              </div>

              {pendingGate && isPending && runId !== null && articleId !== undefined && (
                <div
                  className="pl-detail"
                  style={{ display: "block" }}
                >
                  <button
                    className="btn primary"
                    style={{
                      width: "100%",
                      justifyContent: "center",
                    }}
                    onClick={() =>
                      openGateModal({ gate: pendingGate, runId, articleId })
                    }
                    disabled={gateModal !== null}
                  >
                    <Icons.Eye s={13} />{" "}
                    {p.key === "gate_one"
                      ? "아웃라인 검수 열기"
                      : "최종 검수 열기"}
                  </button>
                </div>
              )}

              {state === "active" && p.key === "researcher" && (
                <div
                  className="pl-detail"
                  style={{ display: "block" }}
                >
                  <LibrarianCards />
                  <EventLog />
                </div>
              )}

              {state === "active" && p.key === "generator" && (
                <div
                  className="pl-detail"
                  style={{ display: "block" }}
                >
                  <GenerateProgress />
                </div>
              )}

              {(state === "active" || state === "done") &&
                p.key === "validator" && (
                  <div
                    className="pl-detail"
                    style={{
                      display:
                        state === "active" ? "block" : undefined,
                    }}
                  >
                    <ValidateInline />
                  </div>
                )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
