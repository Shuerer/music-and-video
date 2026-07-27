import { describe, expect, it } from "vitest";
import { gridCanvasBackground } from "../src/shared/curtainPattern";

describe("curtain pattern", () => {
  it("builds a square gingham background instead of diagonal stripes", () => {
    const background = gridCanvasBackground("#d4eef1", 20);

    expect(background.backgroundColor).toBe("#fff");
    expect(background.backgroundImage).toContain("linear-gradient(90deg");
    expect(background.backgroundImage).toContain("linear-gradient(0deg");
    expect(background.backgroundImage).not.toContain("45deg");
    expect(background.backgroundSize).toBe("20px 20px");
  });
});
