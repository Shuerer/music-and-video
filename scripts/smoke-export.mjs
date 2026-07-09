import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const mediaDir = path.join(root, "workspace", "media");
const exportDir = path.join(root, "workspace", "exports");
await fs.mkdir(mediaDir, { recursive: true });
await fs.mkdir(exportDir, { recursive: true });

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

const videoPath = path.join(mediaDir, "smoke-video.mp4");
const scorePath = path.join(mediaDir, "smoke-score.png");
const outputPath = path.join(exportDir, "smoke-export.mp4");

await run([
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc=size=640x360:rate=24",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:sample_rate=44100",
  "-t",
  "3",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  videoPath
]);

await run([
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=white:s=640x360",
  "-frames:v",
  "1",
  "-vf",
  "drawgrid=w=160:h=90:t=2:c=black@0.55",
  scorePath
]);

const filter = [
  "[0:v]scale=480:-2,setpts=PTS-STARTPTS[v]",
  "[1:v]scale=480:-2,format=rgba,drawbox=x=20:y=20:w=160:h=70:color=0x36ff7aaa:t=fill:enable='between(t\\,0\\,1.5)',drawbox=x=20:y=20:w=160:h=70:color=0x00ff66ff:t=5:enable='between(t\\,0\\,1.5)',drawbox=x=190:y=20:w=160:h=70:color=0x36ff7aaa:t=fill:enable='between(t\\,1.5\\,999)',drawbox=x=190:y=20:w=160:h=70:color=0x00ff66ff:t=5:enable='between(t\\,1.5\\,999)',setpts=PTS-STARTPTS[s]",
  "[v][s]hstack=inputs=2[outv]"
].join(";");

await run([
  "-y",
  "-i",
  videoPath,
  "-loop",
  "1",
  "-i",
  scorePath,
  "-filter_complex",
  filter,
  "-map",
  "[outv]",
  "-map",
  "0:a?",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-shortest",
  outputPath
]);

const stat = await fs.stat(outputPath);
console.log(JSON.stringify({ outputPath, bytes: stat.size }, null, 2));
