import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ValidationTab } from "../tabs/ValidationTab";
import { revalidate } from "../../services/pipeline/run-actions";
import { loadValidations, type ValidationState } from "../../services/pipeline/validations";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { makeArticle, makeReport, makeValidation, resetRunStores } from "../../test/run-fixtures";

vi.mock("../../services/pipeline/validations", () => ({ loadValidations: vi.fn() }));
vi.mock("../../services/pipeline/run-actions", () => ({ revalidate: vi.fn() }));

const ARTICLE_ID = 3;

function show(state?: ValidationState) {
  useArticleStore.setState({ activeArticle: makeArticle({ id: ARTICLE_ID }) });
  if (state) usePipelineStore.getState().setValidation(ARTICLE_ID, state);
  return render(<ValidationTab />);
}

describe("ValidationTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRunStores();
  });

  it("글을 열지 않았으면 안내를 보여 준다", () => {
    render(<ValidationTab />);
    expect(screen.getByText("글을 열면 검증 결과가 보입니다")).toBeInTheDocument();
  });

  it("읽는 중 · 검증 전 · 읽기 실패를 서로 다르게 말한다", () => {
    const { unmount } = show();
    expect(screen.getByRole("status")).toBeInTheDocument();
    unmount();

    const empty = show({ status: "ready", report: null });
    expect(screen.getByText("아직 검증하지 않은 글입니다")).toBeInTheDocument();
    empty.unmount();

    show({ status: "failed", report: null, error: "서버에 연결할 수 없습니다" });
    expect(screen.getByRole("alert")).toHaveTextContent("서버에 연결할 수 없습니다");
    fireEvent.click(screen.getByText("다시 시도"));
    expect(loadValidations).toHaveBeenCalledWith(ARTICLE_ID);
  });

  it("다시 읽는 동안에도 전에 읽은 결과를 그대로 둔다", () => {
    show({ status: "loading", report: makeReport([makeValidation({ item: "H1 태그" })]) });
    expect(screen.getByText("H1 태그")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("요약과 분류별 항목을 보여 준다", () => {
    const { container } = show({
      status: "ready",
      report: makeReport([
        makeValidation({ category: "geo", item: "출처 수", score: 0.72 }),
        makeValidation({ category: "style", item: "격식체" }),
        makeValidation({ category: "seo", item: "메타 설명" }),
        makeValidation({ category: "seo", item: "H1 태그", passed: false, score: 0.3 }),
      ]),
    });
    const titles = [...container.querySelectorAll(".vl-section-title")].map((el) => el.textContent);
    expect(titles).toEqual([
      expect.stringContaining("글 양식"),
      expect.stringContaining("SEO"),
      expect.stringContaining("GEO"),
    ]);
    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByText("72%")).toBeInTheDocument();
  });

  it("통과하지 못한 항목에만 이유를 붙인다", () => {
    show({
      status: "ready",
      report: makeReport([
        makeValidation({ item: "통과", message: "좋습니다" }),
        makeValidation({ item: "실패", passed: false, message: "소제목이 없습니다" }),
      ]),
    });
    expect(screen.getByText("소제목이 없습니다")).toBeInTheDocument();
    expect(screen.queryByText("좋습니다")).not.toBeInTheDocument();
  });

  it("검증한 뒤 본문이 바뀌었으면 알리고 다시 검증할 수 있다", () => {
    show({ status: "ready", report: { ...makeReport(), outdated: true } });
    fireEvent.click(screen.getByRole("button", { name: "다시 검증" }));
    expect(revalidate).toHaveBeenCalledWith(ARTICLE_ID);
  });
});
