import { describe, expect, it } from "vitest";
import { PIPELINE } from "../../../constants/ui";
import { makeEvent, makeServerRun } from "../../../test/run-fixtures";
import type { PipelineEvent } from "../../../types/pipeline";
import {
  EMPTY_RUN,
  applyEvent,
  canResume,
  fromLog,
  isBusy,
  foundReferences,
  outlineOf,
  outlineRevisionOf,
  waitingGate,
} from "../run-state";
import { eventText, runLabel } from "../run-text";
import { stageProgress } from "../stage-rows";

const play = (...events: PipelineEvent[]) => events.reduce(applyEvent, EMPTY_RUN);
const start = (stage: string) => makeEvent({ event_type: "stage_start", stage });

describe("applyEvent", () => {
  it("단계가 시작되면 실행 중이 되고 실행 번호를 기억한다", () => {
    const run = play(
      makeEvent({ event_type: "stage_start", stage: "router", data: { run_id: 3 } }),
      start("researcher"),
    );
    expect(run).toMatchObject({ runId: 3, stage: "researcher", status: "running" });
    expect(isBusy(run)).toBe(true);
  });

  it("검수 대기면 멈춘 상태가 되고 어느 검수인지 알려준다", () => {
    const run = play(start("gate_one"), makeEvent({ event_type: "gate_pending", stage: "gate_one" }));
    expect(run.status).toBe("paused");
    expect(waitingGate(run)).toBe("gate_one");
    expect(isBusy(run)).toBe(false);
  });

  it("본문 생성 진행을 섹션 단위로 읽는다", () => {
    const run = play(
      start("generator"),
      makeEvent({
        event_type: "stage_progress",
        stage: "generator",
        data: {
          total_sections: 7,
          completed_sections: 2,
          current_section: 3,
          section_heading: "구조",
          status: "writing",
        },
      }),
    );
    expect(run.sectionProgress).toEqual({
      totalSections: 7,
      completedSections: 2,
      currentSection: 3,
      currentHeading: "구조",
      status: "writing",
    });
  });

  it("검증 단계의 고쳐 쓰기 진행은 섹션 작성과 따로 담는다", () => {
    const run = play(
      start("validator"),
      makeEvent({
        event_type: "stage_progress",
        stage: "validator",
        data: {
          rewrite_attempt: 1,
          max_rewrites: 2,
          total_sections: 3,
          completed_sections: 1,
          section_heading: "구조",
        },
      }),
    );
    expect(run.sectionProgress).toBeNull();
    expect(run.rewrite).toEqual({
      attempt: 1,
      maxAttempts: 2,
      totalSections: 3,
      completedSections: 1,
      heading: "구조",
      requested: false,
      drawing: false,
    });
    expect(runLabel(run)?.text).toBe("고쳐 쓰는 중 1/2");
    expect(applyEvent(run, start("gate_two")).rewrite).toBeNull();
  });

  it("다음 단계로 가면 이전 섹션 진행과 오류를 지운다", () => {
    const failed = play(
      start("generator"),
      makeEvent({ event_type: "stage_error", stage: "generator", message: "응답 없음" }),
    );
    expect(failed).toMatchObject({ status: "failed", error: "응답 없음" });
    const run = applyEvent(failed, start("generator"));
    expect(run).toMatchObject({ status: "running", error: null, sectionProgress: null });
  });

  it("자료를 찾는 곳마다 찾은 수와 실패한 이유를 따로 담는다", () => {
    const found = (data: Record<string, unknown>) =>
      makeEvent({ event_type: "stage_progress", stage: "researcher", data });
    const run = play(
      start("researcher"),
      found({ source: "official", count: 4, error: "" }),
      found({ source: "github", count: 0, error: "한도에 도달했습니다" }),
    );
    expect(run.research).toEqual({
      official: { count: 4, error: "" },
      github: { count: 0, error: "한도에 도달했습니다" },
    });
    expect(applyEvent(run, start("outliner")).research).toEqual(run.research);
    expect(applyEvent(run, start("researcher")).research).toEqual({});
  });

  it("단계마다 걸린 시간과 모은 자료 수를 읽는다", () => {
    const run = play(
      start("researcher"),
      makeEvent({
        event_type: "stage_complete",
        stage: "researcher",
        data: { stage_seconds: 2.4, total_count: 12 },
      }),
    );
    expect(run.stageSeconds).toEqual({ researcher: 2.4 });
    expect(foundReferences(run)).toBe(12);
    expect(foundReferences(EMPTY_RUN)).toBeUndefined();
  });

  it("전체 오류는 멈춘 단계를 남긴다", () => {
    const run = play(
      start("validator"),
      makeEvent({ event_type: "pipeline_error", stage: "pipeline", message: "끊김" }),
    );
    expect(run).toMatchObject({ stage: "validator", status: "failed", error: "끊김" });
  });

  it("이벤트는 정해진 수까지만 보관한다", () => {
    const events = Array.from({ length: PIPELINE.MAX_EVENTS + 5 }, () => start("router"));
    expect(play(...events).events).toHaveLength(PIPELINE.MAX_EVENTS);
  });
});

describe("runLabel", () => {
  it.each([
    [play(start("researcher")), "자료 조사 중", "live"],
    [play(makeEvent({ event_type: "stage_error", stage: "outliner" })), "아웃라인 작성 · 멈춤", "failed"],
    [
      play(start("generator"), makeEvent({ event_type: "pipeline_interrupted", stage: "generator" })),
      "본문 작성 · 멈춤",
      "failed",
    ],
    [
      play(start("router"), makeEvent({ event_type: "pipeline_cancelled", stage: "router" })),
      "주제 분석 · 취소함",
      "failed",
    ],
    [
      play(makeEvent({ event_type: "pipeline_queued", stage: "router" })),
      "앞선 글이 끝나기를 기다리는 중",
      "live",
    ],
    [{ ...play(start("router")), reconnecting: true }, "서버에 다시 연결하는 중", "live"],
    [
      play(start("publisher"), makeEvent({ event_type: "pipeline_complete", stage: "done" })),
      "발행 준비 완료",
      "done",
    ],
  ])("상태를 한 줄로 바꾼다 (%#)", (run, text, tone) => {
    expect(runLabel(run)).toEqual({ text, tone });
  });

  it("실행한 적이 없으면 표시하지 않는다", () => {
    expect(runLabel(EMPTY_RUN)).toBeNull();
  });
});

describe("eventText", () => {
  it.each([
    [start("router"), "주제 분석 시작"],
    [start("gate_one"), null],
    [
      makeEvent({ event_type: "stage_complete", stage: "outliner", data: { stage_seconds: 0.4 } }),
      "아웃라인 작성 끝 · 1초 미만",
    ],
    [makeEvent({ event_type: "gate_pending", stage: "gate_two" }), "최종 검수 대기"],
    [
      makeEvent({ event_type: "stage_error", stage: "generator", message: "응답 없음" }),
      "본문 작성 실패: 응답 없음",
    ],
  ])("진행 기록에 내부 이름을 쓰지 않는다 (%#)", (event, text) => {
    expect(eventText(event)).toBe(text);
  });
});

describe("stageProgress", () => {
  const states = (run: Parameters<typeof stageProgress>[0]) =>
    stageProgress(run).map(({ state }) => state);

  it("지나온 단계는 끝남, 지금 단계는 하는 중이다", () => {
    const run = play(
      start("router"),
      makeEvent({ event_type: "stage_complete", stage: "router" }),
      start("researcher"),
    );
    expect(states(run).slice(0, 3)).toEqual(["done", "active", "queued"]);
  });

  it("끝난 실행은 모든 단계가 끝난 것이다", () => {
    const run = play(
      start("publisher"),
      makeEvent({ event_type: "pipeline_complete", stage: "publisher" }),
    );
    expect(new Set(states(run))).toEqual(new Set(["done"]));
  });
});

describe("canResume", () => {
  it("실패했거나 멈췄거나 취소한 실행만 이어 갈 수 있다", () => {
    const run = play(makeEvent({ event_type: "stage_start", stage: "router", data: { run_id: 3 } }));
    expect(canResume(run)).toBe(false);
    for (const status of ["failed", "interrupted", "cancelled"] as const) {
      expect(canResume({ ...run, status })).toBe(true);
    }
    expect(canResume({ ...EMPTY_RUN, status: "failed" })).toBe(false);
  });
});

describe("fromLog", () => {
  it("지난 진행을 되살리고 상태는 실행 기록을 따른다", () => {
    const run = fromLog({
      run: makeServerRun({
        id: 9,
        current_stage: "generator",
        status: "failed",
        error_message: "시간 초과",
        stage_durations: { router: 3 },
      }),
      events: [
        start("generator"),
        makeEvent({
          event_type: "stage_progress",
          stage: "generator",
          data: { total_sections: 7, completed_sections: 2 },
        }),
      ],
    });
    expect(run).toMatchObject({ runId: 9, stage: "generator", status: "failed", error: "시간 초과" });
    expect(run.stageSeconds).toEqual({ router: 3 });
    expect(run.sectionProgress?.completedSections).toBe(2);
  });
});

describe("outlineOf", () => {
  it("가장 최근 아웃라인을 고른다", () => {
    const withOutline = (heading: string) =>
      makeEvent({
        event_type: "stage_complete",
        stage: "outliner",
        data: {
          outline: [{ section_number: 1, heading, key_points: [] }],
          estimated_total_words: 7000,
        },
      });
    const outline = outlineOf(play(withOutline("처음"), withOutline("다시 쓴 것")));
    expect(outline?.sections[0]?.heading).toBe("다시 쓴 것");
    expect(outline?.totalWords).toBe(7000);
    expect(outlineOf(EMPTY_RUN)).toBeNull();
  });

  it("빠진 항목을 채우고 제목에 겹친 번호를 뗀다", () => {
    const run = play(
      makeEvent({
        event_type: "stage_complete",
        stage: "outliner",
        data: { outline: [{ heading: "1. 들어가며" }, { key_points: ["요점"] }] },
      }),
    );
    expect(outlineOf(run)?.sections).toEqual([
      { section_number: 1, heading: "들어가며", key_points: [] },
      { section_number: 2, heading: "섹션 2", key_points: ["요점"] },
    ]);
  });
});

describe("outlineRevisionOf", () => {
  const drafted = (heading: string, feedback = "") =>
    makeEvent({
      event_type: "stage_complete",
      stage: "outliner",
      data: { outline: [{ section_number: 1, heading, key_points: [] }], feedback },
    });

  it("요청으로 다시 짠 것이면 요청과 앞선 아웃라인을 준다", () => {
    const revision = outlineRevisionOf(play(drafted("처음"), drafted("다시", "제목을 바꿔 주세요")));
    expect(revision?.request).toBe("제목을 바꿔 주세요");
    expect(revision?.before?.sections[0]?.heading).toBe("처음");
  });

  it("처음 짠 것이면 비교할 것이 없다", () => {
    expect(outlineRevisionOf(play(drafted("처음")))).toBeNull();
    expect(outlineRevisionOf(EMPTY_RUN)).toBeNull();
  });
});
