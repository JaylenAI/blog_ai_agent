import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { GateModal } from "../gate/GateModal";
import { checklistKey } from "../../constants/storage";
import { approveGate, reviseContent, reviseOutline } from "../../services/pipeline/run-actions";
import { useArticleStore } from "../../stores/article-store";
import { usePipelineStore } from "../../stores/pipeline-store";
import { clickBackdrop, pressEscape } from "../../test/dialog";
import {
  makeEvent,
  makeGuide,
  makeReport,
  makeValidation,
  openArticleWithEvents,
  resetRunStores,
} from "../../test/run-fixtures";

vi.mock("../../services/pipeline/run-actions", () => ({
  approveGate: vi.fn().mockResolvedValue(undefined),
  reviseContent: vi.fn().mockResolvedValue(undefined),
  reviseOutline: vi.fn().mockResolvedValue(undefined),
  revalidate: vi.fn(),
}));
vi.mock("../../services/pipeline/validations", () => ({ loadValidations: vi.fn() }));
vi.mock("../../api/client", () => ({
  api: { pipeline: { guide: vi.fn(() => Promise.resolve({ success: true, data: makeGuide() })) } },
}));
vi.mock("../gate/ContentPreview", () => ({
  ContentPreview: ({ section }: { section?: number }) => <div>본문 {section ?? "처음"}</div>,
}));

const ARTICLE_ID = 11;
const RUN_ID = 7;
const onClose = vi.fn();
const show = (gate: "gate_one" | "gate_two") =>
  render(<GateModal gate={gate} runId={RUN_ID} articleId={ARTICLE_ID} onClose={onClose} />);
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const openTab = (name: RegExp) => fireEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetRunStores();
});

describe("아웃라인 검수", () => {
  it("승인하면 본문 생성을 시작한다", () => {
    show("gate_one");
    expect(screen.getByRole("dialog", { name: "아웃라인 검수" })).toBeInTheDocument();
    click("본문 생성 시작");
    expect(approveGate).toHaveBeenCalledWith(ARTICLE_ID, RUN_ID);
  });

  it("고칠 점을 적어야 요청을 보낼 수 있다", () => {
    show("gate_one");
    click("수정 요청");
    expect(button("요청 보내기")).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " 3장을 나눠 주세요 " } });
    click("요청 보내기");
    expect(reviseOutline).toHaveBeenCalledWith(ARTICLE_ID, RUN_ID, "3장을 나눠 주세요");
  });

  it("나중에 · 바깥 · Esc 로 닫는다", () => {
    show("gate_one");
    click("나중에");
    clickBackdrop(screen.getByRole("dialog"));
    pressEscape(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(approveGate).not.toHaveBeenCalled();
  });

  it("실행 중에는 보내는 단추만 막는다", () => {
    openArticleWithEvents([makeEvent({ event_type: "stage_start", stage: "generator" })]);
    show("gate_one");
    expect(button("본문 생성 시작")).toBeDisabled();
    expect(button("수정 요청")).toBeDisabled();
    expect(button("나중에")).toBeEnabled();
  });
});

describe("최종 검수", () => {
  const failed = makeValidation({
    item: "표 개수",
    passed: false,
    message: "비교표가 1개뿐입니다",
    sections: [2],
  });
  const report = (articleId: number) =>
    usePipelineStore.getState().setValidation(articleId, {
      status: "ready",
      report: makeReport([makeValidation({ item: "통과한 항목" }), failed]),
    });

  it("통과하지 못한 항목과 이유를 먼저 보여 준다", () => {
    report(ARTICLE_ID);
    show("gate_two");
    expect(screen.getByText("비교표가 1개뿐입니다")).toBeInTheDocument();
    expect(screen.queryByText("통과한 항목")).not.toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    openTab(/^통과/);
    expect(screen.getByText("통과한 항목")).toBeInTheDocument();
  });

  it("다른 글의 검증 결과를 보여 주지 않는다", () => {
    report(ARTICLE_ID + 1);
    show("gate_two");
    expect(screen.queryByText("비교표가 1개뿐입니다")).not.toBeInTheDocument();
  });

  it("항목의 섹션을 누르면 본문의 그 자리를 연다", () => {
    report(ARTICLE_ID);
    show("gate_two");
    click("섹션 2 보기");
    expect(screen.getByText("본문 2")).toBeInTheDocument();
  });

  it("사람이 확인할 것을 다 확인해야 발행 준비로 넘어간다", async () => {
    show("gate_two");
    openTab(/발행 확인/);
    const boxes = await screen.findAllByRole("checkbox");
    expect(button("발행 준비")).toBeDisabled();
    boxes.forEach((box) => fireEvent.click(box));
    expect(JSON.parse(localStorage.getItem(checklistKey(RUN_ID))!)).toEqual(["read", "facts"]);
    click("발행 준비");
    expect(approveGate).toHaveBeenCalledWith(ARTICLE_ID, RUN_ID);
  });

  it("창을 다시 열어도 확인한 것이 남아 있다", async () => {
    localStorage.setItem(checklistKey(RUN_ID), JSON.stringify(["read", "facts"]));
    show("gate_two");
    await waitFor(() => expect(button("발행 준비")).toBeEnabled());
  });

  it("고칠 점과 고칠 섹션을 골라 보낸다", () => {
    useArticleStore.setState({ articleContent: "## 들어가며\n\n글\n\n## 구조\n\n글\n" });
    report(ARTICLE_ID);
    show("gate_two");
    click("수정 요청");
    expect(button("요청 보내기")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("고칠 점"), { target: { value: "표를 더 넣어 주세요" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /구조.*비교표가 1개뿐입니다/ }));
    click("요청 보내기");
    expect(reviseContent).toHaveBeenCalledWith(ARTICLE_ID, RUN_ID, "표를 더 넣어 주세요", [2]);
  });
});
