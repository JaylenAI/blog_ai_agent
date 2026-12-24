import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { EMPTY_RUN_FILTER, useListStore } from "../../stores/list-store";
import { makeRunItem, resetRunStores, runPageOf } from "../../test/run-fixtures";
import { RunsView } from "../lists/RunsView";

vi.mock("../../api/client", () => ({
  api: { pipeline: { listRuns: vi.fn(), cancel: vi.fn() }, articles: { get: vi.fn() } },
}));
const listRuns = vi.mocked(api.pipeline.listRuns);
const lastQuery = () => listRuns.mock.calls[listRuns.mock.calls.length - 1]?.[0];

const rowOf = async (title: string) => {
  const row = (await screen.findByRole("link", { name: title })).closest("tr");
  if (!row) throw new Error(`${title} 줄이 없습니다`);
  return within(row);
};

describe("RunsView", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useListStore.setState({ runs: EMPTY_RUN_FILTER, pageSize: 50 });
    listRuns.mockResolvedValue(runPageOf([]));
  });

  it("어느 글을 언제 돌렸고 왜 실패했는지 보여 준다", async () => {
    listRuns.mockResolvedValue(
      runPageOf([
        makeRunItem({
          article_title: "멈춘 글",
          status: "failed",
          current_stage: "outliner",
          error_message: "사용 한도에 닿았습니다",
          duration_seconds: 75,
          resumable: true,
        }),
      ]),
    );
    render(<RunsView />);
    const row = await rowOf("멈춘 글");
    for (const text of ["실패", "사용 한도에 닿았습니다", "1분 15초", "글 생성"]) {
      expect(row.getByText(text)).toBeInTheDocument();
    }
    expect(row.getByRole("button", { name: "「멈춘 글」 이어서 하기" })).toBeInTheDocument();
  });

  it("도는 실행은 취소할 수 있고, 이어 갈 수 없는 실행에는 단추가 없다", async () => {
    listRuns.mockResolvedValue(
      runPageOf([
        makeRunItem({ id: 1, article_title: "도는 글", status: "paused" }),
        makeRunItem({ id: 2, article_title: "예전 글", status: "failed", resumable: false }),
        makeRunItem({ id: 3, article_title: "끝난 글", status: "completed" }),
      ]),
    );
    render(<RunsView />);
    expect((await rowOf("도는 글")).getByRole("button", { name: /실행 취소/ })).toBeInTheDocument();
    expect((await rowOf("예전 글")).queryByRole("button")).not.toBeInTheDocument();
    expect((await rowOf("끝난 글")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("상태로 거르면 묶인 상태를 모두 서버에 보낸다", async () => {
    render(<RunsView />);
    fireEvent.click(screen.getByRole("button", { name: "실패 · 멈춤" }));
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ status: ["failed", "interrupted"], page: 1, limit: 50 }),
    );
    expect(await screen.findByText("조건에 맞는 실행이 없습니다")).toBeInTheDocument();
  });

  it("읽지 못한 것과 0건을 구분한다", async () => {
    listRuns.mockRejectedValueOnce(new ApiError(500, "디스크 오류"));
    render(<RunsView />);
    expect(
      await screen.findByText("실행 기록을 불러오지 못했습니다: 디스크 오류"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("아직 글을 만든 적이 없습니다")).toBeInTheDocument();
  });
});
