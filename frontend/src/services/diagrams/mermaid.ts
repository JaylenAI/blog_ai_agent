import type { MermaidConfig } from "mermaid";
import { loadPart } from "../lazy-part";

let queue: Promise<unknown> = Promise.resolve();
let serial = 0;

/**
 * Mermaid 코드를 SVG 문자열로 그린다. mermaid 의 설정은 전역 하나뿐이라, 다른 테마로 그리는
 * 요청이 겹치면 색이 섞인다. 한 번에 하나씩, 그리기 직전에 설정을 맞춘다.
 * 라이브러리가 커서 다이어그램을 처음 그릴 때 내려받는다.
 */
export function renderMermaid(code: string, config: MermaidConfig): Promise<string> {
  const run = queue.then(async () => {
    const { default: mermaid } = await loadPart(() => import("mermaid"));
    mermaid.initialize({ startOnLoad: false, suppressErrorRendering: true, ...config });
    serial += 1;
    const { svg } = await mermaid.render(`mermaid-${serial}`, code);
    return svg;
  });
  queue = run.catch(() => undefined);
  return run;
}
