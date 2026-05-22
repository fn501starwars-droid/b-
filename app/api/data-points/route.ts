import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
      : typeof body.id === "string" && body.id
        ? [body.id]
        : [];
    const type = body.type === "follower" || body.type === "videoSnapshot" ? body.type : "";
    if (!ids.length || !type) {
      return NextResponse.json({ error: "缺少要删除的数据点" }, { status: 400 });
    }

    if (type === "follower") {
      await prisma.followerSnapshot.deleteMany({ where: { id: { in: ids } } });
      return NextResponse.json({ ok: true });
    }

    await prisma.videoSnapshot.deleteMany({ where: { id: { in: ids } } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除异常数据失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
