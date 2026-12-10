import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import youtubeDl from "youtube-dl-exec";
import { baseFlags, formatFor } from "./ytdlp";

export type JobStatus = "starting" | "downloading" | "merging" | "done" | "error";

export type Job = {
  id: string;
  status: JobStatus;
  percent: number;
  speed: number | null; // bytes/sec
  eta: number | null; // seconds
  title: string | null;
  error: string | null;
  dir: string;
  file: string | null;
  createdAt: number;
  proc: ChildProcess | null;
};

// Survive hot reloads in dev by keeping the map on globalThis.
const g = globalThis as unknown as { __ytJobs?: Map<string, Job> };
const jobs = (g.__ytJobs ??= new Map<string, Job>());

// youtube-dl-exec exposes these at runtime but its typings omit them.
const ytLib = youtubeDl as unknown as {
  args: (flags: object) => string[];
  constants: { YOUTUBE_DL_PATH: string };
};

const MAX_AGE_MS = 60 * 60 * 1000;

export function getJob(id: string | null): Job | undefined {
  return id ? jobs.get(id) : undefined;
}

export function removeJob(id: string) {
  const job = jobs.get(id);
  if (!job) return;
  job.proc?.kill();
  jobs.delete(id);
  rm(job.dir, { recursive: true, force: true }).catch(() => {});
}

function purgeOld() {
  const now = Date.now();
  for (const job of jobs.values()) {
    if (now - job.createdAt > MAX_AGE_MS) removeJob(job.id);
  }
}

const num = (v: string | undefined) => {
  const n = Number(v);
  return v && v !== "NA" && Number.isFinite(n) ? n : null;
};

type Fmt = { format_id: string; filesize?: number | null; filesize_approx?: number | null };

export async function startJob(url: string, height: number): Promise<Job> {
  purgeOld();
  const dir = await mkdtemp(path.join(tmpdir(), "ytdl-"));
  const job: Job = {
    id: randomUUID(),
    status: "starting",
    percent: 0,
    speed: null,
    eta: null,
    title: null,
    error: null,
    dir,
    file: null,
    createdAt: Date.now(),
    proc: null,
  };
  jobs.set(job.id, job);
  run(job, url, height).catch((err) => fail(job, err));
  return job;
}

function fail(job: Job, err: unknown) {
  console.error(err);
  job.status = "error";
  job.error = "Download failed. Try another quality or video.";
}

async function run(job: Job, url: string, height: number) {
  const format = formatFor(height);

  // Look up the title and the sizes of the streams we'll fetch (for % done).
  const info = (await youtubeDl(url, {
    ...baseFlags(),
    dumpSingleJson: true,
    format,
  })) as { title: string; requested_formats?: Fmt[]; filesize?: number; filesize_approx?: number };
  job.title = info.title;

  const parts: Fmt[] = info.requested_formats ?? [
    { format_id: "single", filesize: info.filesize, filesize_approx: info.filesize_approx },
  ];
  const sizes = parts.map((p) => p.filesize ?? p.filesize_approx ?? 0);
  const knownTotal = sizes.every((s) => s > 0) ? sizes.reduce((a, b) => a + b, 0) : 0;

  const flags = {
    ...baseFlags(),
    format,
    mergeOutputFormat: "mp4",
    // Speed: parallel fragments and chunked requests avoid YouTube throttling.
    concurrentFragments: 8,
    httpChunkSize: "10M",
    newline: true,
    progress: true,
    progressTemplate:
      "download:PRG|%(info.format_id)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s",
    output: path.join(job.dir, "video.%(ext)s"),
  };
  const args = [...ytLib.args(flags), "--", url];
  const proc = spawn(ytLib.constants.YOUTUBE_DL_PATH, args, { stdio: ["ignore", "pipe", "pipe"] });
  job.proc = proc;
  job.status = "downloading";

  const done = new Map<string, number>(); // format_id -> bytes downloaded
  const stages = new Set<string>();
  let buf = "";

  proc.stdout.on("data", (chunk: Buffer) => {
    buf += chunk.toString();
    const lines = buf.split(/\r?\n/);
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("PRG|")) {
        const [, id, downloaded, total, estimate, speed, eta] = line.split("|");
        const bytes = num(downloaded) ?? 0;
        done.set(id, bytes);
        stages.add(id);
        let pct: number;
        if (knownTotal) {
          pct = ([...done.values()].reduce((a, b) => a + b, 0) / knownTotal) * 100;
        } else {
          const t = num(total) ?? num(estimate);
          const frac = t ? bytes / t : 0;
          pct = ((stages.size - 1 + frac) / parts.length) * 100;
        }
        job.percent = Math.min(99, Math.max(job.percent, pct));
        job.speed = num(speed);
        job.eta = num(eta);
      } else if (line.startsWith("[Merger]") || line.startsWith("[VideoRemuxer]")) {
        job.status = "merging";
        job.percent = 99;
        job.speed = null;
        job.eta = null;
      }
    }
  });
  proc.stderr.on("data", (d: Buffer) => console.error("[yt-dlp]", d.toString().trim()));

  await new Promise<void>((resolve, reject) => {
    proc.on("error", reject);
    proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`yt-dlp exited ${code}`))));
  });

  const files = await readdir(job.dir);
  const file = files.find((f) => f === "video.mp4") ?? files.find((f) => /^video\.[^.]+$/.test(f));
  if (!file) throw new Error("No output file produced");
  job.file = file;
  job.percent = 100;
  job.status = "done";
  job.proc = null;
}
