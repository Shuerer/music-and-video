export interface ClassifiedImportFiles {
  scoreFiles: File[];
  videoFile: File | null;
  unsupportedFiles: File[];
}

function isScoreImage(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type === "image/png" || file.type === "image/jpeg" || name.endsWith(".png") || name.endsWith(".jpg") || name.endsWith(".jpeg");
}

function isMp4(file: File): boolean {
  return file.type === "video/mp4" || file.name.toLowerCase().endsWith(".mp4");
}

export function classifyImportFiles(files: File[]): ClassifiedImportFiles {
  const result: ClassifiedImportFiles = { scoreFiles: [], videoFile: null, unsupportedFiles: [] };

  files.forEach((file) => {
    if (isScoreImage(file)) {
      result.scoreFiles.push(file);
      return;
    }
    if (isMp4(file) && !result.videoFile) {
      result.videoFile = file;
      return;
    }
    result.unsupportedFiles.push(file);
  });

  return result;
}
