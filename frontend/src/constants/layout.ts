export type LayoutMode = "wide" | "medium" | "narrow";
export type PanelSide = "sidebar" | "run";

/** 화면 폭이 이 값(px) 이상이면 그 배치를 쓴다. 스타일은 `data-layout` 을 보고 따라온다. */
export const LAYOUT_MIN_WIDTH: Readonly<Record<LayoutMode, number>> = {
  wide: 1200,
  medium: 768,
  narrow: 0,
};

/** 배치마다 본문 옆에 붙여 두는 칸. 나머지는 버튼을 눌러 서랍으로 연다. */
export const DOCKED_SIDES: Readonly<Record<LayoutMode, readonly PanelSide[]>> = {
  wide: ["sidebar", "run"],
  medium: ["sidebar"],
  narrow: [],
};

/** 상단 줄의 폭(px)이 이 값 이상일 때 그만큼 펼친다. 좁으면 나머지를 「더 보기」 에 모은다. */
export const TOPBAR_MIN_WIDTH = { full: 860, cozy: 600 } as const;

/** 편집기 폭(px)이 이 값 이상이면 원문과 미리보기를 나란히 둔다. */
export const EDITOR_SPLIT_MIN_WIDTH = 720;
