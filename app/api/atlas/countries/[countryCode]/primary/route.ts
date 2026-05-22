import { NextResponse } from "next/server";
import { setCountryPrimaryVideo } from "@/lib/atlas";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: { countryCode: string } }) {
  try {
    const body = await request.json();
    const videoId = typeof body.videoId === "string" && body.videoId ? body.videoId : null;
    const data = await setCountryPrimaryVideo(params.countryCode, videoId);
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "设置主视频失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
