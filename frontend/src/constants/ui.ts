export const TOAST = {
  AUTO_DISMISS_MS: 5000,
  POSITION_BOTTOM: 20,
  POSITION_RIGHT: 20,
  Z_INDEX: 9999,
  MAX_WIDTH: 400,
  GAP: 10,
  FONT_SIZE: 13,
} as const;

export const DEBOUNCE = {
  FORMAT_SUGGEST_MS: 500,
  SEARCH_MS: 300,
  /** 한글은 마지막 글자가 계속 「조합 중」 이다. 멈춘 것으로 볼 때까지 조금 더 기다린다. */
  SEARCH_COMPOSING_MS: 600,
} as const;

export const ARTICLE_LIST = {
  /** 사이드바 묶음 하나에 보여 주는 글 수. 나머지는 대시보드에서 본다. */
  SIDEBAR_LIMIT: 15,
  DASHBOARD_LIMIT: 20,
  BATCH_LIMIT: 50,
  /** 쪽 번호를 한 번에 몇 개까지 보여 주는지. */
  PAGE_NUMBERS: 7,
  /** 서버가 색인을 채우는 동안 검색 결과를 다시 읽는 간격. */
  INDEXING_REFRESH_MS: 3_000,
} as const;

export const PIPELINE = {
  MAX_EVENTS: 500,
  /** 서버는 5초마다 신호를 보낸다. 이만큼 조용하면 끊긴 것으로 본다. */
  STREAM_SILENCE_MS: 15_000,
  /** 끊긴 연결을 다시 잇는 간격. 마지막 값을 계속 쓴다. */
  RECONNECT_DELAYS_MS: [500, 1000, 2000, 5000] as const,
} as const;

export const CONTENT_PREVIEW = {
  MAX_CHARS: 500,
  MAX_HEIGHT_PX: 384,
} as const;

export const INPUT_LIMITS = {
  AVATAR_INITIALS_MAX: 4,
  MAX_IMAGES_PER_ARTICLE: 10,
  MAX_TAGS: 10,
} as const;
