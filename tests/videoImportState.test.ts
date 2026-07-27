import { describe, expect, it } from "vitest";
import { videoImportButtonLabel, videoImportProgressValue } from "../src/shared/videoImportState";

describe("video import state", () => {
  it("uses a simple idle label before uploading", () => {
    expect(videoImportButtonLabel({ phase: "idle", progress: 0 })).toBe("导入 MP4");
    expect(videoImportProgressValue({ phase: "idle", progress: 0 })).toBe(0);
  });

  it("shows the current upload percentage while the file is uploading", () => {
    expect(videoImportButtonLabel({ phase: "uploading", progress: 42 })).toBe("导入中 42%");
    expect(videoImportProgressValue({ phase: "uploading", progress: 42 })).toBe(42);
  });

  it("holds a full progress bar while the server is generating the preview", () => {
    expect(videoImportButtonLabel({ phase: "processing", progress: 100 })).toBe("处理中");
    expect(videoImportProgressValue({ phase: "processing", progress: 100 })).toBe(100);
  });
});
