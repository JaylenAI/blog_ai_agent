import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../../api/client";
import { usePipelineStore } from "../../../stores/pipeline-store";
import { makeReport, makeValidation, resetRunStores } from "../../../test/run-fixtures";
import { loadValidations } from "../validations";

vi.mock("../../../api/client", () => ({
  api: { articles: { getValidations: vi.fn() } },
}));

const getValidations = vi.mocked(api.articles.getValidations);
const stateOf = (id: number) => usePipelineStore.getState().validations[id];

describe("loadValidations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRunStores();
  });

  it("글마다 따로 담는다", async () => {
    const report = makeReport();
    getValidations.mockResolvedValueOnce({ success: true, data: report, error: null });
    await loadValidations(1);
    getValidations.mockResolvedValueOnce({ success: true, data: null, error: null });
    await loadValidations(2);
    expect(stateOf(1)).toEqual({ status: "ready", report });
    expect(stateOf(2)).toEqual({ status: "ready", report: null });
  });

  it("실패하면 이유를 남기고 전에 읽은 결과는 지우지 않는다", async () => {
    const report = makeReport();
    usePipelineStore.getState().setValidation(1, { status: "ready", report });
    getValidations.mockRejectedValueOnce(new Error("서버에 연결할 수 없습니다"));
    await loadValidations(1);
    expect(stateOf(1)).toEqual({ status: "failed", report, error: "서버에 연결할 수 없습니다" });
  });

  it("먼저 보낸 요청이 늦게 오면 버린다", async () => {
    let answerFirst: (v: Awaited<ReturnType<typeof getValidations>>) => void = () => undefined;
    getValidations.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)));
    const first = loadValidations(1);
    const fresh = makeReport([makeValidation({ item: "새 결과" })]);
    getValidations.mockResolvedValueOnce({ success: true, data: fresh, error: null });
    await loadValidations(1);
    answerFirst({ success: true, data: makeReport(), error: null });
    await first;
    expect(stateOf(1)?.report).toEqual(fresh);
  });
});
