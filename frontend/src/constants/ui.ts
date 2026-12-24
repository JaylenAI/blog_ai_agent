export const TOAST = {
  AUTO_DISMISS_MS: 5000,
  /** 한 번에 보여 주는 수. 넘치면 오래된 것부터 거둔다. */
  MAX: 3,
} as const;

export const TOOLTIP = {
  /** 지나가는 동안에는 뜨지 않게 이만큼 머물러야 보인다. */
  DELAY_MS: 400,
  GAP_PX: 6,
} as const;

export const DEBOUNCE = {
  FORMAT_SUGGEST_MS: 500,
  SEARCH_MS: 300,
  /** 한글은 마지막 글자가 계속 「조합 중」 이다. 멈춘 것으로 볼 때까지 조금 더 기다린다. */
  SEARCH_COMPOSING_MS: 600,
} as const;

export const ARTICLE_LIST = {
  /** 사이드바 묶음 하나에 보여 주는 글 수. 나머지는 글 보관함에서 본다. */
  SIDEBAR_LIMIT: 15,
  /** 서버가 색인을 채우는 동안 검색 결과를 다시 읽는 간격. */
  INDEXING_REFRESH_MS: 3_000,
} as const;

export const QUICK_OPEN = {
  KEY: "k",
  /** 한 번에 보여 주는 글 수. */
  ARTICLES: 6,
} as const;

export const PIPELINE = {
  MAX_EVENTS: 500,
  /** 서버는 5초마다 신호를 보낸다. 이만큼 조용하면 끊긴 것으로 본다. */
  STREAM_SILENCE_MS: 15_000,
  /** 끊긴 연결을 다시 잇는 간격. 마지막 값을 계속 쓴다. */
  RECONNECT_DELAYS_MS: [500, 1000, 2000, 5000] as const,
  /** 「다시 이어졌습니다」 를 보여 두는 시간 */
  RECOVERED_NOTE_MS: 3_000,
  /** 진행 기록에 보여 주는 줄 수 */
  LOG_ROWS: 7,
} as const;

/** 이보다 빨리 끝나는 일에는 기다리라는 표시를 하지 않는다. */
export const LOADING_NOTICE_MS = 150;

/** 복사 단추에 「복사했습니다」 를 보여 두는 시간. */
export const COPIED_NOTE_MS = 2_000;

/** 글을 지우기로 하고 정말 지울 때까지. 그동안 되돌릴 수 있다. */
export const REMOVAL_DELAY_MS = 5_000;

export const DIFF = {
  /** 달라진 줄의 앞뒤로 함께 보여 주는 같은 줄. */
  CONTEXT_LINES: 1,
  /** 두 줄이 이만큼은 같아야 고친 줄로 보고 낱말까지 견준다. */
  MIN_SIMILARITY: 0.3,
  /** 견주는 줄 수의 곱이 이보다 크면 통째로 바뀐 것으로 본다. 화면이 멈추지 않게 한다. */
  MAX_CELLS: 4_000_000,
} as const;

export const SECTION_INDEX = {
  /** 섹션이 이보다 적은 글에는 옆 눈금을 두지 않는다. */
  MIN_SECTIONS: 3,
  /** 본문 위쪽에서 이만큼 안으로 들어온 제목부터 그 섹션을 읽는 것으로 본다. */
  READING_LINE_PX: 120,
} as const;

export const CONTENT_PREVIEW = {
  MAX_CHARS: 500,
  MAX_HEIGHT_PX: 384,
} as const;

export const INPUT_LIMITS = {
  AVATAR_INITIALS_MAX: 4,
  /** 검수에서 적는 수정 요청. 서버도 이만큼만 받는다. */
  FEEDBACK_MAX: 4_000,
  MAX_IMAGES_PER_ARTICLE: 10,
  MAX_TAGS: 10,
} as const;

/** 화면 조각을 받지 못했을 때 다시 받기까지 쉬는 시간. */
export const PART_RETRY_DELAYS_MS = [300, 1_000, 3_000] as const;
