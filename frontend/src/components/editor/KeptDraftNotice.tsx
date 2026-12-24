import { useState } from "react";
import { forgetDraft, keepDraft, keptDraft } from "../../services/drafts";
import { formatDateTime } from "../../services/format-time";
import { useUIStore } from "../../stores/ui-store";
import { Button } from "../common/Button";

/** 저장하지 않고 닫은 수정이 남아 있으면 이어서 쓸지 묻는다. */
export function KeptDraftNotice({ articleId, content }: { articleId: number; content: string }) {
  const setEditDraft = useUIStore((s) => s.setEditDraft);
  const [draft] = useState(() => keptDraft(articleId));
  const [removed, setRemoved] = useState(false);
  if (!draft || draft.text === content) return null;

  if (removed) {
    return (
      <div className="draft-notice" role="status">
        <p>저장하지 않은 수정을 지웠습니다</p>
        <div className="draft-notice-actions">
          <Button
            size="sm"
            onClick={() => {
              keepDraft(articleId, draft);
              setRemoved(false);
            }}
          >
            되돌리기
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="draft-notice" role="status">
      <p>
        저장하지 않은 수정이 있습니다 · {formatDateTime(draft.at)}
        {draft.base !== content && (
          <span className="draft-notice-warn">
            그 뒤에 본문이 바뀌었습니다. 이어서 저장하면 지금 본문은 히스토리 탭에 남습니다.
          </span>
        )}
      </p>
      <div className="draft-notice-actions">
        <Button
          size="sm"
          tone="ghost"
          onClick={() => {
            forgetDraft(articleId);
            setRemoved(true);
          }}
        >
          지우기
        </Button>
        <Button size="sm" onClick={() => setEditDraft(articleId, draft.text)}>
          이어서 쓰기
        </Button>
      </div>
    </div>
  );
}
