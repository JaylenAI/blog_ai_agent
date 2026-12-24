import { flushSync } from "react-dom";
import { VALIDATION_CATEGORIES } from "../../constants/validation-categories";
import { jumpToSection } from "../../services/sections";
import { useArticleStore } from "../../stores/article-store";
import { useUIStore } from "../../stores/ui-store";
import type { ValidationItem } from "../../types/pipeline";
import { Badge } from "../common/Badge";
import { EmptyState } from "../common/EmptyState";
import { ValidationOverview } from "../validation/ValidationOverview";
import { ValidationRow } from "../validation/ValidationRow";
import { ValidationView } from "../validation/ValidationView";

/** 본문에서 그 섹션을 보여 준다. 서랍으로 열었으면 먼저 닫아야 본문이 보인다. */
function showInArticle(section: number): void {
  flushSync(() => useUIStore.getState().closeDrawer());
  jumpToSection(document.querySelector(".editor .markdown-body"), section);
}

export function ValidationTab() {
  const articleId = useArticleStore((s) => s.activeArticle?.id);
  // 고치는 중에는 본문 대신 편집 칸이 보인다.
  const editing = useUIStore((s) => articleId !== undefined && s.editDrafts[articleId] !== undefined);
  const onSection = editing ? undefined : showInArticle;

  if (articleId === undefined) {
    return <EmptyState>글을 열면 검증 결과가 보입니다</EmptyState>;
  }
  return (
    <ValidationView articleId={articleId}>
      {(report, just) => (
        <>
          <ValidationOverview articleId={articleId} report={report} just={just} onSection={onSection} />
          {VALIDATION_CATEGORIES.map(({ key, ...category }) => (
            <Category
              key={key}
              {...category}
              items={report.validations.filter((v) => v.category === key)}
              onSection={onSection}
            />
          ))}
        </>
      )}
    </ValidationView>
  );
}

interface CategoryProps {
  title: string;
  note: string;
  items: readonly ValidationItem[];
  onSection?: (section: number) => void;
}

/** 분류 하나. 고칠 것은 늘 보이고 통과한 것은 접어 둔다. */
function Category({ title, note, items, onSection }: CategoryProps) {
  if (items.length === 0) return null;
  const failed = items.filter((v) => !v.passed);
  const passed = items.filter((v) => v.passed);
  return (
    <section className="vl-section" aria-label={title}>
      <h3 className="vl-section-title">
        {title} <Badge>{note}</Badge>
        <span className="vl-count">
          {passed.length}/{items.length}
        </span>
      </h3>
      {failed.map((v, i) => (
        <ValidationRow key={`${v.item}-${i}`} item={v} onSection={onSection} />
      ))}
      {passed.length > 0 && (
        <details className="fold">
          <summary>통과 {passed.length}개</summary>
          {passed.map((v, i) => (
            <ValidationRow key={`${v.item}-${i}`} item={v} />
          ))}
        </details>
      )}
    </section>
  );
}
