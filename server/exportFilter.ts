import type { ExportSettings, Measure, ScorePage } from "../src/shared/types";
import { GRID_STRIPE_ALPHA, gridPatternMetricsFromWidth } from "../src/shared/curtainPattern";
import { ACTIVE_MEASURE_EXPORT_FILL, ACTIVE_MEASURE_EXPORT_STROKE } from "../src/shared/highlightStyle";

export interface ExportFilterResult {
  filter: string;
  scoreInputCount: number;
}

function enableExpr(start: number, end: number): string {
  return `between(t\\,${start.toFixed(3)}\\,${end.toFixed(3)})`;
}

function timedMeasures(measures: Measure[]) {
  return measures
    .filter((measure) => typeof measure.startTime === "number")
    .sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0));
}

function pageEnable(pageId: number, measures: Measure[]): string {
  const timed = timedMeasures(measures);
  return timed
    .map((measure, index) => {
      if (measure.page !== pageId) return "";
      const start = measure.startTime ?? 0;
      const end = timed[index + 1]?.startTime ?? 999999;
      return enableExpr(start, end);
    })
    .filter(Boolean)
    .join("+");
}

function drawBoxFilters(page: ScorePage, measures: Measure[], scale: number): string {
  const timed = timedMeasures(measures);
  return timed
    .filter((measure) => measure.page === page.id)
    .map((measure, indexOnPage) => {
      const globalIndex = timed.findIndex((item) => item.id === measure.id);
      const [x1, y1, x2, y2] = measure.bbox.map((value) => Math.round(value * scale));
      const start = measure.startTime ?? 0;
      const end = timed[globalIndex + 1]?.startTime ?? 999999;
      const w = Math.max(2, x2 - x1);
      const h = Math.max(2, y2 - y1);
      const enable = enableExpr(start, end);
      const prefix = indexOnPage === 0 ? "" : ",";
      return [
        `${prefix}drawbox=x=${x1}:y=${y1}:w=${w}:h=${h}:color=${ACTIVE_MEASURE_EXPORT_FILL}:t=fill:enable='${enable}'`,
        `drawbox=x=${x1}:y=${y1}:w=${w}:h=${h}:color=${ACTIVE_MEASURE_EXPORT_STROKE}:t=2:enable='${enable}'`
      ].join(",");
    })
    .join("");
}

function contentWidth(pages: ScorePage[]): number {
  return Math.max(...pages.map((page) => page.width));
}

function scaledPageHeight(page: ScorePage, width: number): number {
  return Math.round((page.height * width) / page.width);
}

function scoreHeight(pages: ScorePage[], width: number): number {
  return Math.max(...pages.map((page) => scaledPageHeight(page, width)));
}

function ginghamGridFilter(width: number, height: number, color: string): string {
  const { cell, stripe } = gridPatternMetricsFromWidth(width, 48);
  const alpha = Math.round(255 * GRID_STRIPE_ALPHA);
  const ffmpegColor = color.replace("#", "0x");

  return [
    `color=c=white:s=${width}x${height}:r=30,format=rgba[gridbase]`,
    `color=c=${ffmpegColor}:s=${width}x${height}:r=30,format=rgba,geq=a='if(lt(mod(X\\,${cell})\\,${stripe})\\,${alpha}\\,0)'[gridv]`,
    `[gridbase][gridv]overlay[gridx]`,
    `color=c=${ffmpegColor}:s=${width}x${height}:r=30,format=rgba,geq=a='if(lt(mod(Y\\,${cell})\\,${stripe})\\,${alpha}\\,0)'[gridh]`,
    `[gridx][gridh]overlay`
  ].join(";");
}

function curtainFilter(settings: ExportSettings, width: number, height: number): string {
  if (settings.canvasMode === "blur") {
    return `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},gblur=sigma=32,eq=brightness=-0.05:saturation=0.65,format=rgba[curtain0]`;
  }

  const color = settings.canvasColor.replace("#", "0x");
  if (settings.canvasColorStyle === "grid") {
    return `${ginghamGridFilter(width, height, settings.canvasColor)}[curtain0]`;
  }
  return `color=c=${color}:s=${width}x${height}:r=30,format=rgba[curtain0]`;
}

function buildScorePages(pages: ScorePage[], measures: Measure[], width: number, height: number): string[] {
  const filters = [curtainFilterPlaceholder(width, height)];

  pages.forEach((page, index) => {
    const inputIndex = index + 1;
    const pageHeight = scaledPageHeight(page, width);
    const scale = width / page.width;
    const boxes = drawBoxFilters(page, measures, scale);
    const pageLabel = `page${index}`;
    const nextScore = `score${index + 1}`;
    const enable = pageEnable(page.id, measures);
    const y = Math.round((height - pageHeight) / 2);

    filters.push(
      `[${inputIndex}:v]scale=${width}:${pageHeight},format=rgba${boxes ? `,${boxes}` : ""}[${pageLabel}]`
    );
    filters.push(`[score${index}][${pageLabel}]overlay=0:${y}:enable='${enable || "0"}'[${nextScore}]`);
  });

  return filters;
}

function curtainFilterPlaceholder(width: number, height: number): string {
  return `color=c=white@0.0:s=${width}x${height}:r=30,format=rgba[score0]`;
}

export function buildExportFilter(
  pages: ScorePage[],
  measures: Measure[],
  settings: ExportSettings
): ExportFilterResult {
  const width = settings.exportWidth || contentWidth(pages);
  const height = scoreHeight(pages, width);
  const videoFit = `[0:v]scale=${width}:-2,format=rgba[video]`;
  const scoreFilters = buildScorePages(pages, measures, width, height);
  const lastScore = `score${pages.length}`;

  const filter = [
    curtainFilter(settings, width, height),
    videoFit,
    ...scoreFilters,
    `[curtain0][${lastScore}]overlay=0:0[score]`,
    `[score][video]vstack=inputs=2[outv]`
  ].join(";");

  return { filter, scoreInputCount: pages.length };
}
