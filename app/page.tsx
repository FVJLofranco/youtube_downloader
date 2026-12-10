"use client";

import Image from "next/image";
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
        <h1 className="text-3xl font-semibold tracking-tight">YouTube MP4 Downloader</h1>
        <p className="mt-1 text-sm text-zinc-300">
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
                </option>
              ))}
            </select>
            <a
              href={downloadHref}
              className="rounded-lg bg-white px-4 py-2 text-center font-medium text-black"
            >
              Download MP4
            </a>
          </div>

          {!info.canMerge && (
            <p className="text-xs text-amber-300">
              ffmpeg isn&apos;t installed on the server, so only pre-merged formats (usually up to
              720p) are available. Install ffmpeg for higher quality.
            </p>
          )}
          <p className="text-xs text-zinc-300">
            The server downloads the video first, so large files may take a while to start.
          </p>
        </section>
      )}
    </main>
    </div>
  );
}
