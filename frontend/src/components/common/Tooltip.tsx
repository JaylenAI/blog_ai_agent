import { useEffect, useRef, useState } from "react";
import { TOOLTIP } from "../../constants/ui";

const HAS_TIP = "[data-tip]";

/**
 * `data-tip` 이 적힌 것에 잠시 머물면 설명을 띄운다. 앱에 하나만 둔다.
 * popover 라서 창이 떠 있어도 그 위에 보인다.
 */
export function Tooltip() {
  const bubble = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let waiting: Element | null = null;

    const hide = () => {
      clearTimeout(timer);
      waiting = null;
      setTarget(null);
    };
    const visit = (e: Event) => {
      const next = (e.target as Element).closest<HTMLElement>(HAS_TIP);
      if (next === waiting) return;
      hide();
      if (!next) return;
      waiting = next;
      timer = setTimeout(() => setTarget(next), TOOLTIP.DELAY_MS);
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "mouse") visit(e);
    };
    const onFocus = (e: FocusEvent) => {
      if ((e.target as Element).matches(":focus-visible")) visit(e);
    };

    const stop = new AbortController();
    const passive = { signal: stop.signal, capture: true, passive: true };
    document.addEventListener("pointerover", onPointer, passive);
    document.addEventListener("focusin", onFocus, passive);
    for (const type of ["pointerdown", "keydown", "scroll", "focusout"]) {
      document.addEventListener(type, hide, passive);
    }
    return () => {
      hide();
      stop.abort();
    };
  }, []);

  useEffect(() => {
    const tip = bubble.current;
    if (!tip || !target?.isConnected) return;
    tip.showPopover?.();
    const at = target.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const below = at.bottom + TOOLTIP.GAP_PX;
    const fits = below + height + TOOLTIP.GAP_PX <= clientHeight;
    const center = at.left + (at.width - width) / 2;
    const rightmost = clientWidth - width - TOOLTIP.GAP_PX;
    tip.style.top = `${fits ? below : at.top - height - TOOLTIP.GAP_PX}px`;
    tip.style.left = `${Math.max(TOOLTIP.GAP_PX, Math.min(center, rightmost))}px`;
    return () => tip.hidePopover?.();
  }, [target]);

  // 이름은 단추의 aria-label 이 이미 말한다. 화면 낭독기에는 두 번 읽히지 않게 한다.
  return (
    <div ref={bubble} className="tooltip" popover="manual" aria-hidden="true">
      {target?.dataset.tip}
    </div>
  );
}
