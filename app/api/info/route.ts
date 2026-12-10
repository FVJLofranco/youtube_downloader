import youtubeDl from "youtube-dl-exec";
import { baseFlags, estimateSizes, getFfmpeg, parseYouTubeUrl } from "@/lib/ytdlp";


export async function GET(request: Request) {
  const url = parseYouTubeUrl(new URL(request.url).searchParams.get("url"));
  if (!url) {
    return Response.json({ error: "Please enter a valid YouTube URL." }, { status: 400 });
  }

  try {
    const info = (await youtubeDl(url, {
      dumpSingleJson: true,
      ...baseFlags(),
    })) as {
      title: string;
      thumbnail?: string;
      duration?: number;
      uploader?: string;
      formats?: Parameters<typeof estimateSizes>[0];
    };

    return Response.json({
      title: info.title,
      thumbnail: info.thumbnail ?? null,
      duration: info.duration ?? null,
      uploader: info.uploader ?? null,
      sizes: estimateSizes(info.formats ?? [], info.duration ?? null, [720, 480, 360]),
      canMerge: getFfmpeg() !== null,
    });
  } catch (err) {
    console.error(err);
    return Response.json(
      { error: "Couldn't read that video. It may be private, age-restricted, or unavailable." },
      { status: 422 },
    );
  }
}
