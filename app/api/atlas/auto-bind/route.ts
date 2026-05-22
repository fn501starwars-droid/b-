import { NextResponse } from "next/server";
import { autoBindAtlasVideos } from "@/lib/atlas";

export const runtime = "nodejs";

export async function POST() {
  try {
    const result = await autoBindAtlasVideos();
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "自动绑定国家失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
