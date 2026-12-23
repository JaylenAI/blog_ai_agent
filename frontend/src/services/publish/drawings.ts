import { api } from "../../api/client";
import { errorMessageOf } from "../../api/http";
import type { DrawingStyle, PublishKit } from "../../types/publish";
import { svgToPng } from "../diagrams/rasterize";

interface Drawable {
  key: string;
  svg: () => Promise<string>;
}

export interface DrawResult {
  drawn: number;
  failed: number;
}

/**
 * 블로그에 올릴 수 있게 다이어그램과 SVG 를 PNG 로 그려 서버에 맡긴다.
 * 서버가 이미 그린 것은 건너뛴다. 하나가 실패해도 나머지는 계속한다.
 */
export async function drawMissing(articleId: number, kit: PublishKit): Promise<DrawResult> {
  const result: DrawResult = { drawn: 0, failed: 0 };
  for (const { key, svg } of missingDrawings(kit)) {
    try {
      const png = await svgToPng(await svg(), kit.drawing_style);
      await api.publishKit.saveDrawing(articleId, key, png);
      result.drawn += 1;
    } catch (error) {
      result.failed += 1;
      console.warn("그림을 PNG 로 바꾸지 못했습니다:", key, error);
    }
  }
  return result;
}

function missingDrawings(kit: PublishKit): Drawable[] {
  const drawables = new Map<string, Drawable>();
  for (const { content, drawing_key: key, drawing_url } of kit.diagrams) {
    if (!drawing_url) drawables.set(key, { key, svg: () => drawDiagram(content, kit.drawing_style) });
  }
  for (const { url, drawing_key: key, drawing_url } of kit.images) {
    if (key && !drawing_url) drawables.set(key, { key, svg: () => fetchSvg(url) });
  }
  return [...drawables.values()];
}

async function drawDiagram(code: string, style: DrawingStyle): Promise<string> {
  const { renderMermaid } = await import("../diagrams/mermaid");
  return renderMermaid(code, {
    theme: style.theme as "dark",
    // HTML 로 쓴 글자가 섞인 SVG 는 브라우저가 PNG 로 내보내 주지 않는다.
    htmlLabels: false,
    flowchart: { htmlLabels: false },
    // 그림 파일 안에서는 웹 글꼴을 쓸 수 없다. 재는 글꼴과 그리는 글꼴을 맞춘다.
    fontFamily: "sans-serif",
  });
}

async function fetchSvg(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(await errorMessageOf(response));
  return response.text();
}
