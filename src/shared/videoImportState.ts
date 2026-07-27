export type VideoImportPhase = "idle" | "uploading" | "processing";

export interface VideoImportState {
  phase: VideoImportPhase;
  progress: number;
}

export function videoImportButtonLabel(state: VideoImportState): string {
  if (state.phase === "uploading") return `导入中 ${Math.round(state.progress)}%`;
  if (state.phase === "processing") return "处理中";
  return "导入 MP4";
}

export function videoImportProgressValue(state: VideoImportState): number {
  if (state.phase === "idle") return 0;
  return Math.max(0, Math.min(100, Math.round(state.progress)));
}
