"use client";

import { useState } from "react";

type Info = {
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader: string | null;
  canMerge: boolean;
};

const QUALITIES = [
  { label: "Best available", value: "" },
  { label: "1080p", value: "1080" },
  { label: "720p", value: "720" },
  { label: "480p", value: "480" },
  { label: "360p", value: "360" },
];

function formatDuration(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("");
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

  const downloadHref = `/api/download?url=${encodeURIComponent(url)}${
    quality ? `&quality=${quality}` : ""
  }`;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">YouTube MP4 Downloader</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Paste a link, pick a quality, download the video as MP4.
        </p>
      </header>

      <form onSubmit={lookup} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 outline-none focus:border-zinc-500 dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-black px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          {loading ? "Looking up…" : "Find video"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      {info && (
        <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          {info.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.thumbnail} alt="" className="aspect-video w-full rounded-lg object-cover" />
          )}
          <div>
            <h2 className="font-medium">{info.title}</h2>
            <p className="text-sm text-zinc-500">
              {[info.uploader, info.duration ? formatDuration(info.duration) : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
            >
              {QUALITIES.map((q) => (
                <option key={q.value} value={q.value} className="text-black">
                  {q.label}
                </option>
              ))}
            </select>
            <a
              href={downloadHref}
              className="rounded-lg bg-black px-4 py-2 text-center font-medium text-white dark:bg-white dark:text-black"
            >
              Download MP4
            </a>
          </div>

          {!info.canMerge && (
            <p className="text-xs text-amber-600">
              ffmpeg isn&apos;t installed on the server, so only pre-merged formats (usually up to
              720p) are available. Install ffmpeg for higher quality.
            </p>
          )}
          <p className="text-xs text-zinc-500">
            The server downloads the video first, so large files may take a while to start.
          </p>
        </section>
      )}
    </main>
  );
}
