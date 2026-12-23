import { useCallback } from "react";
import { isStageKey, stageInfo } from "../../constants/pipeline-stages";
import { RUN_KIND, RUN_STATUS, RUN_STATUS_GROUPS } from "../../constants/run-status";
import { statusesOf } from "../../constants/status";
import { LIST_VIEWS } from "../../constants/views";
import { useListFrame, useSteadyPage } from "../../hooks/use-list-frame";
import { useRowMotion } from "../../hooks/use-row-motion";
import { useRunList } from "../../hooks/use-run-list";
import { openArticle, showArticle } from "../../services/article-actions";
import { formatDateTime, formatDuration } from "../../services/format-time";
import { cancelRun, continueRun } from "../../services/pipeline/run-actions";
import { articlePlace } from "../../services/place";
import { useArticleStore } from "../../stores/article-store";
import { EMPTY_RUN_FILTER, useListStore } from "../../stores/list-store";
import type { PipelineRunListItem, RunStatus } from "../../types/pipeline";
import { Button } from "../common/Button";
import { ListNotice } from "../common/ListNotice";
import { PlaceLink } from "../common/PlaceLink";
import { ListFrame } from "./ListFrame";
import { StatusBadge } from "./StatusBadge";
import { StatusChips } from "./StatusChips";

const CANCELLABLE: ReadonlySet<RunStatus> = new Set(["pending", "running", "paused"]);

/** 지금까지 돌린 모든 실행. 도는 것은 멈추고 멈춘 것은 이어 간다. */
export function RunsView() {
  const size = useListFrame();
  const { groups, page } = useListStore((s) => s.runs);
  const filterRuns = useListStore((s) => s.filterRuns);
  const list = useRunList(
    size.limit === null
      ? null
      : { status: statusesOf(RUN_STATUS_GROUPS, groups), page, limit: size.limit },
  );
  const goTo = useCallback((next: number) => filterRuns({ page: next }), [filterRuns]);
  useSteadyPage(list, { page, limit: size.limit, onPage: goTo });

  return (
    <ListFrame
      size={size}
      title={LIST_VIEWS.runs}
      filters={
        <StatusChips
          chips={RUN_STATUS_GROUPS}
          chosen={groups}
          onChange={(chosen) => filterRuns({ groups: chosen })}
        />
      }
      list={list}
      page={page}
      unit="건"
      onPage={goTo}
    >
      <ListNotice
        list={list}
        what="실행 기록을"
        empty={
          groups.length > 0 ? (
            <>
              <p>조건에 맞는 실행이 없습니다</p>
              <Button onClick={() => filterRuns(EMPTY_RUN_FILTER)}>조건 지우기</Button>
            </>
          ) : (
            <>
              <p>아직 글을 만든 적이 없습니다</p>
              <Button tone="primary" onClick={() => showArticle(null)}>
                새 글 만들기
              </Button>
            </>
          )
        }
      />
      {list.data && list.data.items.length > 0 && <RunTable runs={list.data.items} />}
    </ListFrame>
  );
}

function RunTable({ runs }: { runs: readonly PipelineRunListItem[] }) {
  const body = useRowMotion(runs);
  return (
    <table className="list-table">
      <thead>
        <tr>
          <th>글</th>
          <th className="col-status">상태</th>
          <th className="col-stage">단계</th>
          <th className="col-kind">종류</th>
          <th className="col-date">시작</th>
          <th className="col-number">걸린 시간</th>
          <th className="col-actions wide">
            <span className="sr-only">동작</span>
          </th>
        </tr>
      </thead>
      <tbody ref={body}>
        {runs.map((run) => (
          <tr key={run.id}>
            <td className="col-main">
              <PlaceLink
                place={articlePlace(run.article_id)}
                className="list-link"
                onOpen={() => void openArticle(run.article_id)}
              >
                {run.article_title}
              </PlaceLink>
              {run.error_message && <p className="list-excerpt">{run.error_message}</p>}
            </td>
            <td className="col-status">
              <StatusBadge {...RUN_STATUS[run.status]} />
            </td>
            <td className="col-stage">
              {isStageKey(run.current_stage) ? stageInfo(run.current_stage).name : "–"}
            </td>
            <td className="col-kind">{RUN_KIND[run.kind]}</td>
            <td className="col-date">{run.started_at ? formatDateTime(run.started_at) : "–"}</td>
            <td className="col-number">
              {run.duration_seconds === null ? "–" : formatDuration(run.duration_seconds)}
            </td>
            <td className="col-actions wide">
              <RunAction run={run} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RunAction({ run }: { run: PipelineRunListItem }) {
  const markArticlesChanged = useArticleStore((s) => s.markArticlesChanged);
  const cancel = async () => {
    if (await cancelRun(run.article_id, run.id)) markArticlesChanged();
  };

  if (CANCELLABLE.has(run.status)) {
    return (
      <Button
        size="sm"
        aria-label={`「${run.article_title}」 실행 취소`}
        onClick={() => void cancel()}
      >
        취소
      </Button>
    );
  }
  if (run.resumable) {
    return (
      <Button
        size="sm"
        tip="멈춘 단계부터 이어서 하기"
        aria-label={`「${run.article_title}」 이어서 하기`}
        onClick={() => void continueRun(run.article_id, run.id)}
      >
        이어서
      </Button>
    );
  }
  return null;
}
