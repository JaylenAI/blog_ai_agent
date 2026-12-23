import { useId, useRef, type KeyboardEvent, type ReactNode, type ToggleEvent } from "react";
import { centerOf, type Point } from "../../services/motion";
import { IconButton } from "./Button";
import { Icons } from "./Icons";

export interface MenuAction {
  id: string;
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  /** 누른 자리를 받는다. */
  onSelect: (at: Point) => void;
}

const GAP_PX = 6;

/** 「더 보기」 버튼과 그 목록. 바깥 누르기와 Esc 로 닫는 일은 브라우저의 popover 가 맡는다. */
export function Menu({ label, actions }: { label: string; actions: readonly MenuAction[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const enabledItems = () =>
    [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)") ?? [])];

  const place = (e: ToggleEvent<HTMLDivElement>) => {
    if (e.newState !== "open" || !button.current || !menu.current) return;
    const { bottom, right } = button.current.getBoundingClientRect();
    menu.current.style.top = `${bottom + GAP_PX}px`;
    menu.current.style.right = `${document.documentElement.clientWidth - right}px`;
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const items = enabledItems();
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + step + items.length) % items.length]?.focus();
  };

  return (
    <>
      <IconButton ref={button} label={label} aria-haspopup="menu" popoverTarget={id}>
        <Icons.More />
      </IconButton>
      <div
        ref={menu}
        id={id}
        className="menu"
        role="menu"
        aria-label={label}
        popover="auto"
        onBeforeToggle={place}
        onToggle={(e) => e.newState === "open" && enabledItems()[0]?.focus()}
        onKeyDown={handleKeyDown}
      >
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            role="menuitem"
            className="menu-item"
            disabled={action.disabled}
            onClick={(e) => {
              const at = centerOf(e.currentTarget);
              menu.current?.hidePopover();
              action.onSelect(at);
            }}
          >
            {action.icon}
            {action.label}
          </button>
        ))}
      </div>
    </>
  );
}
