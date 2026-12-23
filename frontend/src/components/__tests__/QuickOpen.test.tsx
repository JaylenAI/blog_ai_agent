import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { useArticleStore } from "../../stores/article-store";
import { useUIStore } from "../../stores/ui-store";
import { makeListItem, pageOf, resetRunStores } from "../../test/run-fixtures";
import { QuickOpen } from "../quick-open/QuickOpen";

vi.mock("../../api/client", () => ({ api: { articles: { list: vi.fn(), get: vi.fn() } } }));
const list = vi.mocked(api.articles.list);
const onClose = vi.fn();
const chosen = () => screen.getByRole("option", { selected: true });

describe("QuickOpen", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetRunStores();
    useUIStore.setState({ sidebarPanel: null });
    list.mockResolvedValue(pageOf([makeListItem({ id: 7, title: "첫 글" })]));
  });

  it("처음에는 최근 글을 앞에 두고, 화살표는 끝에서 처음으로 돈다", async () => {
    render(<QuickOpen onClose={onClose} />);
    expect(await screen.findByRole("option", { name: /첫 글/ })).toBe(chosen());
    await userEvent.keyboard("{ArrowUp}");
    expect(chosen()).toHaveTextContent("종합 설정");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onClose).toHaveBeenCalled();
    expect(useArticleStore.getState().activeArticle?.id).toBe(7);
  });

  it("화면 이름은 띄어쓰기 없이 적어도 찾는다", async () => {
    render(<QuickOpen onClose={onClose} />);
    await userEvent.type(screen.getByRole("combobox"), "종합설정{Enter}");
    expect(useUIStore.getState().sidebarPanel).toBe("settings");
  });

  it("글을 읽지 못한 것과 없는 것을 구분해 말한다", async () => {
    list.mockRejectedValue(new Error("서버가 응답하지 않습니다"));
    render(<QuickOpen onClose={onClose} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("서버가 응답하지 않습니다");
    expect(screen.queryByText("찾은 글이 없습니다")).not.toBeInTheDocument();
  });
});
