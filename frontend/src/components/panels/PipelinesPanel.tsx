import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { reasonOf } from "../../api/errors";
import { useToastStore } from "../../stores/toast-store";
import { useUIStore } from "../../stores/ui-store";
import { isStageKey, stageInfo } from "../../constants/pipeline-stages";
import { formatDateTime } from "../../services/format-time";
import { retryRun } from "../../services/pipeline/run-actions";
import { RESUMABLE } from "../../services/pipeline/run-state";
import type { PipelineRun, RunStatus } from "../../types/pipeline";
import { STATUS_LABELS } from "./shared";
import { LoadingSpinner } from "../common/LoadingSpinner";
import { ErrorState } from "../common/ErrorState";

const CANCELLABLE: ReadonlySet<RunStatus> = new Set(["pending", "running", "paused"]);

export function PipelinesPanel() {
  const addToast = useToastStore((s) => s.addToast);
  const setSidebarPanel = useUIStore((s) => s.setSidebarPanel);
  const [runs, setRuns] = useState<PipelineRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  const fetchRuns = useCallback(() => {
    setLoading(true);
    setFetchError(false);
    api.pipeline
      .listRuns(undefined, 50)
      .then((res) => {
        if (res.success && res.data) setRuns(res.data);
      })
      .catch(() => setFetchError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchRuns();
  }, [fetchRuns]);

  const handleCancel = useCallback(
    async (runId: number) => {
      try {
        await api.pipeline.cancel(runId);
        addToast({ type: "success", message: `실행 #${runId} 을 취소했습니다` });
        fetchRuns();
      } catch (err) {
        addToast({ type: "error", message: `취소하지 못했습니다: ${reasonOf(err)}` });
      }
    },
    [addToast, fetchRuns],
  );

  const handleRetry = useCallback(
    (run: PipelineRun) => {
      setSidebarPanel(null);
      void retryRun(run.article_id, run.id);
    },
    [setSidebarPanel],
  );

  if (loading) return <LoadingSpinner message="실행 이력 불러오는 중..." />;
  if (fetchError) return <ErrorState message="실행 이력을 불러올 수 없습니다." onRetry={fetchRuns} />;
  if (runs.length === 0)
    return <div className="sb-panel-empty">실행 이력이 없습니다.</div>;

  return (
    <div className="sb-panel-table-wrap">
      <table className="sb-panel-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>상태</th>
            <th>스테이지</th>
            <th>시작 시간</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id}>
              <td>#{r.id}</td>
              <td>
                <span className={`run-status run-status--${r.status}`}>
                  {STATUS_LABELS[r.status] ?? r.status}
                </span>
              </td>
              <td>{isStageKey(r.current_stage) ? stageInfo(r.current_stage).name : r.current_stage}</td>
              <td>{r.started_at ? formatDateTime(r.started_at) : "-"}</td>
              <td>
                {CANCELLABLE.has(r.status) && (
                  <button
                    className="run-cancel-btn"
                    onClick={() => handleCancel(r.id)}
                    title="실행 취소"
                  >
                    취소
                  </button>
                )}
                {RESUMABLE.has(r.status) && r.kind === "article" && (
                  <button
                    className="run-retry-btn"
                    onClick={() => handleRetry(r)}
                    title="멈춘 단계부터 이어서 하기"
                  >
                    이어서
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
