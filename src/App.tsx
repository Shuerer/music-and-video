import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  DEFAULT_EXPORT_SETTINGS,
  EXPORT_WIDTHS,
  GRID_CANVAS_COLORS,
  SOLID_CANVAS_COLORS
} from "./shared/exportSettings";
import { gridCanvasBackground, gridPatternMetricsFromWidth } from "./shared/curtainPattern";
import { buildExportPreviewLayout } from "./shared/exportPreview";
import { curtainPreviewLayerClasses } from "./shared/curtainPreviewStyle";
import {
  ACTIVE_MEASURE_CSS_FILL,
  ACTIVE_MEASURE_CSS_GLOW,
  ACTIVE_MEASURE_CSS_STROKE
} from "./shared/highlightStyle";
import { classifyImportFiles } from "./shared/importFiles";
import { draftFileName, draftLocationLabel, normalizeDraftName } from "./shared/draftNaming";
import { fitScorePageZoom } from "./shared/scoreViewport";
import { videoImportButtonLabel, videoImportProgressValue, type VideoImportState } from "./shared/videoImportState";
import {
  createWorkspaceSnapshot,
  parseWorkspaceSnapshot,
  serializeWorkspaceSnapshot,
  WORKSPACE_AUTOSAVE_KEY
} from "./shared/workspaceAutosave";
import {
  getActiveMeasure,
  markNextMeasureStart,
  nextMeasureId,
  normalizeProject
} from "./shared/sync";
import type { BBox, DraftSummary, ExportSettings, Measure, ScorePage, SyncProject, VideoAsset } from "./shared/types";

const emptyProject: SyncProject = {
  projectName: "example",
  video: null,
  scorePages: [],
  measures: [],
  exportSettings: DEFAULT_EXPORT_SETTINGS
};

type DragMode = "draw" | "move" | "resize";

interface DragState {
  mode: DragMode;
  measureId: number;
  startX: number;
  startY: number;
  original: BBox;
}

interface ExportState {
  running: boolean;
  progress: number;
  url: string | null;
}

interface DraftNotice {
  tone: "info" | "success" | "error";
  text: string;
}

interface DraftListResponse {
  drafts: DraftSummary[];
}

interface SaveDraftResponse {
  ok: true;
  name: string;
  fileName: string;
  location: string;
}

function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = reject;
    image.src = url;
  });
}

async function uploadVideo(
  file: File,
  onUploadProgress: (progress: number) => void,
  onProcessing: () => void
): Promise<VideoAsset> {
  const form = new FormData();
  form.append("file", file);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    let processingStarted = false;

    const beginProcessing = () => {
      if (processingStarted) return;
      processingStarted = true;
      onProcessing();
    };

    request.open("POST", "/api/upload/video");
    request.responseType = "json";

    request.upload.addEventListener("progress", (event) => {
      if (!event.lengthComputable) return;
      const progress = Math.max(1, Math.min(100, Math.round((event.loaded / event.total) * 100)));
      onUploadProgress(progress);
      if (event.loaded >= event.total) beginProcessing();
    });

    request.upload.addEventListener("load", beginProcessing);
    request.onerror = () => reject(new Error("视频导入失败，请稍后重试。"));
    request.onload = () => {
      if (request.status < 200 || request.status >= 300) {
        const errorText =
          typeof request.response === "string"
            ? request.response
            : request.responseText || "视频导入失败，请稍后重试。";
        reject(new Error(errorText));
        return;
      }

      const response =
        request.response && typeof request.response === "object"
          ? (request.response as VideoAsset)
          : (JSON.parse(request.responseText) as VideoAsset);
      resolve(response);
    };

    request.send(form);
  });
}

async function uploadScores(files: File[]): Promise<ScorePage[]> {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  const response = await fetch("/api/upload/score", { method: "POST", body: form });
  if (!response.ok) throw new Error(await response.text());
  const data = (await response.json()) as { pages: ScorePage[] };
  return Promise.all(
    data.pages.map(async (page, index) => {
      const size = await readImageSize(page.url);
      return { ...page, id: index + 1, ...size };
    })
  );
}

function clampBox(box: BBox, page: ScorePage | undefined): BBox {
  const maxX = page?.width ?? 100000;
  const maxY = page?.height ?? 100000;
  const [x1, y1, x2, y2] = box;
  return [
    Math.max(0, Math.min(maxX, Math.min(x1, x2))),
    Math.max(0, Math.min(maxY, Math.min(y1, y2))),
    Math.max(0, Math.min(maxX, Math.max(x1, x2))),
    Math.max(0, Math.min(maxY, Math.max(y1, y2)))
  ];
}

function cloneMeasureAfter(source: Measure, measures: Measure[], page?: ScorePage): Measure {
  const [x1, y1, x2, y2] = source.bbox;
  const width = x2 - x1;
  const gap = Math.max(8, Math.round(width * 0.04));
  return {
    ...source,
    id: nextMeasureId(measures),
    bbox: clampBox([x1 + width + gap, y1, x2 + width + gap, y2], page),
    startTime: null
  };
}

function readWorkspaceAutosave() {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(WORKSPACE_AUTOSAVE_KEY);
  if (!raw) return null;

  try {
    return parseWorkspaceSnapshot(raw);
  } catch {
    window.localStorage.removeItem(WORKSPACE_AUTOSAVE_KEY);
    return null;
  }
}

export function App() {
  const [project, setProject] = useState<SyncProject>(emptyProject);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(0.8);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedMeasureIds, setSelectedMeasureIds] = useState<Set<number>>(new Set());
  const [copiedMeasure, setCopiedMeasure] = useState<Measure | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [videoSize, setVideoSize] = useState<{ width: number; height: number } | null>(null);
  const [message, setMessage] = useState("准备导入视频和曲谱。");
  const [exportState, setExportState] = useState<ExportState>({ running: false, progress: 0, url: null });
  const [videoImportState, setVideoImportState] = useState<VideoImportState>({ phase: "idle", progress: 0 });
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [draftAction, setDraftAction] = useState<"save" | "load" | null>(null);
  const [draftNotice, setDraftNotice] = useState<DraftNotice>({
    tone: "info",
    text: "草稿保存在本机，关闭网页后可以继续打开。"
  });
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const scoreInputRef = useRef<HTMLInputElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scoreStageRef = useRef<HTMLElement | null>(null);

  const currentPage = project.scorePages[pageIndex];
  const normalizedDraftName = useMemo(() => normalizeDraftName(project.projectName), [project.projectName]);
  const currentDraftLocation = useMemo(() => draftLocationLabel(project.projectName), [project.projectName]);
  const draftMetaLocation = useMemo(() => `本机位置：${currentDraftLocation}`, [currentDraftLocation]);
  const isVideoImporting = videoImportState.phase !== "idle";
  const videoImportLabel = videoImportButtonLabel(videoImportState);
  const videoImportProgress = videoImportProgressValue(videoImportState);
  const active = useMemo(() => getActiveMeasure(project.measures, currentTime), [project.measures, currentTime]);
  const pageMeasures = project.measures.filter((measure) => currentPage && measure.page === currentPage.id);
  const sortedMeasures = useMemo(() => project.measures.slice().sort((a, b) => a.id - b.id), [project.measures]);
  const previewLayout = useMemo(() => {
    if (!currentPage || !videoSize) return null;
    return buildExportPreviewLayout({
      scoreWidth: currentPage.width,
      scoreHeight: currentPage.height,
      videoWidth: videoSize.width,
      videoHeight: videoSize.height,
      previewWidth: 240
    });
  }, [currentPage, videoSize]);
  const previewGridBackground = useMemo(() => {
    if (
      !previewLayout ||
      project.exportSettings.canvasMode !== "solid" ||
      project.exportSettings.canvasColorStyle !== "grid"
    ) {
      return null;
    }
    const { cell } = gridPatternMetricsFromWidth(previewLayout.width, 14);
    return gridCanvasBackground(project.exportSettings.canvasColor, cell);
  }, [
    previewLayout,
    project.exportSettings.canvasColor,
    project.exportSettings.canvasColorStyle,
    project.exportSettings.canvasMode
  ]);
  const previewLayerClasses = useMemo(
    () => curtainPreviewLayerClasses(project.exportSettings.canvasMode),
    [project.exportSettings.canvasMode]
  );

  const setExportSettings = (patch: Partial<ExportSettings>) => {
    setProject((previous) => ({
      ...previous,
      exportSettings: { ...previous.exportSettings, ...patch }
    }));
  };

  const refreshDrafts = async () => {
    const response = await fetch("/api/projects");
    if (!response.ok) throw new Error("读取草稿列表失败");
    const data = (await response.json()) as DraftListResponse;
    setDrafts(data.drafts);
  };

  const fitImportedPage = (page: ScorePage) => {
    const rect = scoreStageRef.current?.getBoundingClientRect();
    setZoom(
      fitScorePageZoom({
        pageWidth: page.width,
        pageHeight: page.height,
        viewportWidth: rect?.width ?? 900,
        viewportHeight: rect?.height ?? 700
      })
    );
  };

  const applyImportedScores = async (files: File[]) => {
    const pages = await uploadScores(files);
    setProject((previous) => ({ ...previous, scorePages: pages, measures: [] }));
    setSelectedMeasureIds(new Set());
    setSelectedId(null);
    setPageIndex(0);
    if (pages[0]) fitImportedPage(pages[0]);
    setMessage(`已导入 ${pages.length} 页曲谱。`);
  };

  const applyImportedVideo = async (file: File) => {
    setVideoImportState({ phase: "uploading", progress: 0 });
    setMessage("正在上传视频...");
    try {
      const video = await uploadVideo(
        file,
        (progress) => {
          setVideoImportState({ phase: "uploading", progress });
          if (progress < 100) setMessage(`正在上传视频 ${progress}%...`);
        },
        () => {
          setVideoImportState({ phase: "processing", progress: 100 });
          setMessage("正在生成浏览器可播放预览和封面...");
        }
      );
      setProject((previous) => ({ ...previous, video }));
      setMessage(`已导入视频：${file.name}`);
    } finally {
      setVideoImportState({ phase: "idle", progress: 0 });
    }
  };

  const handleDroppedFiles = async (files: File[]) => {
    const classified = classifyImportFiles(files);
    const tasks: Promise<void>[] = [];

    if (classified.videoFile) tasks.push(applyImportedVideo(classified.videoFile));
    if (classified.scoreFiles.length) tasks.push(applyImportedScores(classified.scoreFiles));
    if (classified.unsupportedFiles.length) {
      setMessage(`不支持的文件：${classified.unsupportedFiles.map((file) => file.name).join("、")}`);
    }
    if (!tasks.length) return;
    await Promise.all(tasks);
  };

  useEffect(() => {
    const snapshot = readWorkspaceAutosave();
    if (snapshot) {
      setProject(snapshot.project);
      setPageIndex(
        snapshot.project.scorePages.length
          ? Math.min(snapshot.pageIndex, snapshot.project.scorePages.length - 1)
          : 0
      );
      setZoom(snapshot.zoom);
      setMessage("已恢复刷新前的工作区。");
    }
    setWorkspaceReady(true);
  }, []);

  useEffect(() => {
    void refreshDrafts().catch(() => {
      setDraftNotice({
        tone: "info",
        text: "暂时没有读取到已有草稿，仍然可以直接输入草稿名保存。"
      });
    });
  }, []);

  useEffect(() => {
    if (!workspaceReady || typeof window === "undefined") return;
    const snapshot = createWorkspaceSnapshot({ project, pageIndex, zoom });
    window.localStorage.setItem(WORKSPACE_AUTOSAVE_KEY, serializeWorkspaceSnapshot(snapshot));
  }, [workspaceReady, project, pageIndex, zoom]);

  const deleteSelectedMeasures = () => {
    const ids = selectedMeasureIds.size
      ? selectedMeasureIds
      : selectedId !== null
        ? new Set([selectedId])
        : new Set<number>();
    if (!ids.size) return;
    setProject((previous) => ({
      ...previous,
      measures: previous.measures.filter((measure) => !ids.has(measure.id))
    }));
    setSelectedId(null);
    setSelectedMeasureIds(new Set());
  };

  const copySelectedMeasure = () => {
    if (selectedId === null) return;
    const measure = project.measures.find((item) => item.id === selectedId);
    if (!measure) return;
    setCopiedMeasure(measure);
    setMessage(`已复制小节框 #${measure.id}`);
  };

  const pasteCopiedMeasure = () => {
    if (!copiedMeasure) return;
    const page = project.scorePages.find((item) => item.id === copiedMeasure.page);
    const clone = cloneMeasureAfter(copiedMeasure, project.measures, page);
    setProject((previous) => ({ ...previous, measures: [...previous.measures, clone] }));
    setCopiedMeasure(clone);
    setSelectedId(clone.id);
    setSelectedMeasureIds(new Set([clone.id]));
    const targetPage = project.scorePages.findIndex((item) => item.id === clone.page);
    if (targetPage >= 0) setPageIndex(targetPage);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.ctrlKey && event.key.toLowerCase() === "c") {
        event.preventDefault();
        copySelectedMeasure();
        return;
      }
      if (event.ctrlKey && event.key.toLowerCase() === "v") {
        event.preventDefault();
        pasteCopiedMeasure();
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) void video.play();
        else video.pause();
      }
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        const time = videoRef.current?.currentTime ?? currentTime;
        setProject((previous) => ({ ...previous, measures: markNextMeasureStart(previous.measures, time) }));
      }
      if (event.key === "Delete") {
        event.preventDefault();
        deleteSelectedMeasures();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentTime, selectedId, selectedMeasureIds, copiedMeasure, project.measures]);

  const toPagePoint = (event: React.PointerEvent<SVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (event.clientX - rect.left) / zoom, y: (event.clientY - rect.top) / zoom };
  };

  const addMeasure = (bbox: BBox) => {
    if (!currentPage) return;
    const id = nextMeasureId(project.measures);
    const measure: Measure = { id, page: currentPage.id, bbox, startTime: null };
    setProject((previous) => ({ ...previous, measures: [...previous.measures, measure] }));
    setSelectedId(id);
    setSelectedMeasureIds(new Set([id]));
  };

  const updateMeasure = (id: number, patch: Partial<Measure>) => {
    setProject((previous) => ({
      ...previous,
      measures: previous.measures.map((measure) => (measure.id === id ? { ...measure, ...patch } : measure))
    }));
  };

  const focusMeasure = (measure: Measure) => {
    setSelectedId(measure.id);
    const targetPage = project.scorePages.findIndex((page) => page.id === measure.page);
    if (targetPage >= 0) setPageIndex(targetPage);
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!currentPage || event.target !== event.currentTarget) return;
    const point = toPagePoint(event);
    const id = nextMeasureId(project.measures);
    const bbox: BBox = [point.x, point.y, point.x, point.y];
    addMeasure(bbox);
    setDrag({ mode: "draw", measureId: id, startX: point.x, startY: point.y, original: bbox });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!drag || !currentPage) return;
    const point = toPagePoint(event);
    const dx = point.x - drag.startX;
    const dy = point.y - drag.startY;
    let bbox: BBox = drag.original;
    if (drag.mode === "draw") bbox = [drag.startX, drag.startY, point.x, point.y];
    if (drag.mode === "move") {
      bbox = [drag.original[0] + dx, drag.original[1] + dy, drag.original[2] + dx, drag.original[3] + dy];
    }
    if (drag.mode === "resize") bbox = [drag.original[0], drag.original[1], drag.original[2] + dx, drag.original[3] + dy];
    updateMeasure(drag.measureId, { bbox: clampBox(bbox, currentPage) });
  };

  const saveProject = async () => {
    setDraftAction("save");
    const projectToSave = normalizeProject({ ...project, projectName: normalizedDraftName });
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(normalizedDraftName)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(projectToSave)
      });
      if (!response.ok) throw new Error("保存草稿失败，请稍后重试。");
      const saved = (await response.json()) as SaveDraftResponse;
      setProject(projectToSave);
      await refreshDrafts();
      setDraftNotice({
        tone: "success",
        text: `草稿已保存：${saved.fileName}`
      });
      setMessage(`草稿已保存到 ${saved.location}`);
    } catch (error) {
      const text = error instanceof Error ? error.message : "保存草稿失败，请稍后重试。";
      setDraftNotice({ tone: "error", text });
      setMessage(text);
    } finally {
      setDraftAction(null);
    }
  };

  const loadProject = async () => {
    setDraftAction("load");
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(normalizedDraftName)}`);
      if (response.status === 404) {
        throw new Error(`没有找到草稿 ${draftFileName(project.projectName)}，请先保存一次或从已有草稿里选择。`);
      }
      if (!response.ok) throw new Error("读取草稿失败，请稍后重试。");
      const loaded = normalizeProject((await response.json()) as SyncProject);
      setProject(loaded);
      setPageIndex(0);
      setSelectedId(null);
      setSelectedMeasureIds(new Set());
      setCopiedMeasure(null);
      if (loaded.scorePages[0]) fitImportedPage(loaded.scorePages[0]);
      setDraftNotice({
        tone: "success",
        text: `已读取草稿：${draftFileName(loaded.projectName)}`
      });
      setMessage(`已读取 ${draftLocationLabel(loaded.projectName)}`);
    } catch (error) {
      const text = error instanceof Error ? error.message : "读取草稿失败，请稍后重试。";
      setDraftNotice({ tone: "error", text });
      setMessage(text);
    } finally {
      setDraftAction(null);
    }
  };

  const selectSavedDraft = (name: string) => {
    if (!name) return;
    setProject((previous) => ({ ...previous, projectName: name }));
    setDraftNotice({
      tone: "info",
      text: `已选中草稿 ${draftFileName(name)}，点击“读取草稿”继续编辑。`
    });
  };

  const selectExportDirectory = async (): Promise<string> => {
    const response = await fetch("/api/select-export-directory");
    if (!response.ok) throw new Error(await response.text());
    const data = (await response.json()) as { directory: string };
    return data.directory;
  };

  const exportVideo = async () => {
    const exportDirectory = await selectExportDirectory();
    if (!exportDirectory) {
      setMessage("已取消导出。");
      return;
    }
    const projectForExport = normalizeProject({
      ...project,
      exportSettings: { ...project.exportSettings, exportDirectory }
    });
    setProject(projectForExport);
    setMessage("正在导出视频，FFmpeg 运行中...");
    setExportState({ running: true, progress: 1, url: null });
    const response = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(projectForExport)
    });
    if (!response.ok || !response.body) throw new Error(await response.text());
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as { type: "progress" | "done" | "error"; progress?: number; url?: string; path?: string; error?: string };
        if (event.type === "progress") {
          setExportState((previous) => ({ ...previous, running: true, progress: event.progress ?? previous.progress }));
        }
        if (event.type === "done") {
          setExportState({ running: false, progress: 100, url: event.url ?? null });
          setMessage(`导出完成：${event.path ?? "已生成 mp4"}`);
        }
        if (event.type === "error") {
          setExportState((previous) => ({ ...previous, running: false }));
          throw new Error(event.error ?? "导出失败");
        }
      }
    }
  };

  return (
    <main
      className={isDraggingFiles ? "app-shell dragging-files" : "app-shell"}
      style={
        {
          "--active-measure-fill": ACTIVE_MEASURE_CSS_FILL,
          "--active-measure-stroke": ACTIVE_MEASURE_CSS_STROKE,
          "--active-measure-glow": ACTIVE_MEASURE_CSS_GLOW
        } as CSSProperties
      }
      onDragOver={(event) => {
        event.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setIsDraggingFiles(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDraggingFiles(false);
        void handleDroppedFiles(Array.from(event.dataTransfer.files)).catch((error) => {
          setMessage(error instanceof Error ? error.message : "文件导入失败");
        });
      }}
    >
      <section className="topbar">
        <div className="topbar-brand">
          <h1>随奏亮谱</h1>
          <p>导入视频和曲谱，框出小节，按空格播放/暂停，按 N 打点，回放时自动跟随高亮。</p>
        </div>
        <div className="project-controls" aria-label="本地草稿与导出">
          <div className="topbar-actions">
            <div className="topbar-block draft-save-group">
              <label className="draft-name-field">
                <span>草稿名</span>
                <input
                  value={project.projectName}
                  onChange={(event) => setProject((previous) => ({ ...previous, projectName: event.target.value }))}
                  aria-label="草稿名"
                  placeholder="例如：interstellar"
                />
              </label>
              <button
                title={`保存到 ${currentDraftLocation}`}
                disabled={draftAction !== null}
                onClick={() => void saveProject()}
              >
                {draftAction === "save" ? "保存中" : "保存草稿"}
              </button>
            </div>

            <div className="topbar-block draft-load-group">
              <button
                title={`读取 ${draftFileName(project.projectName)}`}
                disabled={draftAction !== null}
                onClick={() => void loadProject()}
              >
                {draftAction === "load" ? "读取中" : "读取草稿"}
              </button>
              <label className="saved-drafts-field">
                <span>已有草稿</span>
                <select
                  value=""
                  aria-label="已有草稿"
                  onChange={(event) => selectSavedDraft(event.target.value)}
                >
                  <option value="">请选择</option>
                  {drafts.map((draft) => (
                    <option key={draft.fileName} value={draft.name}>
                      {draft.fileName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="topbar-block export-group">
              <button
                className={exportState.running ? "primary export-action running" : "primary export-action"}
                disabled={exportState.running}
                onClick={() => void exportVideo()}
              >
                <span>{exportState.running ? `导出中 ${exportState.progress}%` : "导出视频"}</span>
                {exportState.running && <span className="export-action-progress" style={{ width: `${exportState.progress}%` }} />}
              </button>
              {exportState.url && (
                <a className="export-link compact" href={exportState.url} target="_blank" rel="noreferrer">
                  查看成片
                </a>
              )}
            </div>
          </div>

          <div className="topbar-meta">
            <p className={`draft-notice ${draftNotice.tone}`}>
              {draftNotice.text}
              <span className="draft-hint-inline">{draftMetaLocation}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="workspace-grid">
        <aside className="left-panel">
          <button
            type="button"
            className={isVideoImporting ? "file-button import-action running" : "file-button import-action"}
            disabled={isVideoImporting}
            style={{ "--import-progress": `${videoImportProgress}%` } as CSSProperties}
            onClick={() => videoInputRef.current?.click()}
          >
            {videoImportLabel}
          </button>
          <input
            ref={videoInputRef}
            className="hidden-file-input"
            type="file"
            accept="video/mp4"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void applyImportedVideo(file)
                .catch((error) => setMessage(error instanceof Error ? error.message : "视频导入失败"))
                .finally(() => {
                  event.currentTarget.value = "";
                });
            }}
          />

          <button
            type="button"
            className="file-button"
            onClick={() => scoreInputRef.current?.click()}
          >
            导入曲谱图片
          </button>
          <input
            ref={scoreInputRef}
            className="hidden-file-input"
            type="file"
            multiple
            accept="image/png,image/jpeg"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              if (!files.length) return;
              void applyImportedScores(files).catch((error) => {
                setMessage(error instanceof Error ? error.message : "曲谱导入失败");
              }).finally(() => {
                event.currentTarget.value = "";
              });
            }}
          />

          <video
            ref={videoRef}
            src={project.video?.previewUrl ?? project.video?.url}
            poster={project.video?.posterUrl}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => {
              setVideoSize({
                width: event.currentTarget.videoWidth || 16,
                height: event.currentTarget.videoHeight || 9
              });
            }}
            onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          />

          <div className="status-block">
            <strong>当前时间</strong>
            <span>{currentTime.toFixed(3)}s</span>
            <strong>当前小节</strong>
            <span>{active ? `#${active.measure.id}` : "未进入已打点小节"}</span>
          </div>

          <div className="page-controls">
            <button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)}>
              上一页
            </button>
            <span>{project.scorePages.length ? pageIndex + 1 : 0} / {project.scorePages.length}</span>
            <button disabled={pageIndex >= project.scorePages.length - 1} onClick={() => setPageIndex((value) => value + 1)}>
              下一页
            </button>
          </div>

          <label className="zoom-control">
            缩放 {Math.round(zoom * 100)}%
            <input type="range" min="0.35" max="1.6" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
          </label>

          <section className="export-settings">
            <h2>导出画面</h2>
            <p className="export-mode">内容自适应：当前曲谱图在上，演奏视频在下，二者同宽。</p>
            <label>
              清晰度
              <select
                value={project.exportSettings.exportWidth}
                onChange={(event) => setExportSettings({ exportWidth: Number(event.target.value) })}
              >
                {EXPORT_WIDTHS.map((width) => (
                  <option key={width} value={width}>
                    {width === 720 ? "快速" : width === 1080 ? "推荐" : "高清"} {width}px
                  </option>
                ))}
              </select>
            </label>
            <label>
              幕布
              <select
                value={project.exportSettings.canvasMode}
                onChange={(event) => setExportSettings({ canvasMode: event.target.value as ExportSettings["canvasMode"] })}
              >
                <option value="blur">画面虚化填充</option>
                <option value="solid">色卡</option>
              </select>
            </label>
            {project.exportSettings.canvasMode === "solid" && (
              <>
                <label>
                  色卡样式
                  <select
                    value={project.exportSettings.canvasColorStyle}
                    onChange={(event) => setExportSettings({ canvasColorStyle: event.target.value as ExportSettings["canvasColorStyle"] })}
                  >
                    <option value="solid">纯色</option>
                    <option value="grid">格子</option>
                  </select>
                </label>
                <div className="color-grid" aria-label="幕布颜色">
                  {(project.exportSettings.canvasColorStyle === "solid" ? SOLID_CANVAS_COLORS : GRID_CANVAS_COLORS).map((color, index) => (
                    <button
                      key={color}
                      className={project.exportSettings.canvasColor === color ? "color-swatch active" : "color-swatch"}
                      style={
                        project.exportSettings.canvasColorStyle === "grid"
                          ? gridCanvasBackground(color, 14)
                          : { background: color }
                      }
                      title={`幕布颜色 ${index + 1}`}
                      onClick={() => setExportSettings({ canvasColor: color })}
                    />
                  ))}
                </div>
              </>
            )}
            <div className="curtain-preview">
              <strong>幕布效果预览</strong>
              {previewLayout ? (
                <div
                  className="curtain-preview-frame"
                  style={{ width: previewLayout.width, height: previewLayout.height }}
                >
                  <div
                    className="curtain-preview-score"
                    style={{
                      left: previewLayout.score.x,
                      top: previewLayout.score.y,
                      width: previewLayout.score.width,
                      height: previewLayout.score.height,
                      backgroundImage: `url(${currentPage?.url})`
                    }}
                  />
                  <div
                    className={previewLayerClasses.curtain}
                    style={{
                      left: previewLayout.curtain.x,
                      top: previewLayout.curtain.y,
                      width: previewLayout.curtain.width,
                      height: previewLayout.curtain.height,
                      backgroundColor:
                        project.exportSettings.canvasMode === "solid"
                          ? previewGridBackground?.backgroundColor ?? project.exportSettings.canvasColor
                          : "#dfe5df",
                      backgroundImage:
                        project.exportSettings.canvasMode === "blur" && project.video?.posterUrl
                          ? `url(${project.video.posterUrl})`
                          : previewGridBackground?.backgroundImage,
                      backgroundSize: previewGridBackground?.backgroundSize
                    }}
                  />
                  <div
                    className={previewLayerClasses.video}
                    style={{
                      left: previewLayout.video.x,
                      top: previewLayout.video.y,
                      width: previewLayout.video.width,
                      height: previewLayout.video.height,
                      backgroundImage: project.video?.posterUrl ? `url(${project.video.posterUrl})` : undefined
                    }}
                  />
                </div>
              ) : (
                <span>导入视频和曲谱后显示</span>
              )}
            </div>
          </section>

          <p className="message">{message}</p>
        </aside>

        <section ref={scoreStageRef} className="score-stage">
          <div className="score-stage-content">
            {currentPage ? (
              <div className="score-surface" style={{ width: currentPage.width * zoom, height: currentPage.height * zoom }}>
                <img src={currentPage.url} alt={currentPage.name} style={{ width: currentPage.width * zoom, height: currentPage.height * zoom }} />
                <svg
                  ref={svgRef}
                  className="measure-layer"
                  width={currentPage.width * zoom}
                  height={currentPage.height * zoom}
                  viewBox={`0 0 ${currentPage.width} ${currentPage.height}`}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => setDrag(null)}
                  onPointerCancel={() => setDrag(null)}
                >
                  {pageMeasures.map((measure) => {
                    const [x1, y1, x2, y2] = measure.bbox;
                    const isSelected = measure.id === selectedId;
                    const isActive = active?.measure.id === measure.id;
                    return (
                      <g key={measure.id}>
                        <rect
                          x={x1}
                          y={y1}
                          width={Math.max(1, x2 - x1)}
                          height={Math.max(1, y2 - y1)}
                          rx={isActive ? 18 : 0}
                          ry={isActive ? 18 : 0}
                          className={["measure-box", isSelected ? "selected" : "", isActive ? "active" : ""].join(" ")}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            setSelectedId(measure.id);
                            setSelectedMeasureIds(new Set([measure.id]));
                            const point = toPagePoint(event);
                            setDrag({ mode: "move", measureId: measure.id, startX: point.x, startY: point.y, original: measure.bbox });
                          }}
                        />
                        <text x={x1 + 8} y={y1 + 20} className="measure-label">
                          {measure.id}
                        </text>
                        {isSelected && (
                          <rect
                            x={x2 - 12}
                            y={y2 - 12}
                            width={14}
                            height={14}
                            className="resize-handle"
                            onPointerDown={(event) => {
                              event.stopPropagation();
                              const point = toPagePoint(event);
                              setDrag({ mode: "resize", measureId: measure.id, startX: point.x, startY: point.y, original: measure.bbox });
                            }}
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="empty-stage">请先导入一页或多页 png/jpg 曲谱。</div>
            )}
          </div>
        </section>

        <aside className="right-panel">
          <header className="measure-panel-header">
            <div>
              <h2>小节时间</h2>
              <p>已选 {selectedMeasureIds.size} 个</p>
            </div>
            <button disabled={!selectedMeasureIds.size && selectedId === null} onClick={deleteSelectedMeasures}>
              删除选中
            </button>
          </header>
          <div className="measure-list-window">
            <div className="measure-list">
              {sortedMeasures.map((measure) => (
                <label key={measure.id} className={measure.id === selectedId ? "measure-row selected-row" : "measure-row"} onClick={() => focusMeasure(measure)}>
                  <input
                    className="measure-check"
                    type="checkbox"
                    checked={selectedMeasureIds.has(measure.id)}
                    onChange={(event) => {
                      setSelectedMeasureIds((previous) => {
                        const next = new Set(previous);
                        if (event.target.checked) next.add(measure.id);
                        else next.delete(measure.id);
                        return next;
                      });
                      setSelectedId(measure.id);
                    }}
                    onClick={(event) => event.stopPropagation()}
                  />
                  <span>#{measure.id}</span>
                  <span>P{measure.page}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={measure.startTime ?? ""}
                    placeholder="未打点"
                    onChange={(event) => updateMeasure(measure.id, { startTime: event.target.value === "" ? null : Number(event.target.value) })}
                    onClick={(event) => event.stopPropagation()}
                  />
                </label>
              ))}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
