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
