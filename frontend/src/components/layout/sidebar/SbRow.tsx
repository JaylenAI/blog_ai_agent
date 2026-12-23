import type { ReactNode } from "react";
import { classNames } from "../../../services/class-names";
import type { Place } from "../../../services/place";
import { Icons } from "../../common/Icons";
import { PlaceLink } from "../../common/PlaceLink";

interface SbRowProps {
  indent?: 0 | 1 | 2;
  icon?: ReactNode;
  label: ReactNode;
  count?: number;
  dot?: boolean;
  /** 지금 보고 있는 곳인지. */
  active?: boolean;
  /** 접었다 펴는 줄이면 펼친 상태인지. */
  expanded?: boolean;
  /** 누르면 가는 곳. 있으면 새 탭에서도 열 수 있는 링크가 된다. */
  place?: Place;
  onClick?: () => void;
}

/** 사이드바의 한 줄. 가는 곳이 있으면 링크, 할 일만 있으면 단추, 둘 다 없으면 이름이다. */
export function SbRow(props: SbRowProps) {
  const { indent = 0, icon, label, count, dot, active, expanded, place, onClick } = props;
  const className = classNames("sb-row", `indent-${indent}`, active && "active");
  const content = (
    <>
      {expanded !== undefined && (
        <Icons.Chevron s={12} w={1.6} className={classNames("chev", expanded && "open")} />
      )}
      {icon && <span className="ico">{icon}</span>}
      {dot && <span className="dot" />}
      <span className="lbl">{label}</span>
      {count !== undefined && <span className="count">{count.toLocaleString()}</span>}
    </>
  );

  if (!onClick) return <div className={className}>{content}</div>;
  if (place) {
    return (
      <PlaceLink
        place={place}
        onOpen={onClick}
        className={className}
        aria-current={active ? "page" : undefined}
      >
        {content}
      </PlaceLink>
    );
  }
  return (
    <button type="button" className={className} aria-expanded={expanded} onClick={onClick}>
      {content}
    </button>
  );
}
