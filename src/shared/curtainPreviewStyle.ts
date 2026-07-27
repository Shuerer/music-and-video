import type { ExportSettings } from "./types";

export interface CurtainPreviewLayerClasses {
  curtain: string;
  video: string;
}

export function curtainPreviewLayerClasses(
  canvasMode: ExportSettings["canvasMode"]
): CurtainPreviewLayerClasses {
  return {
    curtain: canvasMode === "blur" ? "curtain-preview-curtain is-blurred" : "curtain-preview-curtain",
    video: "curtain-preview-video"
  };
}
