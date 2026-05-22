import { NextResponse } from "next/server";
import { startRefreshAllVideos } from "@/lib/video-service";

export const runtime = "nodejs";

export async function POST() {
  try {
    const job = await startRefreshAllVideos();
    return NextResponse.json({ jobId: job.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
