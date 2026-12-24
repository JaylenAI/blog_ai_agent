export const STAGE_KEYS = [
  "router",
  "researcher",
  "outliner",
  "gate_one",
  "generator",
  "validator",
  "gate_two",
  "publisher",
] as const;

export type StageKey = (typeof STAGE_KEYS)[number];
export type GateKey = Extract<StageKey, "gate_one" | "gate_two">;

export interface PipelineStage {
  key: StageKey;
  /** 화면에 보이는 단계 번호. 검수 단계에는 번호가 없다. */
  num: number | null;
  name: string;
  desc: string;
  /** 실제 글로 잰 보통 걸리는 시간. 사람이 하는 검수에는 없다. */
  expected?: string;
  gate?: boolean;
}

export const PIPELINE_STAGES: readonly PipelineStage[] = [
  {
    key: "router",
    num: 1,
    name: "주제 분석",
    desc: "분류, 키워드, 검색어 정하기",
    expected: "10초 이내",
  },
  {
    key: "researcher",
    num: 2,
    name: "자료 조사",
    desc: "여러 곳을 동시에 찾기",
    expected: "2~3분",
  },
  {
    key: "outliner",
    num: 3,
    name: "아웃라인 작성",
    desc: "대섹션을 나누고 자료 잇기",
    expected: "1분 안팎",
  },
  {
    key: "gate_one",
    num: null,
    name: "아웃라인 검수",
    desc: "승인하면 본문을 씁니다",
    gate: true,
  },
  {
    key: "generator",
    num: 4,
    name: "본문 작성",
    desc: "섹션을 차례로 쓰고 그림 그리기",
    expected: "6~9분",
  },
  {
    key: "validator",
    num: 5,
    name: "검증",
    desc: "양식과 검색 최적화를 재고 고쳐 쓰기",
    expected: "1~6분",
  },
  {
    key: "gate_two",
    num: null,
    name: "최종 검수",
    desc: "사람이 꼭 확인하는 단계",
    gate: true,
  },
  {
    key: "publisher",
    num: 6,
    name: "발행 준비",
    desc: "티스토리에 붙일 HTML 만들기",
    expected: "10초 이내",
  },
];

const STAGE_BY_KEY = new Map(PIPELINE_STAGES.map((s) => [s.key, s]));

export function isStageKey(value: string): value is StageKey {
  return STAGE_BY_KEY.has(value as StageKey);
}

export function isGateKey(value: string | null): value is GateKey {
  return value === "gate_one" || value === "gate_two";
}

export function stageInfo(key: StageKey): PipelineStage {
  const info = STAGE_BY_KEY.get(key);
  if (!info) throw new Error(`정의되지 않은 스테이지: ${key}`);
  return info;
}

/** 이 단계에 있을 때 상단 표시와 편집기 머리에 쓰는 문구. 「자료 조사 중」, 「최종 검수 대기」. */
export function stageStatus({ name, gate }: PipelineStage): string {
  return `${name} ${gate ? "대기" : "중"}`;
}
