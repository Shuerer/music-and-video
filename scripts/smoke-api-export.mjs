import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const mediaDir = path.join(root, "workspace", "media");
await fs.mkdir(mediaDir, { recursive: true });

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegInstaller.path, args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr));
    });
  });
}

await run([
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc=size=320x180:rate=24",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:sample_rate=44100",
  "-t",
  "2",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  path.join(mediaDir, "api-smoke-video.mp4")
]);

await run([
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=white:s=320x180",
  "-frames:v",
  "1",
  "-vf",
  "drawgrid=w=80:h=45:t=2:c=black@0.55",
  path.join(mediaDir, "api-smoke-score.png")
]);

const project = {
  projectName: "api-smoke",
  video: {
    name: "api-smoke-video.mp4",
    path: "api-smoke-video.mp4",
    url: "/media/api-smoke-video.mp4",
    previewPath: "api-smoke-video.mp4",
    previewUrl: "/media/api-smoke-video.mp4",
    posterPath: "",
    posterUrl: ""
  },
  scorePages: [
    {
      id: 1,
      name: "api-smoke-score.png",
      path: "api-smoke-score.png",
      url: "/media/api-smoke-score.png",
      width: 320,
      height: 180
    }
  ],
  exportSettings: {
    scorePosition: "bottom",
    canvasMode: "blur",
    canvasColor: "#f7f2cf"
  },
  measures: [
    { id: 1, page: 1, bbox: [20, 20, 120, 70], startTime: 0 },
    { id: 2, page: 1, bbox: [130, 20, 230, 70], startTime: 1 }
  ]
};

const response = await fetch("http://127.0.0.1:4177/api/export", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(project)
});

if (!response.ok || !response.body) {
  throw new Error(`Export request failed: ${response.status} ${await response.text()}`);
}

const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = "";
let doneEvent = null;
let progressEvents = 0;

while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (event.type === "progress") progressEvents += 1;
    if (event.type === "done") doneEvent = event;
    if (event.type === "error") throw new Error(event.error);
  }
}

if (!doneEvent?.url) throw new Error("No done event received");
console.log(JSON.stringify({ progressEvents, doneUrl: doneEvent.url }, null, 2));
