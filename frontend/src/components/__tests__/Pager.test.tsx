import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Highlight } from "../common/Highlight";
import { Pager } from "../lists/Pager";

const numbers = () => screen.getAllByRole("button", { name: /^\d+쪽$/ }).map((b) => b.textContent);

describe("Pager", () => {
  it("한 쪽뿐이면 나오지 않는다", () => {
    const { container } = render(<Pager page={1} total={20} limit={20} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    [1, ["1", "2", "3", "4", "5", "6", "7"]],
    [50, ["47", "48", "49", "50", "51", "52", "53"]],
    [100, ["94", "95", "96", "97", "98", "99", "100"]],
  ])("%d쪽에서는 번호 일곱 개를 보여 준다", (page, expected) => {
    render(<Pager page={page} total={2000} limit={20} onChange={vi.fn()} />);
    expect(numbers()).toEqual(expected);
    expect(screen.getByRole("button", { current: "page" })).toHaveTextContent(String(page));
  });

  it("끝에서는 더 가지 못하고, 누르면 그 쪽을 알린다", () => {
    const onChange = vi.fn();
    render(<Pager page={3} total={41} limit={20} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "다음 쪽" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "이전 쪽" }));
    fireEvent.click(screen.getByRole("button", { name: "첫 쪽" }));
    expect(onChange.mock.calls).toEqual([[2], [1]]);
  });
});

describe("좁은 자리의 Pager", () => {
  it("번호 대신 지금 쪽만 보여 준다", () => {
    render(<Pager page={3} total={75} limit={1} compact onChange={vi.fn()} />);
    expect(numbers).toThrow();
    expect(screen.getByText("3 / 75")).toBeInTheDocument();
  });
});

describe("Highlight", () => {
  it("낱말마다 표시하고 특수 문자도 글자로 본다", () => {
    const { container } = render(<Highlight text="C++ 와 react, React" query="c++ REACT" />);
    expect([...container.querySelectorAll("mark")].map((m) => m.textContent)).toEqual([
      "C++",
      "react",
      "React",
    ]);
    expect(container).toHaveTextContent("C++ 와 react, React");
  });
});
