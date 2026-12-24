import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { api } from "../../api/client";
import { PIPELINE_STAGES } from "../../constants/pipeline-stages";
import { useArticleStore } from "../../stores/article-store";
import {
  makeArticle,
  makeEvent,
  makeGuide,
  openArticleWithEvents,
  resetRunStores,
} from "../../test/run-fixtures";
import { PipelineTab } from "../tabs/PipelineTab";

vi.mock("../../api/client", () => ({ api: { pipeline: { guide: vi.fn() } } }));

describe("PipelineTab", () => {
  beforeEach(() => {
    resetRunStores();
    vi.mocked(api.pipeline.guide).mockResolvedValue({ success: true, data: makeGuide() });
  });

  it("단계 이름과 하는 일, 보통 걸리는 시간을 보여 준다", () => {
    render(<PipelineTab />);
    for (const { name } of PIPELINE_STAGES) expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.getByText("여러 곳을 동시에 찾기 · 보통 2~3분")).toBeInTheDocument();
  });

  it("marks completed stages with done class", () => {
    openArticleWithEvents([
        makeEvent({
          event_type: "stage_start",
          stage: "router",
          message: "Router started",
        }),
        makeEvent({
          event_type: "stage_complete",
          stage: "router",
          message: "Router done",
        }),
      ]);

    const { container } = render(<PipelineTab />);
    const routerStage = container.querySelector(".pl-stage.done");
    expect(routerStage).toBeInTheDocument();
  });

  it("marks active stages correctly", () => {
    openArticleWithEvents([
        makeEvent({
          event_type: "stage_start",
          stage: "router",
          message: "Router started",
        }),
      ]);

    const { container } = render(<PipelineTab />);
    const activeStage = container.querySelector(".pl-stage.active");
    expect(activeStage).toBeInTheDocument();
  });

  it("marks error stages with error class", () => {
    openArticleWithEvents([
        makeEvent({
          event_type: "stage_error",
          stage: "router",
          message: "Router failed",
        }),
      ]);

    const { container } = render(<PipelineTab />);
    const errorStage = container.querySelector(".pl-stage.error");
    expect(errorStage).toBeInTheDocument();
  });

  it("shows gate button when gate_pending event exists", () => {
    openArticleWithEvents([
        makeEvent({
          event_type: "gate_pending",
          stage: "gate_one",
          message: "Outline ready",
          data: { run_id: 42 },
        }),
      ]);

    render(<PipelineTab />);
    expect(screen.getByText("아웃라인 검수 열기")).toBeInTheDocument();
  });

  it("shows gate 2 button text for gate_two", () => {
    openArticleWithEvents([
        makeEvent({
          event_type: "gate_pending",
          stage: "gate_two",
          message: "Final review",
          data: { run_id: 10 },
        }),
      ]);

    render(<PipelineTab />);
    expect(screen.getByText("최종 검수 열기")).toBeInTheDocument();
  });

  it("다른 글의 진행은 표시하지 않는다", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "stage_start", stage: "router" })],
      makeArticle({ id: 1 }),
    );
    useArticleStore.setState({ activeArticle: makeArticle({ id: 2 }) });

    const { container } = render(<PipelineTab />);
    expect(container.querySelector(".pl-stage.active")).not.toBeInTheDocument();
  });

  it("검수를 지나 다음 단계로 가면 검수 단계도 끝난 것으로 표시한다", () => {
    openArticleWithEvents([
      makeEvent({ event_type: "gate_pending", stage: "gate_one", data: { run_id: 1 } }),
      makeEvent({ event_type: "stage_start", stage: "generator" }),
    ]);

    render(<PipelineTab />);
    expect(screen.getByText("아웃라인 검수").closest(".pl-stage")?.className).toContain("done");
    expect(screen.queryByText("아웃라인 검수 열기")).not.toBeInTheDocument();
  });

  it("자료를 찾는 곳마다 찾은 수를, 실패하면 이유를 보여 준다", async () => {
    openArticleWithEvents([
      makeEvent({ event_type: "stage_start", stage: "researcher" }),
      makeEvent({
        event_type: "stage_progress",
        stage: "researcher",
        data: { source: "official", count: 4, error: "" },
      }),
      makeEvent({
        event_type: "stage_progress",
        stage: "researcher",
        data: { source: "github", count: 0, error: "사용 한도에 도달했습니다" },
      }),
    ]);

    render(<PipelineTab />);
    expect((await screen.findByText("4건")).closest("li")).toHaveTextContent("공식 문서");
    expect(screen.getByText("실패").closest("li")).toHaveTextContent("GitHub");
    expect(screen.getByText(/사용 한도에 도달했습니다/, { selector: ".lib-reason" })).toBeInTheDocument();
    expect(screen.getByText("찾는 중").closest("li")).toHaveTextContent("영문 블로그");
  });

  it("끝난 실행은 단계마다 걸린 시간을 보여 준다", () => {
    openArticleWithEvents([
      makeEvent({ event_type: "stage_start", stage: "router" }),
      makeEvent({ event_type: "stage_complete", stage: "router", data: { stage_seconds: 12 } }),
      makeEvent({ event_type: "stage_start", stage: "publisher" }),
      makeEvent({ event_type: "stage_complete", stage: "publisher", data: { stage_seconds: 3 } }),
      makeEvent({ event_type: "pipeline_complete", stage: "publisher" }),
    ]);

    render(<PipelineTab />);
    expect(screen.getByRole("heading", { name: "단계별 걸린 시간 모두 15초" })).toBeInTheDocument();
  });
});
