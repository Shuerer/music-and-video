export interface ExportPreviewInput {
  scoreWidth: number;
  scoreHeight: number;
  videoWidth: number;
  videoHeight: number;
  previewWidth: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExportPreviewLayout {
  width: number;
  height: number;
  score: Rect;
  curtain: Rect;
  video: Rect;
}

export function buildExportPreviewLayout(input: ExportPreviewInput): ExportPreviewLayout {
  const width = Math.max(1, Math.round(input.previewWidth));
  const scoreMargin = Math.max(10, Math.round(width * 0.06));
  const visibleScoreWidth = width - scoreMargin * 2;
  const visibleScoreHeight = Math.round((input.scoreHeight * visibleScoreWidth) / input.scoreWidth);
  const scoreAreaHeight = visibleScoreHeight + scoreMargin * 2;
  const videoHeight = Math.round((input.videoHeight * width) / input.videoWidth);
  const curtain = { x: 0, y: 0, width, height: scoreAreaHeight };
  const score = { x: scoreMargin, y: scoreMargin, width: visibleScoreWidth, height: visibleScoreHeight };
  const video = { x: 0, y: scoreAreaHeight, width, height: videoHeight };

  return {
    width,
    height: scoreAreaHeight + videoHeight,
    score,
    curtain,
    video
  };
}
