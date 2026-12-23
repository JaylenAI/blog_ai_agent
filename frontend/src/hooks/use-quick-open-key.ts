import { useEffect } from "react";
import { QUICK_OPEN } from "../constants/ui";
import { isShortcut } from "../services/shortcut";
import { isDialogOpen } from "../stores/dialog-store";
import { useUIStore } from "../stores/ui-store";

/** 어디서든 같은 단축키로 빠른 이동을 여닫는다. */
export function useQuickOpenKey(): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isShortcut(e, QUICK_OPEN.KEY)) return;
      // 브라우저가 주소창으로 초점을 옮기지 못하게 한다.
      e.preventDefault();
      const { quickOpen, drawer, setQuickOpen } = useUIStore.getState();
      // 적던 것이 있을 수 있는 다른 창 위에는 열지 않는다. 메뉴로 연 칸은 닫고 연다.
      if (quickOpen || drawer !== null || !isDialogOpen()) setQuickOpen(!quickOpen);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
