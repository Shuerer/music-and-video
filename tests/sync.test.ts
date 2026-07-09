import { describe, expect, it } from "vitest";
import {
  getActiveMeasure,
  markNextMeasureStart,
  nextMeasureId,
  normalizeProject
} from "../src/shared/sync";
import { DEFAULT_EXPORT_SETTINGS } from "../src/shared/exportSettings";
import type { Measure, SyncProject } from "../src/shared/types";

const measures: Measure[] = [
  { id: 1, page: 1, bbox: [10, 10, 40, 40], startTime: 0 },
  { id: 2, page: 1, bbox: [45, 10, 80, 40], startTime: 3.25 },
  { id: 3, page: 2, bbox: [10, 10, 60, 40], startTime: 6.5 }
];

describe("sync helpers", () => {
  it("finds the current measure window by playback time", () => {
    expect(getActiveMeasure(measures, 3.5)).toEqual({
      measure: measures[1],
      startTime: 3.25,
      endTime: 6.5
    });
  });

  it("returns null before the first timed measure", () => {
    expect(getActiveMeasure(measures, -0.1)).toBeNull();
  });

  it("marks the first untimed measure with the current time", () => {
    const result = markNextMeasureStart(
      [
        { ...measures[0] },
        { ...measures[1], startTime: null },
        { ...measures[2], startTime: null }
      ],
      4.1238
    );

    expect(result[1].startTime).toBe(4.124);
    expect(result[2].startTime).toBeNull();
  });

  it("creates the next measure id after existing ids", () => {
    expect(nextMeasureId(measures)).toBe(4);
  });

  it("normalizes project page ids and invalid times", () => {
    const project: SyncProject = {
      projectName: "  ",
      video: null,
      exportSettings: DEFAULT_EXPORT_SETTINGS,
      scorePages: [
        { id: 9, name: "a.png", url: "/media/a.png", path: "a.png", width: 10, height: 10 }
      ],
      measures: [{ id: 2, page: 1, bbox: [-1, 2, 3, 4], startTime: Number.NaN }]
    };

    expect(normalizeProject(project)).toMatchObject({
      projectName: "untitled",
      scorePages: [{ id: 1 }],
      measures: [{ bbox: [0, 2, 3, 4], startTime: null }]
    });
  });
});
