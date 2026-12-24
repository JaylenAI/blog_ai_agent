import { useRef, useState, type FormEvent } from "react";
import { reasonOf } from "../../api/errors";
import { INPUT_LIMITS } from "../../constants/ui";
import { saveTags } from "../../services/article-actions";
import { parseTags } from "../../services/tags";
import type { Article } from "../../types/article";
import { Button, IconButton } from "../common/Button";
import { Icons } from "../common/Icons";

const { MAX_TAGS } = INPUT_LIMITS;
const INPUT_ID = "pk-new-tag";
const NOTE_ID = "pk-new-tag-note";

interface TagEditorProps {
  articleId: number;
  tags: readonly string[];
  onChange: (article: Article) => void;
}

/** 태그를 더하고 뺀다. 바꿀 때마다 바로 저장한다. */
export function TagEditor({ articleId, tags, onChange }: TagEditorProps) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const chips = useRef<HTMLUListElement>(null);
  const full = tags.length >= MAX_TAGS;

  const save = async (next: readonly string[]) => {
    if (saving) return false;
    setSaving(true);
    setFailure(null);
    try {
      onChange(await saveTags(articleId, next));
      return true;
    } catch (error) {
      setFailure(reasonOf(error));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const names = parseTags(text).filter((name) => !tags.includes(name));
    if (names.length === 0) return setFailure("이미 있는 태그입니다");
    const over = tags.length + names.length - MAX_TAGS;
    if (over > 0) return setFailure(`태그는 ${MAX_TAGS}개까지 넣을 수 있습니다. ${over}개를 줄여 주세요`);
    if (await save([...tags, ...names])) setText("");
  };

  const remove = (index: number) => {
    // 누른 단추가 사라져도 초점이 남게 옆 태그로 옮긴다.
    const buttons = chips.current?.querySelectorAll("button") ?? [];
    (buttons[index + 1] ?? buttons[index - 1] ?? input.current)?.focus();
    void save(tags.filter((_, i) => i !== index));
  };

  return (
    <form className="pk-tags" onSubmit={(e) => void add(e)}>
      <label className="pk-tags-label" htmlFor={INPUT_ID}>
        태그 편집{" "}
        <span className="pk-tags-count">
          {tags.length}/{MAX_TAGS}
        </span>
      </label>
      <div className="pk-tags-add">
        <input
          ref={input}
          id={INPUT_ID}
          className="input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFailure(null);
          }}
          readOnly={full}
          placeholder={full ? "더 넣으려면 태그를 지워 주세요" : "쉼표로 여러 개를 넣을 수 있습니다"}
          aria-invalid={failure !== null}
          aria-describedby={failure ? NOTE_ID : undefined}
        />
        <Button type="submit" busy={saving} disabled={parseTags(text).length === 0}>
          추가
        </Button>
      </div>
      {failure && (
        <p className="pk-failure" id={NOTE_ID} role="alert">
          {failure}
        </p>
      )}
      <ul ref={chips} className="pk-tags-list">
        {tags.map((tag, i) => (
          <li key={tag} className="pk-tag-chip">
            {tag}
            <IconButton size="xs" label={`${tag} 태그 삭제`} tip="삭제" onClick={() => remove(i)}>
              <Icons.X s={10} w={2} />
            </IconButton>
          </li>
        ))}
      </ul>
    </form>
  );
}
