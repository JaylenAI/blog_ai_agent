import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RewriteNote } from "../validation/RewriteNote";

const REWRITE = { attempts: 1, score_before: 0.8, score_after: 0.96, sections: [2, 5], kept_reason: "" };

describe("RewriteNote", () => {
  it("고쳐 쓴 섹션과 달라진 통과율을 알린다", () => {
    const onSection = vi.fn();
    render(<RewriteNote rewrite={REWRITE} onSection={onSection} />);
    expect(screen.getByRole("note").textContent).toContain("80%에서 96%로");
    expect(screen.getAllByRole("button")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "섹션 5 보기" }));
    expect(onSection).toHaveBeenCalledWith(5);
  });

  it("원문을 두었으면 이유를 알린다", () => {
    render(
      <RewriteNote
        rewrite={{ ...REWRITE, score_after: 0.8, sections: [], kept_reason: "소제목이 바뀌었습니다" }}
      />,
    );
    expect(screen.getByRole("note").textContent).toBe("1번째 시도: 소제목이 바뀌었습니다");
  });
});
