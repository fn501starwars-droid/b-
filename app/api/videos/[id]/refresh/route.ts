import { NextResponse } from "next/server";
import { refreshVideo } from "@/lib/video-service";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: { id: string } }) {
  try {
    const analysis = await refreshVideo(params.id);
    return NextResponse.json({ analysis });
  } catch (error) {
    const message = error instanceof Error ? error.message : "刷新失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
