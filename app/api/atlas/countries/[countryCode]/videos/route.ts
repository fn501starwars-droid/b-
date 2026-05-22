import { NextResponse } from "next/server";
import { setCountryVideos } from "@/lib/atlas";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: { countryCode: string } }) {
  try {
    const body = await request.json();
    const data = await setCountryVideos(params.countryCode, Array.isArray(body.videoIds) ? body.videoIds : []);
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新国家视频失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
