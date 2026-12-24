import type { KeyboardEvent, ReactNode } from "react";
import { useSlidingMark } from "../../hooks/use-sliding-mark";
import { Badge } from "./Badge";

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

interface TabsProps<T extends string> {
  /** 탭 묶음의 이름. */
  label: string;
  /** 탭이 바꾸는 영역의 id. tabPanelProps 에도 같은 값을 넘긴다. */
  panelId: string;
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
}

const tabId = (panelId: string, id: string) => `${panelId}-tab-${id}`;

/** 탭이 바꾸는 영역에 붙이는 속성. */
export function tabPanelProps(panelId: string, value: string) {
  return { id: panelId, role: "tabpanel", "aria-labelledby": tabId(panelId, value) } as const;
}

export function Tabs<T extends string>({ label, panelId, items, value, onChange }: TabsProps<T>) {
  const list = useSlidingMark<HTMLDivElement>(value);

  const handleKeyDown = (e: KeyboardEvent) => {
    const at = items.findIndex(({ id }) => id === value);
    const to = {
      ArrowRight: (at + 1) % items.length,
      ArrowLeft: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    const next = to === undefined ? undefined : items[to];
    if (!next) return;
    e.preventDefault();
    onChange(next.id);
    list.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(panelId, next.id))}`)?.focus();
  };

  return (
    <div ref={list} className="tabs" role="tablist" aria-label={label} onKeyDown={handleKeyDown}>
      {items.map(({ id, label: name, icon, badge }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={tabId(panelId, id)}
          className="tab"
          aria-selected={id === value}
          aria-controls={panelId}
          tabIndex={id === value ? 0 : -1}
          onClick={() => onChange(id)}
        >
          {icon && <span className="tab-icon">{icon}</span>}
          {name}
          {badge !== undefined && <Badge tone={id === value ? "accent" : "neutral"}>{badge}</Badge>}
        </button>
      ))}
    </div>
  );
}
