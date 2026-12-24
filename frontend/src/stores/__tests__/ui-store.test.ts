import { describe, it, expect, beforeEach } from "vitest";
import type { PanelSide } from "../../constants/layout";
import { isPanelOpen, useUIStore } from "../ui-store";
import { act } from "@testing-library/react";

beforeEach(() => {
  act(() => {
    useUIStore.setState({
      layout: "wide",
      docked: { sidebar: true, run: true },
      drawer: null,
      runPanelTab: "pipeline",
      theme: "dark",
      sidebarPanel: null,
      publishKitOpen: false,
      editDrafts: {},
    });
  });
});

const isOpen = (side: PanelSide) => isPanelOpen(useUIStore.getState(), side);

describe("useUIStore", () => {
  it("붙어 있는 칸은 접었다 펴고, 배치를 오가도 그대로다", () => {
    act(() => useUIStore.getState().togglePanel("run"));
    expect(isOpen("run")).toBe(false);
    expect(isOpen("sidebar")).toBe(true);
    act(() => useUIStore.getState().setLayout("narrow"));
    act(() => useUIStore.getState().setLayout("wide"));
    expect(isOpen("run")).toBe(false);
  });

  it("좁은 화면의 서랍은 닫힌 채 시작하고 하나만 열린다", () => {
    act(() => useUIStore.getState().setLayout("narrow"));
    expect(isOpen("sidebar")).toBe(false);
    act(() => useUIStore.getState().togglePanel("sidebar"));
    act(() => useUIStore.getState().togglePanel("run"));
    expect(isOpen("sidebar")).toBe(false);
    expect(isOpen("run")).toBe(true);
    act(() => useUIStore.getState().closeDrawer());
    expect(isOpen("run")).toBe(false);
  });

  it("showRunPanel 은 접힌 칸을 펴고 그 탭을 보인다", () => {
    act(() => useUIStore.getState().togglePanel("run"));
    act(() => useUIStore.getState().showRunPanel("validation"));
    expect(isOpen("run")).toBe(true);
    expect(useUIStore.getState().runPanelTab).toBe("validation");
  });

  it("setRunPanelTab updates tab", () => {
    act(() => useUIStore.getState().setRunPanelTab("references"));
    expect(useUIStore.getState().runPanelTab).toBe("references");
  });

  it("setTheme updates theme", () => {
    act(() => useUIStore.getState().setTheme("light"));
    expect(useUIStore.getState().theme).toBe("light");
  });

  it("setSidebarPanel 은 창을 바꾸고, 그 창을 연 서랍은 닫는다", () => {
    act(() => useUIStore.getState().setLayout("narrow"));
    act(() => useUIStore.getState().togglePanel("sidebar"));
    act(() => useUIStore.getState().setSidebarPanel("settings"));
    expect(useUIStore.getState().sidebarPanel).toBe("settings");
    expect(isOpen("sidebar")).toBe(false);
    act(() => useUIStore.getState().setSidebarPanel(null));
    expect(useUIStore.getState().sidebarPanel).toBeNull();
  });

  it("setPublishKitOpen updates state", () => {
    act(() => useUIStore.getState().setPublishKitOpen(true));
    expect(useUIStore.getState().publishKitOpen).toBe(true);
    act(() => useUIStore.getState().setPublishKitOpen(false));
    expect(useUIStore.getState().publishKitOpen).toBe(false);
  });

  it("setEditDraft keeps one draft per article", () => {
    act(() => {
      useUIStore.getState().setEditDraft(1, "첫 글");
      useUIStore.getState().setEditDraft(2, "둘째 글");
      useUIStore.getState().setEditDraft(1, "첫 글 수정");
    });
    expect(useUIStore.getState().editDrafts).toEqual({ 1: "첫 글 수정", 2: "둘째 글" });
  });

  it("discardEditDraft removes only that article's draft", () => {
    act(() => {
      useUIStore.getState().setEditDraft(1, "첫 글");
      useUIStore.getState().setEditDraft(2, "둘째 글");
      useUIStore.getState().discardEditDraft(1);
    });
    expect(useUIStore.getState().editDrafts).toEqual({ 2: "둘째 글" });
  });
});
