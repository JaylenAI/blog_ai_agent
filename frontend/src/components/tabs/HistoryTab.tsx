import { useCallback, useState } from "react";
import { api } from "../../api/client";
import { dataOf } from "../../api/response";
import { useLoaded } from "../../hooks/use-loaded";
import { formatDateTime } from "../../services/format-time";
import { isBusy } from "../../services/pipeline/run-state";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import type { ArticleVersion } from "../../types/article";
import { Button, IconButton } from "../common/Button";
import { EmptyState } from "../common/EmptyState";
import { Icons } from "../common/Icons";
import { LoadedView } from "../common/LoadedView";
import { Presence } from "../common/Presence";
import { RestoreDialog, type RestoreView } from "./RestoreDialog";

function describe({ timestamp, word_count }: ArticleVersion): string {
  return `${formatDateTime(timestamp)} · ${word_count.toLocaleString()}자`;
}

export function HistoryTab() {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  if (articleId === undefined) {
    return <EmptyState>글을 열면 저장된 버전이 보입니다</EmptyState>;
  }
  return <Versions key={articleId} articleId={articleId} />;
}

function Versions({ articleId }: { articleId: number }) {
  const load = useCallback(() => dataOf(api.articles.listVersions(articleId)), [articleId]);
  const versions = useLoaded(
    load,
    useArticleStore((s) => s.revision),
  );
  const writing = isBusy(useActiveRun());
  const [opened, setOpened] = useState<{ version: ArticleVersion; view: RestoreView } | null>(null);

  return (
    <LoadedView loaded={versions} what="저장된 버전을">
      {(list) =>
        list.length === 0 ? (
          <EmptyState>
            저장된 버전이 없습니다. 본문을 고쳐 저장하면 그 전 본문이 여기에 남습니다.
          </EmptyState>
        ) : (
          <>
            <p className="history-summary">
              고치기 전 본문 <strong>{list.length}개</strong>
              {writing && " · 글을 만드는 동안에는 되돌릴 수 없습니다"}
            </p>
            {list.map((version) => {
              const name = describe(version);
              return (
                <div key={version.version_id} className="history-row">
                  <div className="history-info">
                    <div className="history-time">{formatDateTime(version.timestamp)}</div>
                    <div className="history-meta">{version.word_count.toLocaleString()}자</div>
                  </div>
                  <div className="history-actions">
                    <IconButton
                      label={`${name} 미리보기`}
                      tip="미리보기"
                      onClick={() => setOpened({ version, view: "body" })}
                    >
                      <Icons.Eye s={14} />
                    </IconButton>
                    <Button
                      size="sm"
                      mood="accent"
                      aria-label={`${name} 버전으로 되돌리기`}
                      disabled={writing}
                      onClick={() => setOpened({ version, view: "changes" })}
                    >
                      되돌리기
                    </Button>
                  </div>
                </div>
              );
            })}
            <Presence>
              {opened && (
                <RestoreDialog
                  key={`${opened.version.version_id}:${opened.view}`}
                  articleId={articleId}
                  version={opened.version}
                  name={describe(opened.version)}
                  initialView={opened.view}
                  locked={writing}
                  onClose={() => setOpened(null)}
                />
              )}
            </Presence>
          </>
        )
      }
    </LoadedView>
  );
}
