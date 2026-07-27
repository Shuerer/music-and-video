import { describe, expect, it } from "vitest";
import {
  GRID_CANVAS_COLORS,
  SOLID_CANVAS_COLORS,
  normalizeExportSettings
} from "../src/shared/exportSettings";

describe("export settings", () => {
  it("provides separate solid and grid canvas colors", () => {
    expect(SOLID_CANVAS_COLORS).toHaveLength(10);
    expect(GRID_CANVAS_COLORS).toEqual([
      "#dff3ee",
      "#f7e4d3",
      "#dceaf7",
      "#f4f2ec",
      "#d7e6f4",
      "#e3efbe",
      "#f6e4eb",
      "#e7e2f6",
      "#fbf6bf"
    ]);
  });

  it("normalizes missing export settings", () => {
    expect(normalizeExportSettings()).toEqual({
      canvasMode: "blur",
      canvasColor: "#f7eef0",
      canvasColorStyle: "solid",
      exportDirectory: "",
      exportWidth: 1080
    });
  });

  it("keeps supported export width presets", () => {
    expect(normalizeExportSettings({ exportWidth: 720 }).exportWidth).toBe(720);
    expect(normalizeExportSettings({ exportWidth: 1440 }).exportWidth).toBe(1440);
    expect(normalizeExportSettings({ exportWidth: 999 }).exportWidth).toBe(1080);
  });
});
