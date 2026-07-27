import { describe, expect, it } from "vitest";
import {
  createWorkspaceSnapshot,
  parseWorkspaceSnapshot,
  serializeWorkspaceSnapshot
} from "../src/shared/workspaceAutosave";
import type { SyncProject } from "../src/shared/types";

const project: SyncProject = {
  projectName: "autosave-test",
  video: {
    name: "demo.mp4",
    path: "media/demo.mp4",
    url: "/media/demo.mp4",
    previewPath: "media/preview.mp4",
    previewUrl: "/media/preview.mp4",
    posterPath: "media/poster.jpg",
    posterUrl: "/media/poster.jpg"
  },
  scorePages: [
    { id: 1, name: "page.png", path: "media/page.png", url: "/media/page.png", width: 1000, height: 1400 }
  ],
  measures: [{ id: 1, page: 1, bbox: [12, 24, 120, 88], startTime: 3.25 }],
  exportSettings: {
    canvasMode: "blur",
    canvasColor: "#ffffff",
    canvasColorStyle: "solid",
    exportDirectory: "",
    exportWidth: 1080
  }
};

describe("workspace autosave", () => {
  it("serializes the current project, page, and zoom for refresh restore", () => {
    const snapshot = createWorkspaceSnapshot({ project, pageIndex: 2, zoom: 0.5 });
    const restored = parseWorkspaceSnapshot(serializeWorkspaceSnapshot(snapshot));

    expect(restored.project).toEqual(project);
    expect(restored.pageIndex).toBe(2);
    expect(restored.zoom).toBe(0.5);
  });

  it("rejects incompatible autosave payloads", () => {
    expect(() => parseWorkspaceSnapshot(JSON.stringify({ version: 99, project }))).toThrow(
      "无法读取当前工作区自动保存数据"
    );
  });
});
