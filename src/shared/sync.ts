import type { ActiveMeasureWindow, Measure, SyncProject } from "./types";
import { normalizeExportSettings } from "./exportSettings";

export function sortedMeasures(measures: Measure[]): Measure[] {
  return [...measures].sort((a, b) => {
    const aTime = a.startTime ?? Number.POSITIVE_INFINITY;
    const bTime = b.startTime ?? Number.POSITIVE_INFINITY;
    if (aTime !== bTime) return aTime - bTime;
    return a.id - b.id;
  });
}

export function timedMeasures(measures: Measure[]): Measure[] {
  return sortedMeasures(measures).filter(
    (measure): measure is Measure & { startTime: number } =>
      typeof measure.startTime === "number" && Number.isFinite(measure.startTime)
  );
}

export function getActiveMeasure(
  measures: Measure[],
  currentTime: number
): ActiveMeasureWindow | null {
  const timed = timedMeasures(measures);
  if (timed.length === 0) return null;

  let activeIndex = -1;
  for (let index = 0; index < timed.length; index += 1) {
    if ((timed[index].startTime ?? 0) <= currentTime + 0.0001) {
      activeIndex = index;
    } else {
      break;
    }
  }

  if (activeIndex < 0) return null;
  const measure = timed[activeIndex];
  const next = timed[activeIndex + 1];
  return {
    measure,
    startTime: measure.startTime ?? 0,
    endTime: typeof next?.startTime === "number" ? next.startTime : null
  };
}

export function markNextMeasureStart(
  measures: Measure[],
  currentTime: number
): Measure[] {
  const next = [...measures]
    .sort((a, b) => a.id - b.id)
    .find((measure) => measure.startTime === null);

  if (!next) return measures;
  return measures.map((measure) =>
    measure.id === next.id
      ? { ...measure, startTime: Number(currentTime.toFixed(3)) }
      : measure
  );
}

export function nextMeasureId(measures: Measure[]): number {
  return measures.reduce((max, measure) => Math.max(max, measure.id), 0) + 1;
}

export function normalizeProject(input: SyncProject): SyncProject {
  const video = input.video
    ? {
        ...input.video,
        previewPath: input.video.previewPath || input.video.path,
        previewUrl: input.video.previewUrl || input.video.url,
        posterPath: input.video.posterPath || "",
        posterUrl: input.video.posterUrl || ""
      }
    : null;

  return {
    ...input,
    video,
    exportSettings: normalizeExportSettings(input.exportSettings),
    projectName: input.projectName?.trim() || "untitled",
    scorePages: input.scorePages.map((page, index) => ({
      ...page,
      id: index + 1
    })),
    measures: input.measures
      .map((measure) => ({
        ...measure,
        bbox: measure.bbox.map((value) => Math.max(0, Number(value))) as Measure["bbox"],
        startTime:
          typeof measure.startTime === "number" && Number.isFinite(measure.startTime)
            ? Math.max(0, Number(measure.startTime.toFixed(3)))
            : null
      }))
      .sort((a, b) => a.id - b.id)
  };
}
