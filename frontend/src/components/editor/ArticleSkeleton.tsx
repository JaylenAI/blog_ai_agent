const PARAGRAPHS = ["first", "second", "third"];
const LINES = ["w90", "", "w70"];

/** 글이 준비되기 전에 자리를 잡아 두는 모습. */
export function ArticleSkeleton() {
  return (
    <div className="editor article-skeleton" aria-hidden="true">
      <div className="cover" />
      <div className="line meta" />
      <div className="line title" />
      <div className="line subtitle" />
      {PARAGRAPHS.map((id) => (
        <div key={id} className="skel writing">
          <div className="line heading" />
          {LINES.map((width) => (
            <div key={width} className={`line ${width}`} />
          ))}
        </div>
      ))}
    </div>
  );
}
