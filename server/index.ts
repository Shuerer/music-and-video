import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import express from "express";
import multer from "multer";
import { spawn, execFile } from "node:child_process";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  draftFileName,
  draftLocationLabel,
  draftNameFromFileName,
  normalizeDraftName
} from "../src/shared/draftNaming";
import { normalizeExportSettings } from "../src/shared/exportSettings";
import { progressFromFfmpegOutput, parseDurationSeconds } from "../src/shared/ffmpegProgress";
import type { DraftSummary, SyncProject } from "../src/shared/types";
import { EXPORT_CODEC_ARGS } from "./exportArgs";
import { buildExportFilter } from "./exportFilter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const workspaceDir = path.join(rootDir, "workspace");
const mediaDir = path.join(workspaceDir, "media");
const projectDir = path.join(workspaceDir, "projects");
const exportDir = path.join(workspaceDir, "exports");
const distDir = path.join(rootDir, "dist");
const port = Number(process.env.PORT ?? 4177);

await Promise.all([
  fs.mkdir(mediaDir, { recursive: true }),
  fs.mkdir(projectDir, { recursive: true }),
  fs.mkdir(exportDir, { recursive: true })
]);

const app = express();
app.use(express.json({ limit: "25mb" }));
app.use("/media", express.static(mediaDir));
app.use("/exports", express.static(exportDir));

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, mediaDir),
  filename: (_req, file, callback) => {
    const safeBase = path
      .basename(file.originalname, path.extname(file.originalname))
      .replace(/[^\w.-]+/g, "_")
      .slice(0, 80);
    const ext = path.extname(file.originalname).toLowerCase();
    callback(null, `${Date.now()}-${safeBase || "asset"}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 1024 }
});

function projectPath(name: string): string {
  return path.join(projectDir, draftFileName(name));
}

async function listSavedDrafts(): Promise<DraftSummary[]> {
  const entries = await fs.readdir(projectDir, { withFileTypes: true });
  const drafts = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".json"))
      .map(async (entry) => {
        const stat = await fs.stat(path.join(projectDir, entry.name));
        return {
          name: draftNameFromFileName(entry.name),
          fileName: entry.name,
          updatedAt: stat.mtime.toISOString()
        };
      })
  );

  return drafts.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function runFfmpeg(args: string[], onStderr?: (chunk: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegInstaller.path, args, {
      windowsHide: true
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      onStderr?.(text);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr || `FFmpeg exited with code ${code}`));
      }
    });
  });
}

function mediaName(prefix: string, file: Express.Multer.File, ext: string): string {
  const safeBase = path
    .basename(file.filename, path.extname(file.filename))
    .replace(/[^\w.-]+/g, "_")
    .slice(0, 80);
  return `${prefix}-${safeBase}${ext}`;
}

function chooseDirectory(): Promise<string> {
  const script = [
    "Add-Type -AssemblyName System.Windows.Forms",
    "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog",
    "$dialog.Description = '选择导出视频保存文件夹'",
    "$dialog.ShowNewFolderButton = $true",
    "if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.SelectedPath }"
  ].join("; ");

  return new Promise((resolve, reject) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-STA", "-Command", script],
      { windowsHide: false },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, ffmpegPath: ffmpegInstaller.path });
});

app.get("/api/select-export-directory", async (_req, res) => {
  try {
    const directory = await chooseDirectory();
    res.json({ directory });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Directory selection failed" });
  }
});

app.get("/api/exported-video", async (req, res) => {
  const filePath = typeof req.query.path === "string" ? req.query.path : "";
  if (!filePath || path.extname(filePath).toLowerCase() !== ".mp4") {
    return res.status(400).send("Invalid video path");
  }
  if (!fsSync.existsSync(filePath)) {
    return res.status(404).send("Video not found");
  }
  res.type("video/mp4");
  res.sendFile(path.resolve(filePath));
});

app.post("/api/upload/video", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });
  const sourcePath = path.join(mediaDir, req.file.filename);
  const previewPath = mediaName("preview", req.file, ".mp4");
  const posterPath = mediaName("poster", req.file, ".jpg");

  try {
    await runFfmpeg([
      "-y",
      "-i",
      sourcePath,
      "-map",
      "0:v:0",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      path.join(mediaDir, previewPath)
    ]);

    await runFfmpeg([
      "-y",
      "-i",
      sourcePath,
      "-frames:v",
      "1",
      "-vf",
      "scale=640:-2",
      path.join(mediaDir, posterPath)
    ]);
  } catch (error) {
    return res.status(500).json({
      error: error instanceof Error ? error.message : "Video preview generation failed"
    });
  }

  res.json({
    name: req.file.originalname,
    path: req.file.filename,
    url: `/media/${req.file.filename}`,
    previewPath,
    previewUrl: `/media/${previewPath}`,
    posterPath,
    posterUrl: `/media/${posterPath}`
  });
});

app.post("/api/upload/score", upload.array("files"), async (req, res) => {
  const files = req.files as Express.Multer.File[] | undefined;
  if (!files?.length) return res.status(400).json({ error: "No files uploaded" });

  res.json({
    pages: files.map((file, index) => ({
      id: index + 1,
      name: file.originalname,
      path: file.filename,
      url: `/media/${file.filename}`,
      width: 0,
      height: 0
    }))
  });
});

app.post("/api/projects/:name", async (req, res) => {
  const project = req.body as SyncProject;
  const name = normalizeDraftName(req.params.name);
  await fs.writeFile(projectPath(name), JSON.stringify(project, null, 2), "utf-8");
  res.json({
    ok: true,
    name,
    fileName: draftFileName(name),
    location: draftLocationLabel(name)
  });
});

app.get("/api/projects", async (_req, res) => {
  res.json({
    drafts: await listSavedDrafts()
  });
});

app.get("/api/projects/:name", async (req, res) => {
  try {
    const data = await fs.readFile(projectPath(req.params.name), "utf-8");
    res.type("json").send(data);
  } catch {
    res.status(404).json({ error: "Project not found" });
  }
});

app.post("/api/export", async (req, res) => {
  const project = req.body as SyncProject;
  if (!project.video?.path) return res.status(400).json({ error: "Missing video" });
  if (!project.scorePages.length) return res.status(400).json({ error: "Missing score pages" });
  if (!project.measures.some((measure) => typeof measure.startTime === "number")) {
    return res.status(400).json({ error: "No timed measures" });
  }

  const videoPath = path.join(mediaDir, project.video.path);
  const outputName = `${Date.now()}-${project.projectName.replace(/[^\w.-]+/g, "_") || "export"}.mp4`;
  const settings = normalizeExportSettings(project.exportSettings);
  const targetDir = settings.exportDirectory ? path.resolve(settings.exportDirectory) : exportDir;
  await fs.mkdir(targetDir, { recursive: true });
  const outputPath = path.join(targetDir, outputName);
  const { filter } = buildExportFilter(project.scorePages, project.measures, settings);

  const ffmpegInputs = project.scorePages.flatMap((page) => [
    "-loop",
    "1",
    "-i",
    path.join(mediaDir, page.path)
  ]);

  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.write(`${JSON.stringify({ type: "progress", progress: 1, message: "FFmpeg started" })}\n`);

  try {
    let duration: number | null = null;
    let lastProgress = 1;
    await runFfmpeg([
      "-y",
      "-i",
      videoPath,
      ...ffmpegInputs,
      "-filter_complex",
      filter,
      "-map",
      "[outv]",
      "-map",
      "0:a?",
      ...EXPORT_CODEC_ARGS,
      "-shortest",
      outputPath
    ], (chunk) => {
      duration ??= parseDurationSeconds(chunk);
      const progress = progressFromFfmpegOutput(chunk, duration);
      if (progress !== null && progress > lastProgress) {
        lastProgress = progress;
        res.write(`${JSON.stringify({ type: "progress", progress })}\n`);
      }
    });
    res.write(`${JSON.stringify({
      type: "done",
      progress: 100,
      url: `/api/exported-video?path=${encodeURIComponent(outputPath)}`,
      path: outputPath
    })}\n`);
    res.end();
  } catch (error) {
    res.write(`${JSON.stringify({
      type: "error",
      error: error instanceof Error ? error.message : "FFmpeg export failed"
    })}\n`);
    res.end();
  }
});

if (fsSync.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== "GET") return next();
    if (req.path.startsWith("/api") || req.path.startsWith("/media") || req.path.startsWith("/exports")) {
      return next();
    }
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.listen(port, "127.0.0.1", () => {
  console.log(`Server running at http://127.0.0.1:${port}`);
});
