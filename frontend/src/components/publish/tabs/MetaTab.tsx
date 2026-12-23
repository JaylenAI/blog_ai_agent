import { ARTICLE_STATUS } from "../../../constants/article-status";
import type { Article } from "../../../types/article";
import type { PublishKit } from "../../../types/publish";
import { CopyButton } from "../../common/CopyButton";
import { TagEditor } from "../TagEditor";

interface MetaTabProps {
  kit: PublishKit;
  articleId: number;
  onChange: (article: Article) => void;
}

export function MetaTab({ kit, articleId, onChange }: MetaTabProps) {
  const tags = kit.tags.join(", ");
  const all = `제목: ${kit.title}\n카테고리: ${kit.category}\n태그: ${tags}`;

  return (
    <div className="pk-scroll">
      <MetaRow label="제목" value={kit.title} copyable />
      <MetaRow label="카테고리" value={kit.category} empty="미지정" copyable />
      <MetaRow label="태그" value={tags} empty="없음" copyable />
      <MetaRow label="글자 수" value={`${kit.word_count.toLocaleString()}자`} />
      <MetaRow label="상태" value={ARTICLE_STATUS[kit.status].label} />
      <TagEditor articleId={articleId} tags={kit.tags} onChange={onChange} />
      <div className="pk-meta-actions">
        <CopyButton text={all} name="메타 정보">
          메타 정보 전체 복사
        </CopyButton>
      </div>
    </div>
  );
}

interface MetaRowProps {
  label: string;
  value: string;
  /** 값이 없을 때 대신 보여 주는 말. */
  empty?: string;
  copyable?: boolean;
}

function MetaRow({ label, value, empty, copyable = false }: MetaRowProps) {
  return (
    <div className="pk-meta-row">
      <span className="pk-meta-label">{label}</span>
      <span className="pk-meta-value" data-empty={!value || undefined}>
        {value || empty}
      </span>
      {copyable && <CopyButton text={value} name={label} />}
    </div>
  );
}
