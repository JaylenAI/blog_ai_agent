import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { PipelineTab } from "../tabs/PipelineTab";
import { useArticleStore } from "../../stores/article-store";
import { makeArticle, makeEvent, openArticleWithEvents, resetRunStores } from "../../test/run-fixtures";

describe("PipelineTab", () => {
  beforeEach(() => {
    resetRunStores();
  });

  it("renders all pipeline stage names", () => {
    render(<PipelineTab />);
    expect(screen.getByText("Router")).toBeInTheDocument();
    expect(screen.getByText("Researcher")).toBeInTheDocument();
    expect(screen.getByText("Outliner")).toBeInTheDocument();
    expect(screen.getByText("Gate 1")).toBeInTheDocument();
    expect(screen.getByText("Generator")).toBeInTheDocument();
    expect(screen.getByText("Validator")).toBeInTheDocument();
    expect(screen.getByText("Gate 2")).toBeInTheDocument();
    expect(screen.getByText("Publisher")).toBeInTheDocument();
  });

  it("shows stage descriptions", () => {
    render(<PipelineTab />);
    expect(
      screen.getByText(/주제 분석 · 키워드 추출 · 분량 결정/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/4-channel 자료수집/),
    ).toBeInTheDocument();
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
    expect(screen.getByText("Gate 1").closest(".pl-stage")?.className).toContain("done");
    expect(screen.queryByText("아웃라인 검수 열기")).not.toBeInTheDocument();
  });

  it("displays librarian cards when researcher is active", () => {
    openArticleWithEvents([
        makeEvent({
          event_type: "stage_start",
          stage: "researcher",
          message: "Research started",
        }),
      ]);

    render(<PipelineTab />);
    expect(screen.getByText("librarian-official")).toBeInTheDocument();
    expect(screen.getByText("librarian-github")).toBeInTheDocument();
    expect(screen.getByText("librarian-blog-en")).toBeInTheDocument();
    expect(screen.getByText("librarian-blog-kr")).toBeInTheDocument();
  });
});
