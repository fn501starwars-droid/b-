import { NextResponse } from "next/server";
import { getVideoDetail } from "@/lib/video-service";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const detail = await getVideoDetail(params.id);
  if (!detail) {
    return NextResponse.json({ error: "视频不存在" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
