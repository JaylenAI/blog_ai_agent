import { Button } from "../common/Button";

interface SectionLinksProps {
  /** 섹션 번호(1부터). */
  sections: readonly number[];
  /** 본문이 보이지 않아 옮겨 갈 수 없으면 넘기지 않는다. 번호만 적는다. */
  onSelect?: (section: number) => void;
}

/** 섹션 번호. 누르면 본문의 그 자리로 간다. */
export function SectionLinks({ sections, onSelect }: SectionLinksProps) {
  if (sections.length === 0) return null;
  return (
    <span className="vl-where">
      섹션
      {sections.map((section) =>
        onSelect ? (
          <Button
            key={section}
            size="xs"
            aria-label={`섹션 ${section} 보기`}
            onClick={() => onSelect(section)}
          >
            {section}
          </Button>
        ) : (
          <span key={section}>{section}</span>
        ),
      )}
    </span>
  );
}
