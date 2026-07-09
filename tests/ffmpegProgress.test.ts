import { describe, expect, it } from "vitest";
import {
  parseDurationSeconds,
  parseTimeSeconds,
  progressFromFfmpegOutput
} from "../src/shared/ffmpegProgress";

describe("ffmpeg progress parsing", () => {
  it("parses duration from ffmpeg output", () => {
    expect(parseDurationSeconds("Duration: 00:02:03.45, start: 0.000000")).toBe(123.45);
  });

  it("parses the latest encoded time", () => {
    expect(parseTimeSeconds("time=00:00:01.00 bitrate=x time=00:00:04.50")).toBe(4.5);
  });

  it("calculates bounded percentage progress", () => {
    const output = "Duration: 00:00:10.00\nframe=10 time=00:00:04.90";
    expect(progressFromFfmpegOutput(output)).toBe(49);
  });
});
