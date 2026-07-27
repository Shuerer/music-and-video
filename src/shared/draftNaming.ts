export function normalizeDraftName(name: string): string {
  const trimmed = name.trim().replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "");
  return trimmed || "untitled";
}

export function draftFileName(name: string): string {
  return `${normalizeDraftName(name)}.json`;
}

export function draftLocationLabel(name: string): string {
  return `workspace/projects/${draftFileName(name)}`;
}

export function draftNameFromFileName(fileName: string): string {
  return fileName.replace(/\.json$/i, "");
}
