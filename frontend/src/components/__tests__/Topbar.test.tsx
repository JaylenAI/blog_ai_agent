import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Topbar } from "../layout/Topbar";
import { useArticleStore } from "../../stores/article-store";
import { useProfileStore } from "../../stores/profile-store";
import { useUIStore } from "../../stores/ui-store";
import { cancelRun, retryRun } from "../../services/pipeline/run-actions";
import { makeArticle, makeEvent, openArticleWithEvents, resetRunStores } from "../../test/run-fixtures";

vi.mock("../../api/client", () => ({
  api: {
    pipeline: {
      cancel: vi.fn().mockResolvedValue(undefined),
    },
    articles: {
      getContent: vi.fn().mockResolvedValue("content"),
      saveObsidian: vi.fn().mockResolvedValue({ success: true, data: { path: "/v/a.md", name: "a.md" } }),
    },
  },
}));

vi.mock("../../services/pipeline/run-actions", () => ({
  cancelRun: vi.fn().mockResolvedValue(true),
  retryRun: vi.fn().mockResolvedValue(undefined),
  revalidate: vi.fn().mockResolvedValue(undefined),
}));

describe("Topbar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRunStores();
    useProfileStore.setState({
      profile: { author: "글쓴이", blog_name: "내 블로그", blog_url: "", avatar_initials: "" },
    });
    useUIStore.setState({
      theme: "light",
      layout: "wide",
      docked: { sidebar: true, run: true },
      drawer: null,
      publishKitOpen: false,
    });
  });

  it("breadcrumb에 '새 글'을 표시한다 (activeArticle이 없을 때)", () => {
    render(<Topbar />);
    expect(screen.getByText("새 글")).toBeInTheDocument();
    expect(screen.getByText("내 블로그")).toBeInTheDocument();
  });

  it("activeArticle이 있을 때 제목을 breadcrumb에 표시한다", () => {
    const article = makeArticle({ title: "React 심층분석" });
    useArticleStore.setState({ activeArticle: article });

    render(<Topbar />);
    expect(screen.getByText("React 심층분석")).toBeInTheDocument();
    expect(screen.getByText("초안")).toBeInTheDocument();
  });

  it("넓은 화면에서는 옆 칸을 접고 편다", () => {
    render(<Topbar />);
    fireEvent.click(screen.getByRole("button", { name: "메뉴 열고 닫기" }));
    fireEvent.click(screen.getByRole("button", { name: "실행 정보" }));
    expect(useUIStore.getState().docked).toEqual({ sidebar: false, run: false });
    expect(useUIStore.getState().drawer).toBeNull();
  });

  it("좁은 화면에서는 같은 버튼이 서랍을 연다", () => {
    useUIStore.setState({ layout: "narrow" });
    render(<Topbar />);
    fireEvent.click(screen.getByRole("button", { name: "메뉴 열고 닫기" }));
    expect(useUIStore.getState().drawer).toBe("sidebar");
    fireEvent.click(screen.getByRole("button", { name: "실행 정보" }));
    expect(useUIStore.getState().drawer).toBe("run");
    expect(useUIStore.getState().docked).toEqual({ sidebar: true, run: true });
  });

  it("버튼에 바뀔 테마를 적고, 누르면 바꾼다", () => {
    render(<Topbar />);
    fireEvent.click(screen.getByRole("button", { name: "어둡게" }));
    expect(useUIStore.getState().theme).toBe("dark");
    expect(screen.getByRole("button", { name: "밝게" })).toBeInTheDocument();
  });

  it("자료수집 중이면 상태를 표시한다", () => {
    openArticleWithEvents([makeEvent({ event_type: "stage_start", stage: "researcher" })]);
    render(<Topbar />);
    expect(screen.getByText("Researcher · 자료수집 중")).toBeInTheDocument();
  });

  it("다른 글이 도는 동안에는 상태도 취소 버튼도 표시하지 않는다", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "stage_start", stage: "researcher", data: { run_id: 3 } })],
      makeArticle({ id: 1 }),
    );
    useArticleStore.setState({ activeArticle: makeArticle({ id: 2, title: "다른 글" }) });
    render(<Topbar />);
    expect(screen.queryByText("Researcher · 자료수집 중")).not.toBeInTheDocument();
    expect(screen.queryByText("취소")).not.toBeInTheDocument();
  });

  it("취소는 글 번호가 아니라 실행 번호로 요청한다", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "stage_start", stage: "router", data: { run_id: 33 } })],
      makeArticle({ id: 7 }),
    );
    render(<Topbar />);
    fireEvent.click(screen.getByText("취소"));
    expect(cancelRun).toHaveBeenCalledWith(7, 33);
  });

  it("실패하면 재시도 버튼을 표시한다", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "stage_error", stage: "generator", data: { run_id: 5 } })],
      makeArticle({ id: 7 }),
    );
    render(<Topbar />);
    expect(screen.getByText("Generator · 멈춤")).toBeInTheDocument();
    fireEvent.click(screen.getByText("재시도"));
    expect(retryRun).toHaveBeenCalledWith(7, 5);
  });

  it("서버가 꺼져 멈췄으면 이어서 할 수 있다", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "pipeline_interrupted", stage: "generator", data: { run_id: 5 } })],
      makeArticle({ id: 7 }),
    );
    render(<Topbar />);
    fireEvent.click(screen.getByText("이어서 하기"));
    expect(retryRun).toHaveBeenCalledWith(7, 5);
  });

  it("검수 대기 상태를 누르면 검수 창을 연다", () => {
    openArticleWithEvents(
      [makeEvent({ event_type: "gate_pending", stage: "gate_two", data: { run_id: 9 } })],
      makeArticle({ id: 7 }),
    );
    render(<Topbar />);
    fireEvent.click(screen.getByText("Gate 2 · 최종 검수 대기"));
    expect(useArticleStore.getState().gateModal).toEqual({
      gate: "gate_two",
      runId: 9,
      articleId: 7,
    });
  });

  it("실행한 적이 없으면 상태를 표시하지 않는다", () => {
    const { container } = render(<Topbar />);
    expect(container.querySelector(".pipeline-pill")).not.toBeInTheDocument();
  });
});
