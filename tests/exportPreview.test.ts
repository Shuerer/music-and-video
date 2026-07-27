import { describe, expect, it } from "vitest";
import { buildExportPreviewLayout } from "../src/shared/exportPreview";

describe("export preview layout", () => {
  it("stacks score above video with the same content width", () => {
    const layout = buildExportPreviewLayout({
      scoreWidth: 1000,
      scoreHeight: 500,
      videoWidth: 1920,
      videoHeight: 1080,
      previewWidth: 240
    });

    expect(layout.width).toBe(240);
    expect(layout.score).toEqual({ x: 14, y: 14, width: 212, height: 106 });
    expect(layout.curtain).toEqual({ x: 0, y: 0, width: 240, height: 134 });
    expect(layout.video).toEqual({ x: 0, y: 134, width: 240, height: 135 });
    expect(layout.height).toBe(269);
  });
});
