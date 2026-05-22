import { NextResponse } from "next/server";
import { assertGroupCanBeDeleted, normalizeGroupPayload } from "@/lib/groups";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const data = normalizeGroupPayload(await request.json());
    const group = await prisma.videoGroup.update({ where: { id: params.id }, data });
    return NextResponse.json({ group });
  } catch (error) {
    const message = error instanceof Error ? error.message : "更新分组失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  try {
    await assertGroupCanBeDeleted(params.id);
    await prisma.videoGroup.delete({ where: { id: params.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "删除分组失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
