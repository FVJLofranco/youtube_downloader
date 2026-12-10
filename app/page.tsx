"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type Info = {
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader: string | null;
  sizes: Record<string, number | null>;
  canMerge: boolean;
};

const QUALITIES = [
  { label: "720p (best)", value: "720" },
  { label: "480p", value: "480" },
  { label: "360p", value: "360" },
];

type Progress = {
  status: "starting" | "downloading" | "merging" | "done" | "error";
  percent: number;
  speed: number | null;
  eta: number | null;
  error: string | null;
};

function formatSize(bytes: number) {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
}

function formatSpeed(bps: number) {
  return `${(bps / 1024 / 1024).toFixed(1)} MB/s`;
}

function formatEta(s: number) {
  const m = Math.floor(s / 60);
  return m ? `${m}m ${s % 60}s left` : `${s}s left`;
}

function formatDuration(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("720");
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const jobId = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const busy = progress !== null && progress.status !== "done" && progress.status !== "error";

  // Stop polling if the page unmounts.
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function poll(id: string) {
    timer.current = setTimeout(async () => {
      if (jobId.current !== id) return;
      try {
        const res = await fetch(`/api/download/progress?id=${id}`);
        if (!res.ok) throw new Error("Lost track of the download.");
        const p: Progress = await res.json();
        setProgress(p);
        if (p.status === "done") {
          jobId.current = null;
          const a = document.createElement("a");
          a.href = `/api/download/file?id=${id}`;
          a.click();
          return;
        }
        if (p.status === "error") {
          jobId.current = null;
          setError(p.error ?? "Download failed.");
          return;
        }
      } catch (err) {
        jobId.current = null;
        setProgress(null);
        setError(err instanceof Error ? err.message : "Something went wrong.");
        return;
      }
      poll(id);
    }, 700);
  }

  async function startDownload() {
    setError(null);
    setProgress({ status: "starting", percent: 0, speed: null, eta: null, error: null });
    try {
      const res = await fetch("/api/download/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, quality }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      jobId.current = data.id;
      poll(data.id);
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  function cancel() {
    const id = jobId.current;
    jobId.current = null;
    if (timer.current) clearTimeout(timer.current);
    setProgress(null);
    if (id) fetch(`/api/download/progress?id=${id}`, { method: "DELETE" });
  }

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/info?url=${encodeURIComponent(url)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-8 px-4 py-8 md:flex-row md:gap-12 md:py-12">
      <Image
        src="/bg.jpeg"
        alt="Graduate holding a &ldquo;Free Download&rdquo; newspaper"
        width={1365}
        height={2048}
        priority
        className="h-auto w-48 shrink-0 rounded-2xl border border-white/15 object-contain shadow-2xl sm:w-64 md:w-80"
      />
    <main className="flex w-full max-w-xl flex-1 flex-col justify-center gap-6 rounded-2xl border border-white/15 bg-black/55 p-6 text-white shadow-2xl backdrop-blur-md sm:p-8">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">YouTube MP4 Downloader Ni Nicole mha love</h1>
        <p className="mt-1 text-sm text-zinc-300">
          Paste mo dito tokayo
        </p>
      </header>

      <form onSubmit={lookup} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          className="min-w-0 flex-1 rounded-lg border border-white/25 bg-black/40 px-3 py-2 text-white outline-none placeholder:text-zinc-400 focus:border-white/60"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-white px-4 py-2 font-medium text-black disabled:opacity-50"
        >
          {loading ? "Looking up…" : "Find video"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg bg-red-950/80 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      )}

      {info && (
        <section className="flex flex-col gap-4 rounded-xl border border-white/15 bg-black/30 p-4">
          {info.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.thumbnail} alt="" className="aspect-video w-full rounded-lg object-cover" />
          )}
          <div>
            <h2 className="font-medium">{info.title}</h2>
            <p className="text-sm text-zinc-300">
              {[info.uploader, info.duration ? formatDuration(info.duration) : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className="rounded-lg border border-white/25 bg-black/40 px-3 py-2 text-white"
            >
              {QUALITIES.map((q) => (
                <option key={q.value} value={q.value} className="text-black">
                  {q.label}
                  {info.sizes?.[q.value] ? ` — ~${formatSize(info.sizes[q.value]!)}` : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={startDownload}
              disabled={busy}
              className="rounded-lg bg-white px-4 py-2 text-center font-medium text-black disabled:opacity-50"
            >
              {busy ? "Downloading…" : "Download MP4"}
            </button>
          </div>

          {progress && progress.status !== "error" && (
            <div className="flex flex-col gap-2" aria-live="polite">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.percent)}
                className="h-3 w-full overflow-hidden rounded-full bg-white/20"
              >
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-500"
                  style={{ width: `${progress.status === "starting" ? 3 : progress.percent}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-xs text-zinc-300">
                <span>
                  {progress.status === "starting" && "Preparing…"}
                  {progress.status === "downloading" &&
                    [
                      `${progress.percent.toFixed(1)}%`,
                      progress.speed ? formatSpeed(progress.speed) : null,
                      progress.eta != null ? formatEta(progress.eta) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  {progress.status === "merging" && "Merging video and audio…"}
                  {progress.status === "done" && "Done! Your download should start."}
                </span>
                {busy && (
                  <button type="button" onClick={cancel} className="underline hover:text-white">
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )}

          {!info.canMerge && (
            <p className="text-xs text-amber-300">
              ffmpeg isn&apos;t installed on the server, so only pre-merged formats (usually up to
              720p) are available. Install ffmpeg for higher quality.
            </p>
          )}
          <p className="text-xs text-zinc-300">
chill ka muna matagal pa to boss...          </p>
        </section>
      )}
    </main>
    </div>
  );
}
