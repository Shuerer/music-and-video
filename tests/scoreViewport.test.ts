import { describe, expect, it } from "vitest";
import { fitScorePageZoom } from "../src/shared/scoreViewport";

describe("score viewport", () => {
  it("fits the full page inside the editor viewport", () => {
    expect(fitScorePageZoom({ pageWidth: 2000, pageHeight: 3000, viewportWidth: 1000, viewportHeight: 900 })).toBe(0.28);
  });

  it("keeps a readable maximum when the viewport is larger than the page", () => {
    expect(fitScorePageZoom({ pageWidth: 600, pageHeight: 400, viewportWidth: 1800, viewportHeight: 1200 })).toBe(1);
  });
});
