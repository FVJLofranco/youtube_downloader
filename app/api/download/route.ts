import { createReadStream } from "node:fs";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import youtubeDl from "youtube-dl-exec";
import { baseFlags, formatFor, parseYouTubeUrl } from "@/lib/ytdlp";

export const maxDuration = 300;

function safeName(title: string) {
  return title.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim().slice(0, 120) || "video";
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const url = parseYouTubeUrl(params.get("url"));
  if (!url) {
    return Response.json({ error: "Please enter a valid YouTube URL." }, { status: 400 });
  }
  const q = Number(params.get("quality"));
  const height = Number.isInteger(q) && q >= 144 && q <= 4320 ? q : null;

  const dir = await mkdtemp(path.join(tmpdir(), "ytdl-"));
  const cleanup = () => rm(dir, { recursive: true, force: true }).catch(() => {});

  try {
    const info = (await youtubeDl(url, {
      dumpSingleJson: true,
      ...baseFlags(),
    })) as { title: string };

    await youtubeDl(url, {
      ...baseFlags(),
      format: formatFor(height),
      mergeOutputFormat: "mp4",
      output: path.join(dir, "video.%(ext)s"),
    });

    const files = await readdir(dir);
    const file =
      files.find((f) => f === "video.mp4") ??
      files.find((f) => /^video\.[^.]+$/.test(f));
    if (!file) throw new Error("No output file produced");

    const filePath = path.join(dir, file);
    const ext = path.extname(file) || ".mp4";
    const { size } = await stat(filePath);
    const filename = `${safeName(info.title)}${ext}`;

    const stream = createReadStream(filePath);
    stream.on("close", cleanup);
    request.signal.addEventListener("abort", () => stream.destroy());

    return new Response(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        "Content-Type": ext === ".mp4" ? "video/mp4" : "application/octet-stream",
        "Content-Length": String(size),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (err) {
    console.error(err);
    await cleanup();
    return Response.json({ error: "Download failed. Try another quality or video." }, { status: 500 });
  }
}
