import { useState, type FormEvent } from "react";
import { reasonOf } from "../../api/errors";
import { ARTICLE_STATUS } from "../../constants/article-status";
import { useJustDone } from "../../hooks/use-just-done";
import { formatDate } from "../../services/format-time";
import { clearPublication, recordPublication } from "../../services/publish/publication";
import type { Article } from "../../types/article";
import type { PublishKit } from "../../types/publish";
import { Button } from "../common/Button";
import { DoneMark } from "../common/DoneMark";

interface PublicationBarProps {
  articleId: number;
  kit: PublishKit;
  onChange: (article: Article) => void;
}

/** Tistory 에 올린 글의 주소를 적는 자리. 주소를 적으면 발행 완료가 된다. */
export function PublicationBar({ articleId, kit, onChange }: PublicationBarProps) {
  const [url, setUrl] = useState(kit.published_url);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const recorded = kit.status === "published" && kit.published_url !== "";
  const justRecorded = useJustDone(recorded);

  const run = async (change: () => Promise<Article>) => {
    setSaving(true);
    setFailure(null);
    try {
      const article = await change();
      onChange(article);
      // 기록을 지워도 적었던 주소는 남겨 다시 적을 수 있게 한다.
      setUrl((typed) => article.published_url || typed);
      setEditing(false);
    } catch (error) {
      setFailure(reasonOf(error));
    } finally {
      setSaving(false);
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(() => recordPublication(articleId, url.trim()));
  };

  const cancel = () => {
    setUrl(kit.published_url);
    setFailure(null);
    setEditing(false);
  };

  if (recorded && !editing) {
    return (
      <div className="pk-publication">
        <span className="pk-publication-done">
          <DoneMark s={13} just={justRecorded} /> {ARTICLE_STATUS.published.label}
          {kit.published_at && ` · ${formatDate(kit.published_at)}`}
        </span>
        <a
          className="pk-publication-link"
          href={kit.published_url}
          target="_blank"
          rel="noreferrer"
        >
          {kit.published_url}
        </a>
        <Button tone="link" onClick={() => setEditing(true)}>
          주소 고치기
        </Button>
        <Button
          tone="link"
          busy={saving}
          onClick={() => void run(() => clearPublication(articleId))}
        >
          기록 지우기
        </Button>
        {failure && <p className="pk-failure" role="alert">{failure}</p>}
      </div>
    );
  }

  return (
    <form className="pk-publication" onSubmit={save} noValidate>
      <label className="pk-publication-label" htmlFor="pk-publication-url">
        Tistory에 올린 글 주소
      </label>
      <input
        id="pk-publication-url"
        className="input pk-publication-input"
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://내블로그.tistory.com/entry/글-제목"
        aria-invalid={failure !== null}
        aria-describedby={failure ? "pk-publication-failure" : undefined}
      />
      <Button type="submit" busy={saving} disabled={!url.trim()}>
        발행 완료로 적기
      </Button>
      {editing && (
        <Button tone="link" onClick={cancel}>
          취소
        </Button>
      )}
      {failure && (
        <p className="pk-failure" id="pk-publication-failure" role="alert">
          {failure}
        </p>
      )}
    </form>
  );
}
