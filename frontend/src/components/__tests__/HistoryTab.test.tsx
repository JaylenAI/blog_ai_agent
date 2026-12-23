import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { formatDateTime } from "../../services/format-time";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { useToastStore } from "../../stores/toast-store";
import { makeArticle, resetRunStores } from "../../test/run-fixtures";
import { HistoryTab } from "../tabs/HistoryTab";

vi.mock("../../api/client", () => ({
  api: {
    articles: {
      get: vi.fn(),
      getContent: vi.fn(),
      listVersions: vi.fn(),
      getVersionContent: vi.fn(),
      restoreVersion: vi.fn(),
    },
  },
}));
const articles = vi.mocked(api.articles);

const VERSIONS = [
  { version_id: "v1", timestamp: "2026-01-01T01:00:00Z", size: 2048, word_count: 500 },
  { version_id: "v2", timestamp: "2026-01-02T05:30:00Z", size: 4096, word_count: 1200 },
];

const openArticle = () => useArticleStore.setState({ activeArticle: makeArticle() });

describe("HistoryTab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useToastStore.setState({ toasts: [] });
    articles.get.mockResolvedValue({ success: true, data: makeArticle() });
    articles.listVersions.mockResolvedValue({ success: true, data: VERSIONS });
  });

  it("연 글이 없으면 무엇을 하면 되는지 말한다", () => {
    render(<HistoryTab />);
    expect(screen.getByText("글을 열면 저장된 버전이 보입니다")).toBeInTheDocument();
  });

  it("버전마다 때와 글자 수를 보여 준다", async () => {
    openArticle();
    render(<HistoryTab />);
    expect(await screen.findByText("2개")).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(VERSIONS[0]!.timestamp))).toBeInTheDocument();
    expect(screen.getByText("500자")).toBeInTheDocument();
    expect(screen.getByText("1,200자")).toBeInTheDocument();
  });

  it("읽지 못한 것과 0건을 구분한다", async () => {
    articles.listVersions.mockRejectedValueOnce(new ApiError(500, "디스크 오류"));
    openArticle();
    render(<HistoryTab />);
    expect(
      await screen.findByText("저장된 버전을 불러오지 못했습니다: 디스크 오류"),
    ).toBeInTheDocument();

    articles.listVersions.mockResolvedValue({ success: true, data: [] });
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText(/저장된 버전이 없습니다/)).toBeInTheDocument();
  });

  it("미리보기는 그 버전의 본문을 보여 준다", async () => {
    articles.getVersionContent.mockResolvedValue("# 예전 본문");
    openArticle();
    render(<HistoryTab />);
    const [preview] = await screen.findAllByRole("button", { name: /미리보기$/ });
    fireEvent.click(preview!);
    expect(await screen.findByRole("heading", { name: "예전 본문" })).toBeInTheDocument();
    expect(articles.getVersionContent).toHaveBeenCalledWith(1, "v1");
  });

  it("바뀌는 곳을 보여 주고 나서 되돌린다", async () => {
    useArticleStore.setState({ articleContent: "# 지금 본문" });
    articles.getVersionContent.mockResolvedValue("# 예전 본문");
    articles.restoreVersion.mockResolvedValue({
      success: true,
      data: { restored: true, word_count: 500 },
    });
    articles.getContent.mockResolvedValue("# 예전 본문");
    openArticle();
    render(<HistoryTab />);
    const [restore] = await screen.findAllByRole("button", { name: /버전으로 되돌리기$/ });
    fireEvent.click(restore!);
    expect(articles.restoreVersion).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog", { name: "이전 본문으로 되돌리기" });
    expect(await within(dialog).findByText("사라지는 줄 1")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "되돌리기" }));
    await waitFor(() => expect(useArticleStore.getState().articleContent).toBe("# 예전 본문"));
    expect(articles.restoreVersion).toHaveBeenCalledWith(1, "v1");
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe("이전 본문으로 되돌렸습니다");
  });

  it("글을 만드는 동안에는 되돌릴 수 없다", async () => {
    openArticle();
    render(<HistoryTab />);
    const [restore] = await screen.findAllByRole("button", { name: /버전으로 되돌리기$/ });
    act(() => usePipelineStore.getState().patchRun(1, { status: "running" }));
    expect(restore).toBeDisabled();
  });
});
