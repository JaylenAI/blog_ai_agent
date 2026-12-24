import { useCallback, useMemo, useState } from "react";
import { api } from "../../api/client";
import { useLoaded } from "../../hooks/use-loaded";
import { restoreVersion } from "../../services/article-content";
import { compareTexts, type TextDiff } from "../../services/text-diff";
import { useArticleStore } from "../../stores/article-store";
import type { ArticleVersion } from "../../types/article";
import { Button } from "../common/Button";
import { Dialog, DialogHeader } from "../common/Dialog";
import { DiffView } from "../common/DiffView";
import { EmptyState } from "../common/EmptyState";
import { LoadedView } from "../common/LoadedView";
import { tabPanelProps, Tabs } from "../common/Tabs";
import { LazyMarkdownRenderer as MarkdownRenderer } from "../editor/LazyMarkdownRenderer";

export type RestoreView = "changes" | "body";

const PANEL_ID = "restore-panel";

interface RestoreDialogProps {
  articleId: number;
  version: ArticleVersion;
  /** 그 버전을 부르는 말. */
  name: string;
  initialView: RestoreView;
  /** 글을 만드는 중이라 되돌릴 수 없다. */
  locked: boolean;
  onClose: () => void;
}

/** 되돌리면 무엇이 달라지는지 먼저 보여 주고 되돌린다. */
export function RestoreDialog(props: RestoreDialogProps) {
  const { articleId, version, name, initialView, locked, onClose } = props;
  const { version_id: versionId } = version;
  const load = useCallback(
    async () => (await api.articles.getVersionContent(articleId, versionId)) ?? "",
    [articleId, versionId],
  );
  const loaded = useLoaded(load);
  // 되돌리고 나서 창이 닫히는 동안에도 견준 것이 그대로 보인다.
  const [current] = useState(() => useArticleStore.getState().articleContent ?? "");
  const diff = useMemo(
    () => (loaded.data === null ? null : compareTexts(current, loaded.data)),
    [current, loaded.data],
  );
  const [view, setView] = useState(initialView);
  const [restoring, setRestoring] = useState(false);

  const restore = async () => {
    setRestoring(true);
    if (await restoreVersion(articleId, versionId)) onClose();
    else setRestoring(false);
  };

  return (
    <Dialog size="lg" onClose={onClose}>
      <DialogHeader note={name}>이전 본문으로 되돌리기</DialogHeader>
      <Tabs
        label="보기"
        panelId={PANEL_ID}
        items={[
          { id: "changes", label: "바뀌는 곳", badge: diff?.changes },
          { id: "body", label: "이전 본문" },
        ]}
        value={view}
        onChange={setView}
      />
      <div className="dialog-body" {...tabPanelProps(PANEL_ID, view)}>
        <LoadedView loaded={loaded} what="이 버전의 본문을">
          {(content) =>
            view === "body" ? (
              <MarkdownRenderer content={content} articleId={articleId} />
            ) : (
              diff && <Changes diff={diff} />
            )
          }
        </LoadedView>
      </div>
      <div className="dialog-foot">
        <span className="dialog-foot-note">
          {locked ? "글을 만드는 동안에는 되돌릴 수 없습니다" : "지금 본문은 버전으로 남습니다"}
        </span>
        <Button onClick={onClose}>취소</Button>
        <Button
          tone="primary"
          busy={restoring}
          disabled={locked || !diff || diff.changes === 0}
          onClick={() => void restore()}
        >
          되돌리기
        </Button>
      </div>
    </Dialog>
  );
}

function Changes({ diff }: { diff: TextDiff }) {
  if (diff.changes === 0) return <EmptyState>지금 본문과 같습니다</EmptyState>;
  return (
    <>
      <p className="diff-summary">
        <span data-kind="removed">사라지는 줄 {diff.removed.toLocaleString()}</span>
        <span data-kind="added">되살아나는 줄 {diff.added.toLocaleString()}</span>
      </p>
      <DiffView diff={diff} />
    </>
  );
}
