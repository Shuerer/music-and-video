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

export type ScoreExportPosition = "top" | "bottom" | "inside";
export type CanvasMode = "blur" | "solid";

export interface ExportSettings {
  scorePosition: ScoreExportPosition;
  canvasMode: CanvasMode;
  canvasColor: string;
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
