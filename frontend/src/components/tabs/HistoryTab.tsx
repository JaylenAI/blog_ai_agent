import { useCallback, useState } from "react";
import { api } from "../../api/client";
import { dataOf } from "../../api/response";
import { useLoaded } from "../../hooks/use-loaded";
import { restoreVersion } from "../../services/article-content";
import { formatDateTime } from "../../services/format-time";
import { isBusy } from "../../services/pipeline/run-state";
import { useArticleStore } from "../../stores/article-store";
import { useActiveRun } from "../../stores/pipeline-store";
import type { ArticleVersion } from "../../types/article";
import { Button, IconButton } from "../common/Button";
import { ConfirmModal } from "../common/ConfirmModal";
import { EmptyState } from "../common/EmptyState";
import { Icons } from "../common/Icons";
import { LoadedView } from "../common/LoadedView";
import { Presence } from "../common/Presence";

const PREVIEW_CHARS = 500;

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
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState<ArticleVersion | null>(null);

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
              const { version_id: id } = version;
              const open = previewId === id;
              return (
                <div key={id} className="history-row">
                  <div className="history-info">
                    <div className="history-time">{formatDateTime(version.timestamp)}</div>
                    <div className="history-meta">{version.word_count.toLocaleString()}자</div>
                  </div>
                  <div className="history-actions">
                    <IconButton
                      label={`${describe(version)} 미리보기`}
                      tip="미리보기"
                      aria-expanded={open}
                      onClick={() => setPreviewId(open ? null : id)}
                    >
                      <Icons.Eye s={14} />
                    </IconButton>
                    <Button
                      size="sm"
                      mood="accent"
                      aria-label={`${describe(version)} 버전으로 되돌리기`}
                      disabled={writing}
                      onClick={() => setRestoring(version)}
                    >
                      되돌리기
                    </Button>
                  </div>
                  {open && <Preview articleId={articleId} versionId={id} />}
                </div>
              );
            })}
            <Presence>
              {restoring && (
                <ConfirmModal
                  title="이전 본문으로 되돌리기"
                  message={`${describe(restoring)} 본문으로 되돌립니다. 지금 본문은 버전으로 남습니다.`}
                  confirmLabel="되돌리기"
                  onConfirm={() => {
                    void restoreVersion(articleId, restoring.version_id);
                    setRestoring(null);
                  }}
                  onCancel={() => setRestoring(null)}
                />
              )}
            </Presence>
          </>
        )
      }
    </LoadedView>
  );
}

function Preview({ articleId, versionId }: { articleId: number; versionId: string }) {
  const load = useCallback(
    async () => (await api.articles.getVersionContent(articleId, versionId)) ?? "",
    [articleId, versionId],
  );
  return (
    <div className="history-preview">
      <LoadedView loaded={useLoaded(load)} what="이 버전의 본문을">
        {(content) =>
          content.length > PREVIEW_CHARS ? `${content.slice(0, PREVIEW_CHARS)}…` : content
        }
      </LoadedView>
    </div>
  );
}
