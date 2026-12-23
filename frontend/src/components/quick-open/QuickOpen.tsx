import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ARTICLE_STATUS } from "../../constants/article-status";
import { QUICK_OPEN } from "../../constants/ui";
import { useArticleList } from "../../hooks/use-article-list";
import { useSearchText } from "../../hooks/use-search-text";
import { showArticle } from "../../services/article-actions";
import { openLibrary } from "../../services/lists";
import { articleTitle } from "../../stores/article-store";
import { ArticleListNotice } from "../common/ArticleListNotice";
import { Dialog, DialogClose } from "../common/Dialog";
import { Highlight } from "../common/Highlight";
import { Icons } from "../common/Icons";
import { DESTINATIONS } from "../layout/destinations";

interface Option {
  id: string;
  icon: ReactNode;
  label: string;
  /** 제목에 없는 검색어가 나온 자리. */
  excerpt?: string | null;
  /** 오른쪽에 흐리게 적는 말. */
  note?: string;
  open: () => void;
}

interface Group {
  title: string;
  options: readonly Option[];
  /** 앞서 적은 검색어의 결과라 아직 고를 수 없다. */
  stale?: boolean;
}

const HINTS = [
  ["↑↓", "고르기"],
  ["↵", "열기"],
  ["Esc", "닫기"],
] as const;

const squeeze = (text: string) => text.replace(/\s/g, "").toLowerCase();

/** 글이나 화면을 이름으로 찾아 바로 연다. */
export function QuickOpen({ onClose }: { onClose: () => void }) {
  const [term, setTerm] = useState("");
  const search = useSearchText(term, setTerm);
  const { value, onChange } = search.inputProps;
  const text = value.trim();
  const list = useArticleList({ q: term, limit: QUICK_OPEN.ARTICLES });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const optionId = (option: Option) => `${id}-${option.id}`;

  // 창의 틀이 초점을 가져간 뒤에 온다.
  useEffect(() => input.current?.focus(), []);

  const found = list.data?.items ?? [];
  const rest = (list.data?.total ?? 0) - found.length;
  const articles: Group = {
    title: text ? "글" : "최근 글",
    stale: text !== term || list.stale,
    options: [
      ...found.map((article) => ({
        id: `article-${article.id}`,
        icon: <Icons.Doc />,
        label: articleTitle(article),
        excerpt: article.excerpt,
        note: ARTICLE_STATUS[article.status].label,
        open: () => showArticle(article),
      })),
      ...(rest > 0
        ? [
            {
              id: "rest",
              icon: <Icons.Folder />,
              label: `글 보관함에서 ${rest.toLocaleString()}편 더 보기`,
              open: () => openLibrary({ q: term }),
            },
          ]
        : []),
    ],
  };
  const places: Group = {
    title: "화면",
    options: DESTINATIONS.filter(({ label }) => squeeze(label).includes(squeeze(text))),
  };
  // 이름이 맞는 화면은 바로 찾는다. 뒤에 온 글이 고르던 자리를 밀지 않게 앞에 둔다.
  const groups = (text ? [places, articles] : [articles, places]).filter(
    ({ options }) => options.length > 0,
  );
  const options = groups.flatMap((group) => (group.stale ? [] : group.options));
  const chosen = options.find((option) => option.id === chosenId) ?? options[0];

  const move = (step: 1 | -1) => {
    if (!chosen) return;
    const next = options[(options.indexOf(chosen) + step + options.length) % options.length];
    if (!next) return;
    setChosenId(next.id);
    document.getElementById(optionId(next))?.scrollIntoView?.({ block: "nearest" });
  };

  const open = (option: Option) => {
    onClose();
    option.open();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Enter" && chosen) open(chosen);
    else return;
    e.preventDefault();
  };

  return (
    <Dialog className="quick-open" label="빠른 이동" onClose={onClose}>
      <div className="quick-head">
        <Icons.Search />
        <input
          {...search.inputProps}
          ref={input}
          type="text"
          className="quick-input"
          role="combobox"
          aria-label="글이나 화면 찾기"
          aria-autocomplete="list"
          aria-expanded={options.length > 0}
          aria-controls={id}
          aria-activedescendant={chosen && optionId(chosen)}
          placeholder="글이나 화면 찾기"
          autoComplete="off"
          onChange={(e) => {
            onChange(e);
            setChosenId(null);
          }}
          onKeyDown={handleKeyDown}
        />
        <DialogClose />
      </div>
      <div className="quick-body">
        <div id={id} role="listbox" aria-label="갈 수 있는 곳">
          {groups.map(({ title, options: rows, stale }) => (
            <div key={title} role="group" aria-label={title} data-stale={stale || undefined}>
              <div className="quick-title" aria-hidden>
                {title}
              </div>
              {rows.map((option) => (
                <div
                  key={option.id}
                  id={optionId(option)}
                  className="quick-option"
                  role="option"
                  aria-selected={option.id === chosen?.id}
                  aria-disabled={stale || undefined}
                  onPointerMove={() => setChosenId(option.id)}
                  onClick={() => !stale && open(option)}
                >
                  <span className="ico">{option.icon}</span>
                  <span className="quick-label">
                    <Highlight text={option.label} query={text} />
                    {option.excerpt && (
                      <span className="quick-excerpt">
                        <Highlight text={option.excerpt} query={text} />
                      </span>
                    )}
                  </span>
                  {option.note && <span className="quick-note">{option.note}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <ArticleListNotice list={list} searching={term !== ""} empty="찾은 글이 없습니다" />
      </div>
      <div className="quick-foot" aria-hidden>
        {HINTS.map(([key, what]) => (
          <span key={key}>
            <span className="kbd">{key}</span> {what}
          </span>
        ))}
      </div>
    </Dialog>
  );
}
