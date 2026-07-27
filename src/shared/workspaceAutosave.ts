import { normalizeProject } from "./sync";
import type { SyncProject } from "./types";

export const WORKSPACE_AUTOSAVE_KEY = "score-sync-workspace-autosave";

interface WorkspaceSnapshotInput {
  project: SyncProject;
  pageIndex: number;
  zoom: number;
}

export interface WorkspaceSnapshot {
  version: 1;
  project: SyncProject;
  pageIndex: number;
  zoom: number;
}

export function createWorkspaceSnapshot(input: WorkspaceSnapshotInput): WorkspaceSnapshot {
  return {
    version: 1,
    project: normalizeProject(input.project),
    pageIndex: Math.max(0, Math.floor(input.pageIndex)),
    zoom: Math.max(0.1, Number(input.zoom.toFixed(3)))
  };
}

export function serializeWorkspaceSnapshot(snapshot: WorkspaceSnapshot): string {
  return JSON.stringify(snapshot);
}

export function parseWorkspaceSnapshot(raw: string): WorkspaceSnapshot {
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot> & { version?: number };
    if (parsed.version !== 1 || !parsed.project) {
      throw new Error("unsupported");
    }
    return createWorkspaceSnapshot({
      project: parsed.project,
      pageIndex: typeof parsed.pageIndex === "number" ? parsed.pageIndex : 0,
      zoom: typeof parsed.zoom === "number" ? parsed.zoom : 0.8
    });
  } catch {
    throw new Error("无法读取当前工作区自动保存数据");
  }
}
