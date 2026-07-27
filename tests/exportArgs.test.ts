import { describe, expect, it } from "vitest";
import { EXPORT_CODEC_ARGS } from "../server/exportArgs";

describe("export ffmpeg args", () => {
  it("uses fast encoding settings for final export", () => {
    expect(EXPORT_CODEC_ARGS).toContain("libx264");
    expect(EXPORT_CODEC_ARGS).toContain("veryfast");
    expect(EXPORT_CODEC_ARGS).toContain("23");
    expect(EXPORT_CODEC_ARGS).toContain("+faststart");
  });
});
