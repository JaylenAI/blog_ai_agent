import type { ComponentProps, MouseEvent } from "react";
import { formatPlace, type Place } from "../../services/place";

interface PlaceLinkProps extends Omit<ComponentProps<"a">, "href" | "onClick"> {
  /** 새 탭에서 열었을 때 보일 곳. */
  place: Place;
  /** 이 탭에서 여는 일. */
  onOpen: () => void;
}

/** 앱 안의 다른 화면으로 가는 링크. Ctrl 누르기나 가운데 단추로는 새 탭에서 열린다. */
export function PlaceLink({ place, onOpen, ...anchor }: PlaceLinkProps) {
  const handleClick = (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    onOpen();
  };
  return <a {...anchor} href={formatPlace(place) || import.meta.env.BASE_URL} onClick={handleClick} />;
}
