import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { useArticleStore } from "../../stores/article-store";
import { makeListItem, pageOf, resetRunStores } from "../../test/run-fixtures";
import type { ArticleQuery } from "../../types/article";
import { useArticleList } from "../use-article-list";

vi.mock("../../api/client", () => ({ api: { articles: { list: vi.fn() } } }));
const list = vi.mocked(api.articles.list);

describe("useArticleList", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
  });

  it("글을 읽고 이름을 기억한다", async () => {
    list.mockResolvedValue(pageOf([makeListItem({ id: 7, title: null, topic: "주제" })]));
    const { result } = renderHook(() => useArticleList({ q: "" }));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data?.total).toBe(1));
    expect(useArticleStore.getState().names[7]).toBe("주제");
  });

  it("조건이 같으면 다시 읽지 않고, 바뀌면 앞의 요청을 그만둔다", async () => {
    list.mockReturnValue(new Promise(() => undefined));
    const { rerender } = renderHook((query: ArticleQuery) => useArticleList(query), {
      initialProps: { q: "가" },
    });
    rerender({ q: "가" });
    expect(list).toHaveBeenCalledOnce();

    rerender({ q: "가나" });
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[0]?.[1]?.aborted).toBe(true);
    expect(list.mock.calls[1]?.[1]?.aborted).toBe(false);
  });

  it("글이 바뀌면 다시 읽는다", async () => {
    list.mockResolvedValue(pageOf([]));
    const { result } = renderHook(() => useArticleList({}));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => useArticleStore.getState().markArticlesChanged());
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it("읽지 못하면 이유를 남기고, 다시 시도하면 지운다", async () => {
    list.mockRejectedValueOnce(new ApiError(500, "디스크가 가득 찼습니다"));
    const { result } = renderHook(() => useArticleList({}));
    await waitFor(() => expect(result.current.failure).toBe("디스크가 가득 찼습니다"));
    expect(result.current.data).toBeNull();

    list.mockResolvedValueOnce(pageOf([]));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.failure).toBeNull());
    expect(result.current.data?.total).toBe(0);
  });
});
