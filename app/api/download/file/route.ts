import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { getJob, removeJob } from "@/lib/jobs";

function safeName(title: string) {
  return title.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").trim().slice(0, 120) || "video";
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const job = getJob(id);
  if (!job || job.status !== "done" || !job.file) {
    return Response.json({ error: "File not ready." }, { status: 404 });
  }

  const filePath = path.join(job.dir, job.file);
  const ext = path.extname(job.file) || ".mp4";
  const { size } = await stat(filePath);
  const filename = `${safeName(job.title ?? "video")}${ext}`;

  const stream = createReadStream(filePath);
  // Delete the temp file once it has been sent (or the client went away).
  stream.on("close", () => removeJob(job.id));
  request.signal.addEventListener("abort", () => stream.destroy());

  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": ext === ".mp4" ? "video/mp4" : "application/octet-stream",
      "Content-Length": String(size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
