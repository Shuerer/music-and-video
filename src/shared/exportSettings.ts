import type { ExportSettings } from "./types";

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  scorePosition: "bottom",
  canvasMode: "blur",
  canvasColor: "#f7f2cf"
};

export const CANVAS_COLORS = Array.from({ length: 50 }, (_, index) => {
  const lightness = 96 - index * 1.55;
  const hue = Math.round(48 + index * 3.6);
  const saturation = Math.round(34 + Math.sin(index / 49 * Math.PI) * 28);
  return `hsl(${hue} ${saturation}% ${Math.max(20, lightness).toFixed(1)}%)`;
});

export function normalizeExportSettings(settings?: Partial<ExportSettings>): ExportSettings {
  return {
    scorePosition: settings?.scorePosition ?? DEFAULT_EXPORT_SETTINGS.scorePosition,
    canvasMode: settings?.canvasMode ?? DEFAULT_EXPORT_SETTINGS.canvasMode,
    canvasColor: settings?.canvasColor ?? DEFAULT_EXPORT_SETTINGS.canvasColor
  };
}
