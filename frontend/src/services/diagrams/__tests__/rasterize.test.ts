import { describe, expect, it } from "vitest";
import { fitSvg } from "../rasterize";

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const CANVAS = { width: 1200, padding: 32, max_scale: 1.6 };

describe("fitSvg", () => {
  it("shrinks a wide drawing to the canvas and keeps its ratio", () => {
    const fitted = fitSvg(`<svg ${NS} width="100%" viewBox="0 0 2272 568"></svg>`, CANVAS);
    expect(fitted).toMatchObject({ width: 1136, height: 284 });
    expect(fitted.markup).toContain('width="1136"');
  });

  it("does not blow up a small drawing", () => {
    const svg = `<svg ${NS} width="100%" viewBox="0 0 200 50" style="max-width: 200px"></svg>`;
    const fitted = fitSvg(svg, CANVAS);
    expect(fitted).toMatchObject({ width: 320, height: 80 });
    expect(fitted.markup).not.toContain("max-width");
  });

  it("adds a viewBox when only width and height are given", () => {
    const { markup, width } = fitSvg(`<svg ${NS} width="400px" height="100"></svg>`, CANVAS);
    expect(width).toBe(640);
    expect(markup).toContain('viewBox="0 0 400 100"');
  });

  it("refuses anything that is not an SVG", () => {
    expect(() => fitSvg("<p>아님</p>", CANVAS)).toThrow("SVG 그림이 아닙니다");
  });
});
