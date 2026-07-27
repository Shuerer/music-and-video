import { describe, expect, it } from "vitest";
import { classifyImportFiles } from "../src/shared/importFiles";

function file(name: string, type: string): File {
  return new File([""], name, { type });
}

describe("import file classification", () => {
  it("separates dropped score images, mp4 video, and unsupported files", () => {
    const result = classifyImportFiles([
      file("p1.png", "image/png"),
      file("p2.jpg", "image/jpeg"),
      file("demo.mp4", "video/mp4"),
      file("notes.txt", "text/plain")
    ]);

    expect(result.scoreFiles.map((item) => item.name)).toEqual(["p1.png", "p2.jpg"]);
    expect(result.videoFile?.name).toBe("demo.mp4");
    expect(result.unsupportedFiles.map((item) => item.name)).toEqual(["notes.txt"]);
  });

  it("keeps only the first mp4 as the video asset", () => {
    const result = classifyImportFiles([
      file("first.mp4", "video/mp4"),
      file("second.mp4", "video/mp4")
    ]);

    expect(result.videoFile?.name).toBe("first.mp4");
    expect(result.unsupportedFiles.map((item) => item.name)).toEqual(["second.mp4"]);
  });
});
