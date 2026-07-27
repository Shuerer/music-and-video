export type BBox = [number, number, number, number];

export interface ScorePage {
  id: number;
  name: string;
  url: string;
  path: string;
  width: number;
  height: number;
}

export interface Measure {
  id: number;
  page: number;
  bbox: BBox;
  startTime: number | null;
}

export interface VideoAsset {
  name: string;
  url: string;
  path: string;
  previewUrl: string;
  previewPath: string;
  posterUrl: string;
  posterPath: string;
}

export type CanvasMode = "blur" | "solid";
export type CanvasColorStyle = "solid" | "grid";

export interface ExportSettings {
  canvasMode: CanvasMode;
  canvasColor: string;
  canvasColorStyle: CanvasColorStyle;
  exportDirectory: string;
  exportWidth: number;
}

export interface SyncProject {
  projectName: string;
  video: VideoAsset | null;
  scorePages: ScorePage[];
  measures: Measure[];
  exportSettings: ExportSettings;
}

export interface ActiveMeasureWindow {
  measure: Measure;
  startTime: number;
  endTime: number | null;
}

export interface DraftSummary {
  name: string;
  fileName: string;
  updatedAt: string;
}
