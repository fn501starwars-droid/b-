import { NextResponse } from "next/server";
import { setVideoGroups } from "@/lib/groups";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = await request.json();
    const video = await setVideoGroups(params.id, Array.isArray(body.groupIds) ? body.groupIds : []);
    return NextResponse.json({ video });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新视频分组失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
