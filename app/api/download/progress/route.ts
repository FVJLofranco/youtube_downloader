import { getJob, removeJob } from "@/lib/jobs";

export async function GET(request: Request) {
  const job = getJob(new URL(request.url).searchParams.get("id"));
  if (!job) return Response.json({ error: "Job not found." }, { status: 404 });
  return Response.json({
    status: job.status,
    percent: Math.round(job.percent * 10) / 10,
    speed: job.speed,
    eta: job.eta,
    title: job.title,
    error: job.error,
  });
}

/** Cancel a running job and clean up its files. */
export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (id) removeJob(id);
  return Response.json({ ok: true });
}
