import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { api } from "../../api/client";
import type { BlogFormat } from "../../types/format";
import { Launcher } from "../editor/Launcher";

vi.mock("../../api/client", () => ({
  api: {
    formats: {
      list: vi.fn().mockResolvedValue({ data: [] }),
      suggest: vi.fn().mockResolvedValue({ data: [] }),
    },
  },
}));

const TUTORIAL: BlogFormat = {
  id: "tutorial",
  name: "실습형",
  name_en: "Tutorial",
  description: "따라 하는 글",
  icon: "T",
  plans: {
    standard: { chars: [7000, 10000], sections: { min: 7, max: 10 } },
    long: { chars: [12000, 15000], sections: { min: 9, max: 12 } },
  },
};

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
      formatId: undefined,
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

  it("예상 형식을 보여 주되 자동이면 형식을 정해 보내지 않는다", async () => {
    vi.mocked(api.formats.list).mockResolvedValueOnce({ success: true, data: [TUTORIAL] });
    vi.mocked(api.formats.suggest).mockResolvedValueOnce({
      success: true,
      data: [{ format_id: "tutorial", name: "실습형", icon: "T", confidence: 1, reason: "" }],
    });
    render(<Launcher onStart={mockOnStart} />);
    fireEvent.change(screen.getByPlaceholderText(/에이전틱 RAG/), {
      target: { value: "직접 구축하기" },
    });
    expect(await screen.findByText(/예상 형식.*7~10섹션 · 7,000~10,000자/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "장문" }));
    expect(screen.getByText(/9~12섹션 · 12,000~15,000자/)).toBeInTheDocument();

    fireEvent.click(screen.getByText("생성 시작").closest("button")!);
    expect(mockOnStart).toHaveBeenCalledWith(
      expect.objectContaining({ formatId: undefined, length: "long" }),
    );
  });

  it("형식을 읽지 못하면 이유를 말하고 다시 읽는다", async () => {
    vi.mocked(api.formats.list).mockRejectedValueOnce(new Error("디스크 오류"));
    render(<Launcher onStart={mockOnStart} />);
    expect(await screen.findByText(/글 형식을 불러오지 못했습니다/)).toBeInTheDocument();
    vi.mocked(api.formats.list).mockResolvedValueOnce({ success: true, data: [TUTORIAL] });
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("실습")).toBeInTheDocument();
  });

  it("renders auto format button", () => {
    render(<Launcher onStart={mockOnStart} />);
    expect(screen.getByText("자동")).toBeInTheDocument();
  });
});
