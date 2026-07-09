import { useEffect, useMemo, useRef, useState } from "react";
import { CANVAS_COLORS, DEFAULT_EXPORT_SETTINGS } from "./shared/exportSettings";
import {
  getActiveMeasure,
  markNextMeasureStart,
  nextMeasureId,
  normalizeProject
} from "./shared/sync";
import type { BBox, ExportSettings, Measure, ScorePage, SyncProject, VideoAsset } from "./shared/types";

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

function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = reject;
    image.src = url;
  });
}

async function uploadVideo(file: File): Promise<VideoAsset> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/upload/video", { method: "POST", body: form });
  if (!response.ok) throw new Error(await response.text());
  return response.json();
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
  const shifted: BBox = [x1 + width + gap, y1, x2 + width + gap, y2];
  return {
    ...source,
    id: nextMeasureId(measures),
    bbox: clampBox(shifted, page),
    startTime: null
  };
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
  const [message, setMessage] = useState("准备导入视频和曲谱。");
  const [exportState, setExportState] = useState<ExportState>({
    running: false,
    progress: 0,
    url: null
  });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const currentPage = project.scorePages[pageIndex];
  const active = useMemo(
    () => getActiveMeasure(project.measures, currentTime),
    [project.measures, currentTime]
  );
  const pageMeasures = project.measures.filter(
    (measure) => currentPage && measure.page === currentPage.id
  );
  const sortedMeasures = useMemo(
    () => project.measures.slice().sort((a, b) => a.id - b.id),
    [project.measures]
  );

  const setExportSettings = (patch: Partial<ExportSettings>) => {
    setProject((previous) => ({
      ...previous,
      exportSettings: {
        ...previous.exportSettings,
        ...patch
      }
    }));
  };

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
    setProject((previous) => ({
      ...previous,
      measures: [...previous.measures, clone]
    }));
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
        setProject((previous) => ({
          ...previous,
          measures: markNextMeasureStart(previous.measures, time)
        }));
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
    return {
      x: (event.clientX - rect.left) / zoom,
      y: (event.clientY - rect.top) / zoom
    };
  };

  const addMeasure = (bbox: BBox) => {
    if (!currentPage) return;
    const id = nextMeasureId(project.measures);
    const measure: Measure = { id, page: currentPage.id, bbox, startTime: null };
    setProject((previous) => ({
      ...previous,
      measures: [...previous.measures, measure]
    }));
    setSelectedId(id);
    setSelectedMeasureIds(new Set([id]));
  };

  const updateMeasure = (id: number, patch: Partial<Measure>) => {
    setProject((previous) => ({
      ...previous,
      measures: previous.measures.map((measure) =>
        measure.id === id ? { ...measure, ...patch } : measure
      )
    }));
  };

  const toggleMeasureSelection = (id: number, checked: boolean) => {
    setSelectedMeasureIds((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
    setSelectedId(id);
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
      bbox = [
        drag.original[0] + dx,
        drag.original[1] + dy,
        drag.original[2] + dx,
        drag.original[3] + dy
      ];
    }
    if (drag.mode === "resize") {
      bbox = [drag.original[0], drag.original[1], drag.original[2] + dx, drag.original[3] + dy];
    }
    updateMeasure(drag.measureId, { bbox: clampBox(bbox, currentPage) });
  };

  const stopDrag = () => setDrag(null);

  const saveProject = async () => {
    const response = await fetch(`/api/projects/${encodeURIComponent(project.projectName)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalizeProject(project))
    });
    if (!response.ok) throw new Error(await response.text());
    setMessage(`已保存项目 ${project.projectName}.json`);
  };

  const loadProject = async () => {
    const response = await fetch(`/api/projects/${encodeURIComponent(project.projectName)}`);
    if (!response.ok) throw new Error("没有找到这个项目 JSON");
    const data = (await response.json()) as SyncProject;
    setProject(normalizeProject(data));
    setPageIndex(0);
    setSelectedId(null);
    setSelectedMeasureIds(new Set());
    setCopiedMeasure(null);
    setMessage(`已读取项目 ${project.projectName}.json`);
  };

  const exportVideo = async () => {
    setMessage("正在导出视频，FFmpeg 运行中...");
    setExportState({ running: true, progress: 1, url: null });
    const response = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalizeProject(project))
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
        const event = JSON.parse(line) as {
          type: "progress" | "done" | "error";
          progress?: number;
          url?: string;
          error?: string;
        };
        if (event.type === "progress") {
          setExportState((previous) => ({
            ...previous,
            running: true,
            progress: event.progress ?? previous.progress
          }));
        }
        if (event.type === "done") {
          setExportState({ running: false, progress: 100, url: event.url ?? null });
          setMessage("导出完成，可在页面内预览。");
        }
        if (event.type === "error") {
          setExportState((previous) => ({ ...previous, running: false }));
          throw new Error(event.error ?? "导出失败");
        }
      }
    }
  };

  return (
    <main className="app-shell">
      <section className="topbar">
        <div>
          <h1>曲谱小节同步高亮工具</h1>
          <p>按 N 打点，Ctrl+C / Ctrl+V 快速复制小节框，Delete 删除选中框。</p>
        </div>
        <div className="project-controls">
          <input
            value={project.projectName}
            onChange={(event) =>
              setProject((previous) => ({ ...previous, projectName: event.target.value }))
            }
            aria-label="项目名称"
          />
          <button onClick={() => void saveProject()}>保存 JSON</button>
          <button onClick={() => void loadProject()}>读取 JSON</button>
          <button className="primary" disabled={exportState.running} onClick={() => void exportVideo()}>
            导出视频
          </button>
        </div>
      </section>

      <section className="workspace-grid">
        <aside className="left-panel">
          <label className="file-button">
            导入 MP4
            <input
              type="file"
              accept="video/mp4"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setMessage("正在生成浏览器可播放预览和封面...");
                void uploadVideo(file)
                  .then((video) => {
                    setProject((previous) => ({ ...previous, video }));
                    setMessage(`已导入视频：${file.name}`);
                  })
                  .catch((error) => setMessage(error instanceof Error ? error.message : "视频导入失败"));
              }}
            />
          </label>
          <label className="file-button">
            导入曲谱图片
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                if (!files.length) return;
                void uploadScores(files).then((pages) => {
                  setProject((previous) => ({ ...previous, scorePages: pages, measures: [] }));
                  setSelectedMeasureIds(new Set());
                  setSelectedId(null);
                  setPageIndex(0);
                  setMessage(`已导入 ${pages.length} 页曲谱。`);
                });
              }}
            />
          </label>

          <video
            ref={videoRef}
            src={project.video?.previewUrl ?? project.video?.url}
            poster={project.video?.posterUrl}
            controls
            playsInline
            preload="metadata"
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
            <span>
              {project.scorePages.length ? pageIndex + 1 : 0} / {project.scorePages.length}
            </span>
            <button
              disabled={pageIndex >= project.scorePages.length - 1}
              onClick={() => setPageIndex((value) => value + 1)}
            >
              下一页
            </button>
          </div>

          <label className="zoom-control">
            缩放 {Math.round(zoom * 100)}%
            <input
              type="range"
              min="0.35"
              max="1.6"
              step="0.05"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
          </label>

          <section className="export-settings">
            <h2>导出画面</h2>
            <label>
              曲谱位置
              <select
                value={project.exportSettings.scorePosition}
                onChange={(event) =>
                  setExportSettings({ scorePosition: event.target.value as ExportSettings["scorePosition"] })
                }
              >
                <option value="bottom">视频下方</option>
                <option value="top">视频上方</option>
                <option value="inside">视频内部右下角</option>
              </select>
            </label>
            <label>
              幕布
              <select
                value={project.exportSettings.canvasMode}
                onChange={(event) =>
                  setExportSettings({ canvasMode: event.target.value as ExportSettings["canvasMode"] })
                }
              >
                <option value="blur">本视频内容模糊延展</option>
                <option value="solid">纯色幕布</option>
              </select>
            </label>
            {project.exportSettings.canvasMode === "solid" && (
              <div className="color-grid" aria-label="纯色幕布颜色">
                {CANVAS_COLORS.map((color, index) => (
                  <button
                    key={color}
                    className={project.exportSettings.canvasColor === color ? "color-swatch active" : "color-swatch"}
                    style={{ background: color }}
                    title={`幕布颜色 ${index + 1}`}
                    onClick={() => setExportSettings({ canvasColor: color })}
                  />
                ))}
              </div>
            )}
          </section>

          <div className="export-progress">
            <div>
              <strong>导出进度</strong>
              <span>{exportState.progress}%</span>
            </div>
            <progress max="100" value={exportState.progress} />
          </div>

          <p className="message">{message}</p>

          {exportState.url && (
            <section className="export-preview">
              <h2>导出视频预览</h2>
              <video src={exportState.url} controls preload="metadata" />
              <a className="export-link" href={exportState.url} target="_blank" rel="noreferrer">
                打开导出视频
              </a>
            </section>
          )}
        </aside>

        <section className="score-stage">
          {currentPage ? (
            <div
              className="score-surface"
              style={{
                width: currentPage.width * zoom,
                height: currentPage.height * zoom
              }}
            >
              <img
                src={currentPage.url}
                alt={currentPage.name}
                style={{ width: currentPage.width * zoom, height: currentPage.height * zoom }}
              />
              <svg
                ref={svgRef}
                className="measure-layer"
                width={currentPage.width * zoom}
                height={currentPage.height * zoom}
                viewBox={`0 0 ${currentPage.width} ${currentPage.height}`}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={stopDrag}
                onPointerCancel={stopDrag}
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
                        className={[
                          "measure-box",
                          isSelected ? "selected" : "",
                          isActive ? "active" : ""
                        ].join(" ")}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          setSelectedId(measure.id);
                          setSelectedMeasureIds(new Set([measure.id]));
                          const point = toPagePoint(event);
                          setDrag({
                            mode: "move",
                            measureId: measure.id,
                            startX: point.x,
                            startY: point.y,
                            original: measure.bbox
                          });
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
                            setDrag({
                              mode: "resize",
                              measureId: measure.id,
                              startX: point.x,
                              startY: point.y,
                              original: measure.bbox
                            });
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
                <label
                  key={measure.id}
                  className={measure.id === selectedId ? "measure-row selected-row" : "measure-row"}
                  onClick={() => focusMeasure(measure)}
                >
                  <input
                    className="measure-check"
                    type="checkbox"
                    checked={selectedMeasureIds.has(measure.id)}
                    onChange={(event) => toggleMeasureSelection(measure.id, event.target.checked)}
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
                    onChange={(event) =>
                      updateMeasure(measure.id, {
                        startTime: event.target.value === "" ? null : Number(event.target.value)
                      })
                    }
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
