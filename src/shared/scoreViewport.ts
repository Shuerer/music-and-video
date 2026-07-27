export interface ScoreViewportInput {
  pageWidth: number;
  pageHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  padding?: number;
}

export function fitScorePageZoom(input: ScoreViewportInput): number {
  if (input.pageWidth <= 0 || input.pageHeight <= 0 || input.viewportWidth <= 0 || input.viewportHeight <= 0) return 1;
  const padding = input.padding ?? 28;
  const availableWidth = Math.max(1, input.viewportWidth - padding * 2);
  const availableHeight = Math.max(1, input.viewportHeight - padding * 2);
  const zoom = Math.min(availableWidth / input.pageWidth, availableHeight / input.pageHeight, 1);
  return Math.max(0.1, Number(zoom.toFixed(2)));
}
