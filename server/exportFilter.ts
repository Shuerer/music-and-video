import type { Measure, ScorePage, ExportSettings } from "../src/shared/types";

export interface ExportFilterResult {
  filter: string;
  scoreInputCount: number;
}

function drawBoxFilters(
  measures: Measure[],
  pages: ScorePage[],
  pageScale: number
): string {
  const timed = [...measures]
    .filter((measure) => typeof measure.startTime === "number")
    .sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0));

  const pageLayout = new Map<number, { scale: number; yOffset: number }>();
  let currentYOffset = 0;
  for (const page of pages) {
    const scale = pageScale / Math.max(1, page.width);
    pageLayout.set(page.id, { scale, yOffset: currentYOffset });
    currentYOffset += Math.round(page.height * scale);
  }

  return timed
    .map((measure, index) => {
      const layout = pageLayout.get(measure.page);
      if (!layout) return "";
      const [x1, y1, x2, y2] = measure.bbox.map((value) => Math.round(value * layout.scale));
      const start = measure.startTime ?? 0;
      const end = timed[index + 1]?.startTime ?? 999999;
      const w = Math.max(2, x2 - x1);
      const h = Math.max(2, y2 - y1);
      const y = y1 + layout.yOffset;
      const enable = `between(t\\,${start.toFixed(3)}\\,${end.toFixed(3)})`;
      return [
        `drawbox=x=${x1}:y=${y}:w=${w}:h=${h}:color=0xfff4b81f:t=fill:enable='${enable}'`,
        `drawbox=x=${x1}:y=${y}:w=${w}:h=${h}:color=0xfff4b844:t=3:enable='${enable}'`
      ].join(",");
    })
    .filter(Boolean)
    .join(",");
}

function canvasFilter(settings: ExportSettings): string {
  if (settings.canvasMode === "solid") {
    return `color=c=${settings.canvasColor.replace("#", "0x")}:s=1280x720:r=30[canvas]`;
  }
  return "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,gblur=sigma=28,eq=brightness=-0.05:saturation=0.75[canvas]";
}

export function buildExportFilter(
  pages: ScorePage[],
  measures: Measure[],
  settings: ExportSettings
): ExportFilterResult {
  const pageScale = 960;
  const pageFilters = pages.map((_page, index) => {
    const inputIndex = index + 1;
    return `[${inputIndex}:v]scale=${pageScale}:-2,format=rgba[p${index}]`;
  });
  const stackInput = pages.map((_page, index) => `[p${index}]`).join("");
  const stackFilter =
    pages.length === 1
      ? "[p0]null[scorebase]"
      : `${stackInput}vstack=inputs=${pages.length}[scorebase]`;
  const drawBoxes = drawBoxFilters(measures, pages, pageScale);
  const scoreFilter = `[scorebase]${drawBoxes ? `${drawBoxes},` : ""}scale=-2:720,format=rgba[score]`;
  const videoFilter = "[0:v]scale=1280:720:force_original_aspect_ratio=decrease,format=rgba[video]";

  if (settings.scorePosition === "inside") {
    const filter = [
      canvasFilter(settings),
      videoFilter,
      ...pageFilters,
      stackFilter,
      scoreFilter,
      "[canvas][video]overlay=(W-w)/2:(H-h)/2[base]",
      "[score]scale=iw*0.42:-2[scoreSmall]",
      "[base][scoreSmall]overlay=W-w-32:H-h-32[outv]"
    ].join(";");
    return { filter, scoreInputCount: pages.length };
  }

  const stack =
    settings.scorePosition === "top"
      ? "[score][video]vstack=inputs=2[stacked]"
      : "[video][score]vstack=inputs=2[stacked]";

  const filter = [
    canvasFilter(settings),
    videoFilter,
    ...pageFilters,
    stackFilter,
    scoreFilter,
    stack,
    "[stacked]scale=1280:720:force_original_aspect_ratio=decrease,format=rgba[stackFit]",
    "[canvas][stackFit]overlay=(W-w)/2:(H-h)/2[outv]"
  ].join(";");

  return { filter, scoreInputCount: pages.length };
}
