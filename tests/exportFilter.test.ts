import { describe, expect, it } from "vitest";
import { buildExportFilter } from "../server/exportFilter";
import type { Measure, ScorePage } from "../src/shared/types";

const pages: ScorePage[] = [
  { id: 1, name: "p1.png", path: "p1.png", url: "/media/p1.png", width: 1000, height: 1400 }
];
const measures: Measure[] = [{ id: 1, page: 1, bbox: [10, 20, 100, 80], startTime: 0 }];

describe("export filter builder", () => {
  it("builds an adaptive score-over-video layout with blurred curtain", () => {
    const result = buildExportFilter(pages, measures, {
      canvasMode: "blur",
      canvasColor: "#ffffff",
      canvasColorStyle: "solid",
      exportDirectory: "",
      exportWidth: 1080
    });
    expect(result.filter).toContain("gblur=sigma=32");
    expect(result.filter).toContain("vstack=inputs=2[outv]");
    expect(result.filter).toContain("scale=1080:-2");
    expect(result.filter).toContain("scale=1080:1512");
    expect(result.filter).not.toContain("crop=1080:1920");
    expect(result.filter).not.toContain("crop=1080:1440");
    expect(result.filter).toContain("enable='between(t\\,0.000\\,999999.000)'");
    expect(result.filter).toContain("0xffee5c5c");
    expect(result.filter).toContain("0xffee5c75");
  });

  it("builds a translucent gingham grid curtain instead of diagonal lines", () => {
    const result = buildExportFilter(pages, measures, {
      canvasMode: "solid",
      canvasColor: "#123456",
      canvasColorStyle: "grid",
      exportDirectory: "",
      exportWidth: 720
    });
    expect(result.filter).toContain("color=c=white:s=720x1008");
    expect(result.filter).toContain("color=c=0x123456:s=720x1008");
    expect(result.filter).toContain("mod(X\\,60)");
    expect(result.filter).toContain("mod(Y\\,60)");
    expect(result.filter).toContain("[gridx][gridh]overlay[curtain0]");
    expect(result.filter).not.toContain("abs(X+Y)");
    expect(result.filter).not.toContain("drawgrid");
    expect(result.filter).not.toContain("s=1000x1400");
  });
});
