import { useState, type FormEvent } from "react";
import { reasonOf } from "../../api/errors";
import { ARTICLE_STATUS } from "../../constants/article-status";
import { formatDate } from "../../services/format-time";
import { clearPublication, recordPublication } from "../../services/publish/publication";
import type { Article } from "../../types/article";
import type { PublishKit } from "../../types/publish";
import { Icons } from "../common/Icons";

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

  const run = async (change: () => Promise<Article>) => {
    setSaving(true);
    setFailure(null);
    try {
      const article = await change();
      onChange(article);
      setUrl(article.published_url);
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

  if (recorded && !editing) {
    return (
      <div className="pk-publication">
        <span className="pk-publication-done">
          <Icons.Check s={13} /> {ARTICLE_STATUS.published.label}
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
        <button className="link-btn" onClick={() => setEditing(true)}>
          주소 고치기
        </button>
        <button
          className="link-btn"
          disabled={saving}
          onClick={() => void run(() => clearPublication(articleId))}
        >
          기록 지우기
        </button>
        {failure && <p className="pk-publication-failure" role="alert">{failure}</p>}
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
        className="settings-input pk-publication-input"
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://내블로그.tistory.com/entry/글-제목"
        aria-invalid={failure !== null}
        aria-describedby={failure ? "pk-publication-failure" : undefined}
      />
      <button className="pk-action-btn" type="submit" disabled={saving || !url.trim()}>
        {saving ? "적는 중..." : "발행 완료로 적기"}
      </button>
      {editing && (
        <button className="link-btn" type="button" onClick={() => setEditing(false)}>
          취소
        </button>
      )}
      {failure && (
        <p className="pk-publication-failure" id="pk-publication-failure" role="alert">
          {failure}
        </p>
      )}
    </form>
  );
}
