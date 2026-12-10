import { startJob } from "@/lib/jobs";
import { parseYouTubeUrl } from "@/lib/ytdlp";

const MAX_HEIGHT = 720;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { url?: string; quality?: number | string };
  const url = parseYouTubeUrl(body.url ?? null);
  if (!url) {
    return Response.json({ error: "Please enter a valid YouTube URL." }, { status: 400 });
  }
  const q = Number(body.quality);
  // Capped at 720p: bigger files take much longer and aren't needed here.
  const height = Number.isInteger(q) && q >= 144 ? Math.min(q, MAX_HEIGHT) : MAX_HEIGHT;

  const job = await startJob(url, height);
  return Response.json({ id: job.id });
}
