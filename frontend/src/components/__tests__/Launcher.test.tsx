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
  example_topic: "MCP 서버 직접 구축하기",
  plans: {
    standard: { chars: [7000, 10000], sections: { min: 7, max: 10 } },
    long: { chars: [12000, 15000], sections: { min: 9, max: 12 } },
  },
};

const topic = () => screen.getByLabelText<HTMLTextAreaElement>("주제");
const start = () => screen.getByRole("button", { name: /생성 시작/ });
const write = (value: string) => fireEvent.change(topic(), { target: { value } });

describe("Launcher", () => {
  const onStart = vi.fn();

  beforeEach(() => {
    onStart.mockReset().mockResolvedValue(undefined);
    vi.mocked(api.formats.list).mockResolvedValue({ success: true, data: [TUTORIAL] });
  });

  it("주제 없이 시작하면 이유를 말하고 시작하지 않는다", async () => {
    render(<Launcher onStart={onStart} />);
    await screen.findByRole("button", { name: /실습형$/, pressed: false });
    fireEvent.click(start());
    expect(screen.getByRole("alert")).toHaveTextContent("주제를 적어 주세요");
    expect(topic()).toHaveFocus();
    expect(onStart).not.toHaveBeenCalled();

    write("테스트 주제");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("적은 주제와 고른 분량으로 시작한다", async () => {
    render(<Launcher onStart={onStart} />);
    write("  테스트 주제 ");
    fireEvent.click(screen.getByRole("button", { name: "장문" }));
    fireEvent.click(screen.getByLabelText("아웃라인 검수 건너뛰기"));
    await act(async () => fireEvent.click(start()));
    expect(onStart).toHaveBeenCalledWith({
      topic: "테스트 주제",
      formatId: undefined,
      length: "long",
      autoGateOne: true,
    });
  });

  it("시작을 기다리는 동안 다시 누를 수 없고 끝나면 풀린다", async () => {
    let finish = () => {};
    onStart.mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
    render(<Launcher onStart={onStart} />);
    write("테스트 주제");
    fireEvent.click(start());
    expect(topic()).toBeDisabled();
    await act(async () => finish());
    expect(topic()).toBeEnabled();
  });

  it("서버가 거절하면 그 이유를 보이고 적은 것을 남긴다", async () => {
    onStart.mockRejectedValueOnce(new Error("주제: 2자 이상이어야 합니다"));
    render(<Launcher onStart={onStart} />);
    write("가");
    fireEvent.click(start());
    expect(await screen.findByRole("alert")).toHaveTextContent("2자 이상이어야 합니다");
    expect(topic()).toHaveValue("가");
  });

  it("예시를 누르면 주제와 형식을 채우고 시작하지는 않는다", async () => {
    render(<Launcher onStart={onStart} />);
    fireEvent.click(await screen.findByRole("button", { name: /MCP 서버 직접 구축하기/ }));
    expect(topic()).toHaveValue(TUTORIAL.example_topic);
    expect(screen.getByRole("button", { name: /실습형$/, pressed: true })).toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(start()));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ formatId: "tutorial" }));
  });

  it("예상 형식을 보여 주되 자동이면 형식을 정해 보내지 않는다", async () => {
    vi.mocked(api.formats.suggest).mockResolvedValueOnce({
      success: true,
      data: [{ format_id: "tutorial", name: "실습형", icon: "T", confidence: 1, reason: "" }],
    });
    render(<Launcher onStart={onStart} />);
    write("직접 구축하기");
    expect(await screen.findByText(/예상: 실습형 · 7~10섹션 · 7,000~10,000자/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "장문" }));
    expect(screen.getByText(/9~12섹션 · 12,000~15,000자/)).toBeInTheDocument();
    await act(async () => fireEvent.click(start()));
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ formatId: undefined }));
  });

  it("형식을 읽지 못하면 이유를 말하고 다시 읽는다", async () => {
    vi.mocked(api.formats.list).mockRejectedValueOnce(new Error("디스크 오류"));
    render(<Launcher onStart={onStart} />);
    expect(await screen.findByText(/글 형식을 불러오지 못했습니다: 디스크 오류/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("button", { name: /실습형$/, pressed: false })).toBeInTheDocument();
  });
});
