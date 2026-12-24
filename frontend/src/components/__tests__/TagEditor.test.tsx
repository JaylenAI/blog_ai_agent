import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../api/client";
import { ApiError } from "../../api/errors";
import { makeArticle } from "../../test/run-fixtures";
import { TagEditor } from "../publish/TagEditor";

vi.mock("../../api/client", () => ({ api: { articles: { update: vi.fn() } } }));
const update = vi.mocked(api.articles.update);

function Editor({ initial }: { initial: string[] }) {
  const [tags, setTags] = useState(initial);
  return <TagEditor articleId={1} tags={tags} onChange={(article) => setTags(article.tags)} />;
}

const input = () => screen.getByRole("textbox", { name: /태그 편집/ });

describe("TagEditor", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    update.mockImplementation(async (_, { tags = [] }) => ({
      success: true,
      data: makeArticle({ tags: [...tags] }),
    }));
  });

  it("쉼표로 여러 태그를 한 번에 저장한다", async () => {
    render(<Editor initial={["AI"]} />);
    await userEvent.type(input(), "RAG, #캐시, AI{Enter}");
    expect(await screen.findByText("캐시")).toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(1, { tags: ["AI", "RAG", "캐시"] });
    expect(input()).toHaveValue("");
  });

  it("이미 있는 태그와 한도를 넘는 태그는 저장하지 않고 까닭을 말한다", async () => {
    render(<Editor initial={["AI"]} />);
    await userEvent.type(input(), "AI{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("이미 있는 태그입니다");

    await userEvent.clear(input());
    await userEvent.type(input(), "1,2,3,4,5,6,7,8,9,10{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("1개를 줄여 주세요");
    expect(update).not.toHaveBeenCalled();
  });

  it("서버가 거절하면 태그를 그대로 두고 까닭을 보여 준다", async () => {
    update.mockRejectedValue(new ApiError(409, "지금은 고칠 수 없습니다"));
    render(<Editor initial={["AI"]} />);
    fireEvent.click(screen.getByRole("button", { name: "AI 태그 삭제" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("지금은 고칠 수 없습니다");
    expect(screen.getByText("AI")).toBeInTheDocument();
  });
});
