import { NextResponse } from "next/server";
import { buildVideoCommentsCsv } from "@/lib/comment-analysis";
import { getVideoDetail } from "@/lib/video-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const detail = await getVideoDetail(params.id);
  if (!detail) {
    return NextResponse.json({ error: "视频不存在" }, { status: 404 });
  }

  const csv = await buildVideoCommentsCsv(params.id);
  const filename = encodeURIComponent(`${detail.video.title ?? detail.video.platformVideoId}-评论.csv`);
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename*=UTF-8''${filename}`,
      "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      pragma: "no-cache",
      expires: "0"
    }
  });
}
