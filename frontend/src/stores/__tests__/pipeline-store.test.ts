import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_RUN } from "../../services/pipeline/run-state";
import { makeArticle, makeEvent, resetRunStores } from "../../test/run-fixtures";
import type { ValidationItem } from "../../types/pipeline";
import { useArticleStore } from "../article-store";
import { useActiveRun, usePipelineStore } from "../pipeline-store";

const start = makeEvent({ event_type: "stage_start", stage: "router", data: { run_id: 5 } });

describe("usePipelineStore", () => {
  beforeEach(resetRunStores);

  it("이벤트는 그 글의 실행에만 쌓인다", () => {
    usePipelineStore.getState().addEvent(1, start);
    const { runs } = usePipelineStore.getState();
    expect(runs[1]).toMatchObject({ runId: 5, stage: "router", status: "running" });
    expect(runs[2]).toBeUndefined();
  });

  it("patchRun 은 준 값만 바꾼다", () => {
    usePipelineStore.getState().addEvent(1, start);
    usePipelineStore.getState().patchRun(1, { status: "cancelled" });
    expect(usePipelineStore.getState().runs[1]).toMatchObject({ runId: 5, status: "cancelled" });
  });

  it("실행한 적 없는 글도 patchRun 으로 만들 수 있다", () => {
    usePipelineStore.getState().patchRun(9, { status: "pending" });
    expect(usePipelineStore.getState().runs[9]).toEqual({ ...EMPTY_RUN, status: "pending" });
  });

  it("setValidations 는 항목과 요약을 함께 담는다", () => {
    const items: ValidationItem[] = [
      { category: "style", item: "test", passed: true, score: 0.9, message: "ok" },
    ];
    const summary = { total: 1, passed: 1, failed: 0, score: 1, by_category: {} };
    usePipelineStore.getState().setValidations(items, summary);
    expect(usePipelineStore.getState().validations).toEqual(items);
    expect(usePipelineStore.getState().validationSummary).toEqual(summary);
  });

  it("reset 은 모든 실행을 지운다", () => {
    usePipelineStore.getState().addEvent(1, start);
    usePipelineStore.getState().reset();
    expect(usePipelineStore.getState().runs).toEqual({});
  });
});

describe("useActiveRun", () => {
  beforeEach(resetRunStores);

  it("열어 둔 글의 실행을 돌려주고, 글을 바꾸면 따라 바뀐다", () => {
    usePipelineStore.getState().addEvent(1, start);
    useArticleStore.setState({ activeArticle: makeArticle({ id: 1 }) });
    const { result } = renderHook(() => useActiveRun());
    expect(result.current.runId).toBe(5);

    act(() => useArticleStore.setState({ activeArticle: makeArticle({ id: 2 }) }));
    expect(result.current).toBe(EMPTY_RUN);
  });
});
