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
  outlineOf,
  runLabel,
  waitingGate,
} from "../run-state";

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
    });
    expect(runLabel(run)?.text).toBe("Validator · 고쳐 쓰는 중 1/2");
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
    [play(start("researcher")), "Researcher · 자료수집 중", "live"],
    [play(makeEvent({ event_type: "stage_error", stage: "outliner" })), "Outliner · 멈춤", "failed"],
    [
      play(start("generator"), makeEvent({ event_type: "pipeline_interrupted", stage: "generator" })),
      "Generator · 멈춤",
      "failed",
    ],
    [
      play(start("router"), makeEvent({ event_type: "pipeline_cancelled", stage: "router" })),
      "Router · 취소함",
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
