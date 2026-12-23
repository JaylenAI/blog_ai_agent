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
  expected: string;
  /** 이 단계에 있을 때 상단 표시와 편집기 머리에 쓰는 문구 */
  activeLabel: string;
  gate?: boolean;
}

export const PIPELINE_STAGES: readonly PipelineStage[] = [
  {
    key: "router",
    num: 1,
    name: "Router",
    desc: "주제 분석 · 키워드 추출 · 분량 결정",
    expected: "10~20초",
    activeLabel: "Router · 주제 분석 중",
  },
  {
    key: "researcher",
    num: 2,
    name: "Researcher",
    desc: "4-channel 자료수집 (병렬)",
    expected: "2~3분",
    activeLabel: "Researcher · 자료수집 중",
  },
  {
    key: "outliner",
    num: 3,
    name: "Outliner",
    desc: "7~9개 대섹션 + 출처 매핑",
    expected: "30~60초",
    activeLabel: "Outliner · 아웃라인 작성 중",
  },
  {
    key: "gate_one",
    num: null,
    name: "Gate 1",
    desc: "사용자 아웃라인 승인",
    expected: "사람 검수",
    activeLabel: "Gate 1 · 아웃라인 검수 대기",
    gate: true,
  },
  {
    key: "generator",
    num: 4,
    name: "Generator",
    desc: "본문 + Mermaid/SVG 병렬 생성",
    expected: "3~5분",
    activeLabel: "Generator · 본문 생성 중",
  },
  {
    key: "validator",
    num: 5,
    name: "Validator",
    desc: "양식 + SEO/AEO/GEO + oracle",
    expected: "30~60초",
    activeLabel: "Validator · 품질 검증 중",
  },
  {
    key: "gate_two",
    num: null,
    name: "Gate 2",
    desc: "최종 승인 (필수, 자동화 불가)",
    expected: "사람 검수",
    activeLabel: "Gate 2 · 최종 검수 대기",
    gate: true,
  },
  {
    key: "publisher",
    num: 6,
    name: "Publisher",
    desc: "md → Tistory HTML + 클립보드",
    expected: "1~2분",
    activeLabel: "Publisher · 발행 준비 중",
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
