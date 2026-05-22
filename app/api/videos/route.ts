import { NextResponse } from "next/server";
import { addBilibiliInput, listVideos } from "@/lib/video-service";

export const runtime = "nodejs";

export async function GET() {
  const videos = await listVideos();
  return NextResponse.json({ videos });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { url?: string };
    if (!body.url) {
      return NextResponse.json({ error: "请填写 B站视频链接或空间链接" }, { status: 400 });
    }
    const result = await addBilibiliInput(body.url);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "导入失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
