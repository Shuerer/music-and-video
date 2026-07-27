import { describe, expect, it } from "vitest";
import {
  ACTIVE_MEASURE_CSS_FILL,
  ACTIVE_MEASURE_CSS_GLOW,
  ACTIVE_MEASURE_CSS_STROKE,
  ACTIVE_MEASURE_EXPORT_FILL,
  ACTIVE_MEASURE_EXPORT_STROKE
} from "../src/shared/highlightStyle";

describe("highlight style", () => {
  it("uses a bright translucent highlighter-yellow active measure style", () => {
    expect(ACTIVE_MEASURE_CSS_FILL).toBe("rgb(255 238 92 / 0.36)");
    expect(ACTIVE_MEASURE_CSS_STROKE).toBe("rgb(255 238 92 / 0.46)");
    expect(ACTIVE_MEASURE_CSS_GLOW).toBe("rgb(255 238 92 / 0.62)");
    expect(ACTIVE_MEASURE_EXPORT_FILL).toBe("0xffee5c5c");
    expect(ACTIVE_MEASURE_EXPORT_STROKE).toBe("0xffee5c75");
  });
});
