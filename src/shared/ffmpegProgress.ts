export function parseDurationSeconds(output: string): number | null {
  const match = output.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

export function parseTimeSeconds(output: string): number | null {
  const matches = [...output.matchAll(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/g)];
  const match = matches.at(-1);
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

export function progressFromFfmpegOutput(output: string, knownDuration?: number | null): number | null {
  const duration = knownDuration ?? parseDurationSeconds(output);
  if (!duration || duration <= 0) return null;
  const time = parseTimeSeconds(output);
  if (time === null) return null;
  return Math.max(0, Math.min(99, Math.round((time / duration) * 100)));
}
