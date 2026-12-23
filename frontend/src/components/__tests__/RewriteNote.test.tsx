import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RewriteNote } from "../validation/RewriteNote";

const REWRITE = { attempts: 1, score_before: 0.8, score_after: 0.96, sections: [2, 5], kept_reason: "" };

describe("RewriteNote", () => {
  it("고쳐 쓴 섹션과 달라진 통과율을 알린다", () => {
    render(<RewriteNote rewrite={REWRITE} />);
    const text = screen.getByRole("note").textContent;
    expect(text).toContain("섹션 2, 5");
    expect(text).toContain("80%에서 96%로");
  });

  it("원문을 두었으면 이유를 알린다", () => {
    render(
      <RewriteNote
        rewrite={{ ...REWRITE, score_after: 0.8, sections: [], kept_reason: "소제목이 바뀌었습니다" }}
      />,
    );
    expect(screen.getByRole("note").textContent).toBe("1번째 시도: 소제목이 바뀌었습니다");
  });

  it("고쳐 쓰지 않았으면 아무것도 보이지 않는다", () => {
    const { container } = render(<RewriteNote rewrite={null} />);
    expect(container.childElementCount).toBe(0);
  });
});
