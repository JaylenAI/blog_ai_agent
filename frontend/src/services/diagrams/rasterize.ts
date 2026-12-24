import type { DrawingStyle } from "../../types/publish";

type Canvas = Pick<DrawingStyle, "width" | "padding" | "max_scale">;

interface SizedSvg {
  markup: string;
  width: number;
  height: number;
}

const DEFAULT_SIZE = { width: 800, height: 500 };

/**
 * SVG 문자열을 정해진 폭의 PNG 로 바꾼다. 작은 그림을 폭에 맞춰 늘리면 글자만 커지므로,
 * 배율에 상한을 두고 배경 가운데에 놓는다.
 */
export async function svgToPng(
  svg: string,
  { background, ...canvasStyle }: Canvas & Pick<DrawingStyle, "background">,
): Promise<Blob> {
  const { width, padding } = canvasStyle;
  const drawing = fitSvg(svg, canvasStyle);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing.markup)}`;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = drawing.height + padding * 2;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("이 브라우저에서는 그림을 PNG 로 바꿀 수 없습니다");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const left = Math.round((width - drawing.width) / 2);
  context.drawImage(image, left, padding, drawing.width, drawing.height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG 로 바꾸지 못했습니다"))),
      "image/png",
    );
  });
}

/** 원래 비율대로 여백 안에 들어가는 크기를 정하고, SVG 에 그 크기를 숫자로 적는다. */
export function fitSvg(svg: string, { width, padding, max_scale }: Canvas): SizedSvg {
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  if (root.nodeName.toLowerCase() !== "svg") throw new Error("SVG 그림이 아닙니다");

  const own = naturalSize(root);
  const scale = Math.min((width - padding * 2) / own.width, max_scale);
  const size = { width: Math.round(own.width * scale), height: Math.round(own.height * scale) };

  if (!root.hasAttribute("viewBox")) {
    root.setAttribute("viewBox", `0 0 ${own.width} ${own.height}`);
  }
  // 폭이 100% 로 적혀 있으면 그림으로 읽을 때 크기가 0 이 된다.
  root.setAttribute("width", String(size.width));
  root.setAttribute("height", String(size.height));
  root.style.removeProperty("max-width");
  return { markup: new XMLSerializer().serializeToString(root), ...size };
}

function naturalSize(root: HTMLElement): { width: number; height: number } {
  const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const [boxWidth = 0, boxHeight = 0] = box.slice(2);
  if (boxWidth > 0 && boxHeight > 0) return { width: boxWidth, height: boxHeight };

  const [width = 0, height = 0] = ["width", "height"].map((name) => {
    const value = root.getAttribute(name) ?? "";
    return value.endsWith("%") ? 0 : Number.parseFloat(value) || 0;
  });
  return width > 0 && height > 0 ? { width, height } : DEFAULT_SIZE;
}
