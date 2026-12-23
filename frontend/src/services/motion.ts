import { flushSync } from "react-dom";

/** 화면의 한 점(px). */
export interface Point {
  x: number;
  y: number;
}

/** tokens.css 에 적힌 시간과 곡선의 이름. */
type MotionToken = "--t-enter" | "--t-done" | "--t-flash" | "--t-shake";

/** 동작 줄이기를 켠 사람에게는 아무것도 움직이지 않는다. */
const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 한꺼번에 나타나는 줄 가운데 차례를 두는 수. 그 뒤는 함께 나타난다. */
const MAX_STAGGERED = 8;

const tokenOf = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const milliseconds = (time: string) => parseFloat(time) * (time.endsWith("ms") ? 1 : 1000);

function timingOf(token: MotionToken): KeyframeAnimationOptions {
  const [time = "", ...easing] = tokenOf(token).split(" ");
  return { duration: milliseconds(time), easing: easing.join(" ") };
}

/** 스타일만으로 할 수 없는 움직임. 시작 모습이 그때그때 정해질 때만 쓴다. */
export function animate(
  element: Element,
  frames: Keyframe[],
  token: MotionToken,
  options: KeyframeAnimationOptions = {},
): void {
  if (!element.animate || isCalm()) return;
  element.animate(frames, { ...timingOf(token), ...options });
}

/** 새로 들어온 줄을 차례대로 나타나게 한다. */
export function appear(elements: readonly Element[]): void {
  if (elements.length === 0 || isCalm()) return;
  const step = milliseconds(tokenOf("--stagger"));
  elements.forEach((element, i) =>
    animate(element, [{ opacity: 0 }, { opacity: 1 }], "--t-enter", {
      delay: Math.min(i, MAX_STAGGERED - 1) * step,
      fill: "backwards",
    }),
  );
}

/** 받아들이지 않은 입력을 알린다. 이유는 글자로 따로 적는다. */
export function shake(element: Element | null): void {
  if (!element) return;
  const steps = [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` }));
  animate(element, steps, "--t-shake");
}

/** 닫히는 움직임(`[data-leaving]`)을 보여 준 뒤 일을 잇는다. 움직임이 없으면 바로 잇는다. */
export function playExit(element: HTMLElement, done: () => void): void {
  element.inert = true;
  element.dataset.leaving = "";
  const moves = (element.getAnimations?.({ subtree: true }) ?? []).filter(
    ({ playState, effect }) =>
      playState === "running" && effect?.getComputedTiming().endTime !== Infinity,
  );
  if (moves.length === 0) done();
  else void Promise.allSettled(moves.map(({ finished }) => finished)).then(done);
}

/** 닫히던 것을 다시 연다. */
export function cancelExit(element: HTMLElement): void {
  element.inert = false;
  delete element.dataset.leaving;
}

export function centerOf(element: Element): Point {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

/** 화면 전체가 바뀌는 일을 누른 자리에서부터 퍼뜨린다. */
export function revealFrom({ x, y }: Point, change: () => void): void {
  if (!document.startViewTransition || isCalm()) {
    change();
    return;
  }
  const { style } = document.documentElement;
  style.setProperty("--reveal-x", `${x}px`);
  style.setProperty("--reveal-y", `${y}px`);
  document.startViewTransition(() => flushSync(change));
}
