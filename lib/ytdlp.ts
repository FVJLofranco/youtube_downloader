import { spawnSync } from "node:child_process";
import ffmpegStatic from "ffmpeg-static";

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

/** Returns a normalized YouTube URL, or null if the input isn't one. */
export function parseYouTubeUrl(input: string | null): string | null {
  if (!input) return null;
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!YOUTUBE_HOSTS.has(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

let ffmpegPath: string | null | undefined;

/** Bundled ffmpeg (ffmpeg-static) first, then any ffmpeg on PATH. */
export function getFfmpeg(): string | null {
  if (ffmpegPath === undefined) {
    if (ffmpegStatic) {
      ffmpegPath = ffmpegStatic;
    } else {
      const onPath = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
      ffmpegPath = onPath ? "ffmpeg" : null;
    }
  }
  return ffmpegPath;
}

/** Flags shared by every yt-dlp call. */
export function baseFlags() {
  const ffmpeg = getFfmpeg();
  return {
    noPlaylist: true,
    noWarnings: true,
    // YouTube extraction needs a JS runtime; the one running Next works.
    jsRuntimes: "node" as const,
    ...(ffmpeg && ffmpeg !== "ffmpeg" ? { ffmpegLocation: ffmpeg } : {}),
  };
}

/**
 * Format selector. YouTube mostly serves video and audio separately, so with
 * ffmpeg we merge them; without it we can only grab a pre-merged stream.
 */
export function formatFor(height: number | null): string {
  const h = height ? `[height<=${height}]` : "";
  if (getFfmpeg()) {
    // Prefer H.264 (avc1) so the MP4 plays everywhere, not just AV1-capable players.
    return `bv*${h}[vcodec^=avc1]+ba[ext=m4a]/bv*${h}[ext=mp4]+ba[ext=m4a]/bv*${h}+ba/b${h}`;
  }
  return `b${h}[ext=mp4]/b${h}`;
}

type RawFormat = {
  height?: number | null;
  vcodec?: string | null;
  acodec?: string | null;
  ext?: string;
  abr?: number | null;
  tbr?: number | null;
  filesize?: number | null;
  filesize_approx?: number | null;
};

const sizeOf = (f: RawFormat, duration: number | null) =>
  f.filesize ?? f.filesize_approx ?? (f.tbr && duration ? Math.round((f.tbr * 1000 * duration) / 8) : 0);

/** Estimated download size in bytes for each quality, mirroring formatFor's choices. */
export function estimateSizes(
  formats: RawFormat[],
  duration: number | null,
  heights: readonly number[],
): Record<number, number | null> {
  const has = (c?: string | null) => !!c && c !== "none";
  const video = formats.filter((f) => has(f.vcodec) && !has(f.acodec) && f.height);
  const audio = formats
    .filter((f) => has(f.acodec) && !has(f.vcodec))
    .sort((a, b) => (b.ext === "m4a" ? 1 : 0) - (a.ext === "m4a" ? 1 : 0) || (b.abr ?? 0) - (a.abr ?? 0));
  const audioSize = audio[0] ? sizeOf(audio[0], duration) : 0;

  const out: Record<number, number | null> = {};
  for (const h of heights) {
    const fit = video.filter((f) => (f.height ?? 0) <= h);
    const avc = fit.filter((f) => f.vcodec?.startsWith("avc1"));
    const pool = avc.length ? avc : fit;
    const best = pool.sort((a, b) => (b.height ?? 0) - (a.height ?? 0) || sizeOf(b, duration) - sizeOf(a, duration))[0];
    const v = best ? sizeOf(best, duration) : 0;
    out[h] = v ? v + audioSize : null;
  }
  return out;
}
