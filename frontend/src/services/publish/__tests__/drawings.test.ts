import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublishKit } from "../../../types/publish";
import { drawMissing } from "../drawings";

const saveDrawing = vi.fn();
const renderMermaid = vi.fn();
const svgToPng = vi.fn();

vi.mock("../../../api/client", () => ({
  api: { publishKit: { saveDrawing: (...args: unknown[]) => saveDrawing(...args) } },
}));
vi.mock("../../diagrams/mermaid", () => ({
  renderMermaid: (...args: unknown[]) => renderMermaid(...args),
}));
vi.mock("../../diagrams/rasterize", () => ({
  svgToPng: (...args: unknown[]) => svgToPng(...args),
}));

const PNG = new Blob(["png"]);

function kitWith(parts: Partial<PublishKit>): PublishKit {
  return {
    images: [],
    diagrams: [],
    drawing_style: { theme: "dark", background: "#000", width: 100, padding: 32, max_scale: 1.6 },
    ...parts,
  } as PublishKit;
}

const diagram = (key: string, url: string | null = null) => ({
  name: key,
  content: `graph ${key}`,
  drawing_key: key,
  drawing_url: url,
});

describe("drawMissing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    saveDrawing.mockResolvedValue({ success: true });
    renderMermaid.mockResolvedValue("<svg/>");
    svgToPng.mockResolvedValue(PNG);
  });

  it("draws only what the server has not drawn, once per key", async () => {
    const kit = kitWith({ diagrams: [diagram("a"), diagram("a"), diagram("b", "/done")] });
    expect(await drawMissing(1, kit)).toEqual({ drawn: 1, failed: 0 });
    expect(saveDrawing.mock.calls).toEqual([[1, "a", PNG]]);
  });

  it("fetches SVG images and leaves other images alone", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<svg id='x'/>")));
    const kit = kitWith({
      images: [
        { name: "a.svg", url: "/a.svg", drawing_key: "s", drawing_url: null },
        { name: "b.png", url: "/b.png", drawing_key: null, drawing_url: null },
      ],
    });
    expect(await drawMissing(1, kit)).toEqual({ drawn: 1, failed: 0 });
    expect(svgToPng).toHaveBeenCalledWith("<svg id='x'/>", kit.drawing_style);
    vi.unstubAllGlobals();
  });

  it("keeps going when one drawing fails", async () => {
    renderMermaid.mockRejectedValueOnce(new Error("문법 오류"));
    const kit = kitWith({ diagrams: [diagram("a"), diagram("b")] });
    expect(await drawMissing(1, kit)).toEqual({ drawn: 1, failed: 1 });
  });
});
