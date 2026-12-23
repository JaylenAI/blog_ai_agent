import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { Launcher } from "../editor/Launcher";

vi.mock("../../api/client", () => ({
  api: {
    formats: {
      list: vi.fn().mockResolvedValue({ data: [] }),
      suggest: vi.fn().mockResolvedValue({ data: [] }),
    },
  },
}));

describe("Launcher", () => {
  const mockOnStart = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    mockOnStart.mockClear();
  });

  it("renders heading and input", () => {
    render(<Launcher onStart={mockOnStart} />);
    expect(screen.getByText("오늘은 어떤 주제로 쓸까요?")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/에이전틱 RAG/)).toBeInTheDocument();
  });

  it("submit button is disabled when input is empty", () => {
    render(<Launcher onStart={mockOnStart} />);
    const submitBtn = screen.getByText("생성 시작").closest("button")!;
    expect(submitBtn).toBeDisabled();
  });

  it("submit button is enabled when input has text", () => {
    render(<Launcher onStart={mockOnStart} />);
    const textarea = screen.getByPlaceholderText(/에이전틱 RAG/);
    fireEvent.change(textarea, { target: { value: "테스트 주제" } });
    const submitBtn = screen.getByText("생성 시작").closest("button")!;
    expect(submitBtn).not.toBeDisabled();
  });

  it("calls onStart when submit is clicked", () => {
    render(<Launcher onStart={mockOnStart} />);
    const textarea = screen.getByPlaceholderText(/에이전틱 RAG/);
    fireEvent.change(textarea, { target: { value: "테스트 주제" } });
    const submitBtn = screen.getByText("생성 시작").closest("button")!;
    fireEvent.click(submitBtn);
    expect(mockOnStart).toHaveBeenCalledWith({
      topic: "테스트 주제",
      autoGateOne: expect.any(Boolean),
      formatId: expect.any(String),
      length: "standard",
    });
  });

  it("글을 만드는 동안 다시 누를 수 없고 끝나면 풀린다", async () => {
    let finish = () => {};
    mockOnStart.mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
    render(<Launcher onStart={mockOnStart} />);
    const textarea = screen.getByPlaceholderText(/에이전틱 RAG/);
    fireEvent.change(textarea, { target: { value: "테스트 주제" } });
    fireEvent.click(screen.getByText("생성 시작").closest("button")!);
    expect(textarea).toBeDisabled();
    await act(async () => finish());
    expect(textarea).not.toBeDisabled();
  });

  it("renders suggestion cards", () => {
    render(<Launcher onStart={mockOnStart} />);
    expect(screen.getByText("에이전틱 RAG 완벽 가이드 2026")).toBeInTheDocument();
    expect(screen.getByText("MCP 서버 직접 구축하기")).toBeInTheDocument();
  });

  it("clicking suggestion card calls onStart with card title", () => {
    render(<Launcher onStart={mockOnStart} />);
    const card = screen.getByText("MCP 서버 직접 구축하기").closest("button")!;
    fireEvent.click(card);
    expect(mockOnStart).toHaveBeenCalledWith(
      expect.objectContaining({ topic: "MCP 서버 직접 구축하기", formatId: "tutorial" }),
    );
  });

  it("renders auto format button", () => {
    render(<Launcher onStart={mockOnStart} />);
    expect(screen.getByText("자동")).toBeInTheDocument();
  });
});
