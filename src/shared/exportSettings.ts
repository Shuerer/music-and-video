import type { ExportSettings } from "./types";

export const EXPORT_WIDTHS = [720, 1080, 1440] as const;

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  canvasMode: "blur",
  canvasColor: "#f7eef0",
  canvasColorStyle: "solid",
  exportDirectory: "",
  exportWidth: 1080
};

export const SOLID_CANVAS_COLORS = [
  "#f8e8e8",
  "#f8efe6",
  "#faf7d9",
  "#f2f9dd",
  "#e9f8df",
  "#dcf7ec",
  "#ddf6f7",
  "#ece5f6",
  "#e5e8f7",
  "#e2eaf8"
];

export const GRID_CANVAS_COLORS = [
  "#dff3ee",
  "#f7e4d3",
  "#dceaf7",
  "#f4f2ec",
  "#d7e6f4",
  "#e3efbe",
  "#f6e4eb",
  "#e7e2f6",
  "#fbf6bf"
];

export function normalizeExportSettings(settings?: Partial<ExportSettings>): ExportSettings {
  const exportWidth = EXPORT_WIDTHS.includes(settings?.exportWidth as (typeof EXPORT_WIDTHS)[number])
    ? (settings?.exportWidth ?? DEFAULT_EXPORT_SETTINGS.exportWidth)
    : DEFAULT_EXPORT_SETTINGS.exportWidth;

  return {
    canvasMode: settings?.canvasMode ?? DEFAULT_EXPORT_SETTINGS.canvasMode,
    canvasColor: settings?.canvasColor ?? DEFAULT_EXPORT_SETTINGS.canvasColor,
    canvasColorStyle: settings?.canvasColorStyle ?? DEFAULT_EXPORT_SETTINGS.canvasColorStyle,
    exportDirectory: settings?.exportDirectory ?? DEFAULT_EXPORT_SETTINGS.exportDirectory,
    exportWidth
  };
}
