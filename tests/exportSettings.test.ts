import { describe, expect, it } from "vitest";
import { CANVAS_COLORS, normalizeExportSettings } from "../src/shared/exportSettings";

describe("export settings", () => {
  it("provides at least 50 solid canvas colors", () => {
    expect(CANVAS_COLORS).toHaveLength(50);
  });

  it("normalizes missing export settings", () => {
    expect(normalizeExportSettings()).toEqual({
      scorePosition: "bottom",
      canvasMode: "blur",
      canvasColor: "#f7f2cf"
    });
  });
});
