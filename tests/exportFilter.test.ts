import { describe, expect, it } from "vitest";
import { buildExportFilter } from "../server/exportFilter";
import type { Measure, ScorePage } from "../src/shared/types";

const pages: ScorePage[] = [
  { id: 1, name: "p1.png", path: "p1.png", url: "/media/p1.png", width: 1000, height: 1400 }
];
const measures: Measure[] = [{ id: 1, page: 1, bbox: [10, 20, 100, 80], startTime: 0 }];

describe("export filter builder", () => {
  it("builds a bottom score layout with blurred canvas", () => {
    const result = buildExportFilter(pages, measures, {
      scorePosition: "bottom",
      canvasMode: "blur",
      canvasColor: "#ffffff"
    });
    expect(result.filter).toContain("gblur=sigma=28");
    expect(result.filter).toContain("[video][score]vstack=inputs=2");
    expect(result.filter).toContain("0xfff4b81f");
  });

  it("builds an inside score overlay with solid canvas", () => {
    const result = buildExportFilter(pages, measures, {
      scorePosition: "inside",
      canvasMode: "solid",
      canvasColor: "#123456"
    });
    expect(result.filter).toContain("color=c=0x123456");
    expect(result.filter).toContain("overlay=W-w-32:H-h-32");
  });
});
