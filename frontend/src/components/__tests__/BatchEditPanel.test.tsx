import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { useArticleStore } from "../../stores/article-store";
import { useToastStore } from "../../stores/toast-store";
import { makeArticle } from "../../test/run-fixtures";
import { BatchEditPanel } from "../panels/BatchEditPanel";

vi.mock("../../api/client", () => ({
  api: { articles: { list: vi.fn() }, settings: { batchUpdate: vi.fn() } },
}));

const batchUpdate = vi.mocked(api.settings.batchUpdate);
const toasts = () => useToastStore.getState().toasts.map((t) => t.message);

function serverHas(category: string | null) {
  const items = [makeArticle({ id: 1, title: "첫 글", category })];
  vi.mocked(api.articles.list).mockResolvedValue({
    success: true,
    data: { items, total: 1, page: 1, limit: 20 },
  });
}

async function applyCategory(category: string) {
  render(<BatchEditPanel />);
  fireEvent.click(await screen.findByLabelText("첫 글"));
  const apply = screen.getByRole("button", { name: "1개 아티클에 적용" });
  expect(apply).toBeDisabled();
  fireEvent.change(screen.getByPlaceholderText(/새 카테고리/), { target: { value: category } });
  serverHas(category);
  fireEvent.click(apply);
}

describe("BatchEditPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useToastStore.setState({ toasts: [] });
    serverHas(null);
    useArticleStore.setState({ articles: [], activeArticle: makeArticle({ id: 1 }) });
  });

  it("고친 내용을 목록과 열린 글에 바로 보여 주고, 지워진 글은 따로 알린다", async () => {
    batchUpdate.mockResolvedValue({ success: true, data: { updated: 1, not_found: [9] } });
    await applyCategory("AI");

    await waitFor(() => expect(useArticleStore.getState().activeArticle?.category).toBe("AI"));
    expect(batchUpdate).toHaveBeenCalledWith({ article_ids: [1], category: "AI" });
    expect(toasts()).toEqual(["글 1개를 고쳤습니다. 1개는 이미 지워져 고치지 못했습니다"]);
  });

  it("실패하면 서버가 말한 이유를 보여 준다", async () => {
    batchUpdate.mockRejectedValue(new ApiError(422, "카테고리: 50자 이하여야 합니다"));
    await applyCategory("AI");
    await waitFor(() => expect(toasts()).toEqual(["일괄 편집 실패: 카테고리: 50자 이하여야 합니다"]));
  });
});
