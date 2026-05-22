import { NextResponse } from "next/server";
import { deleteVideo } from "@/lib/video-service";

export const runtime = "nodejs";

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    const video = await deleteVideo(params.id);
    return NextResponse.json({ video });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
