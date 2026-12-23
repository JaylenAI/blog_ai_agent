import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { RunPanel } from "../layout/RunPanel";
import { useUIStore } from "../../stores/ui-store";
import { makeEvent, openArticleWithEvents, resetRunStores } from "../../test/run-fixtures";

vi.mock("../tabs", () => ({
  PipelineTab: () => <div data-testid="tab-pipeline" />,
  ReferencesTab: () => <div data-testid="tab-references" />,
  ValidationTab: () => <div data-testid="tab-validation" />,
  HistoryTab: () => <div data-testid="tab-history" />,
}));

describe("RunPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUIStore.setState({ runPanelTab: "pipeline" });
    resetRunStores();
  });

  it("기본 탭(파이프라인)을 렌더링한다", () => {
    render(<RunPanel />);
    expect(screen.getByTestId("tab-pipeline")).toBeInTheDocument();
    expect(screen.getByText("파이프라인")).toBeInTheDocument();
  });

  it("자료 탭으로 전환한다", () => {
    render(<RunPanel />);

    fireEvent.click(screen.getByText("자료"));

    expect(useUIStore.getState().runPanelTab).toBe("references");
    expect(screen.getByTestId("tab-references")).toBeInTheDocument();
  });

  it("검증 탭으로 전환한다", () => {
    render(<RunPanel />);

    fireEvent.click(screen.getByText("검증"));

    expect(useUIStore.getState().runPanelTab).toBe("validation");
    expect(screen.getByTestId("tab-validation")).toBeInTheDocument();
  });

  it("히스토리 탭으로 전환한다", () => {
    render(<RunPanel />);

    fireEvent.click(screen.getByText("히스토리"));

    expect(useUIStore.getState().runPanelTab).toBe("history");
    expect(screen.getByTestId("tab-history")).toBeInTheDocument();
  });

  it("고른 탭만 선택된 것으로 알린다", () => {
    useUIStore.setState({ runPanelTab: "validation" });

    render(<RunPanel />);

    expect(screen.getByRole("tab", { name: "검증" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "파이프라인" })).toHaveAttribute("aria-selected", "false");
  });

  it("화살표로 옆 탭을 고른다", () => {
    render(<RunPanel />);
    fireEvent.keyDown(screen.getByRole("tab", { name: "파이프라인" }), { key: "ArrowRight" });
    expect(useUIStore.getState().runPanelTab).toBe("references");
  });

  it("검증 단계가 시작되면 validation 탭으로 자동 전환된다", () => {
    useUIStore.setState({ runPanelTab: "pipeline" });

    const { rerender } = render(<RunPanel />);
    expect(useUIStore.getState().runPanelTab).toBe("pipeline");

    act(() => {
      openArticleWithEvents([makeEvent({ event_type: "stage_start", stage: "validator" })]);
    });
    rerender(<RunPanel />);

    expect(useUIStore.getState().runPanelTab).toBe("validation");
  });

  it("새 실행이 시작되면 pipeline 탭으로 자동 전환된다", () => {
    useUIStore.setState({ runPanelTab: "references" });

    const { rerender } = render(<RunPanel />);
    expect(useUIStore.getState().runPanelTab).toBe("references");

    act(() => {
      openArticleWithEvents([makeEvent({ event_type: "stage_start", stage: "router" })]);
    });
    rerender(<RunPanel />);

    expect(useUIStore.getState().runPanelTab).toBe("pipeline");
  });
});
