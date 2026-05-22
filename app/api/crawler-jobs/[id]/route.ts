import { NextResponse } from "next/server";
import { getCrawlerJob } from "@/lib/video-service";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const job = await getCrawlerJob(params.id);
  if (!job) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }
  return NextResponse.json({ job });
}
