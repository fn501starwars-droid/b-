import { NextResponse } from "next/server";
import { listGroups, normalizeGroupPayload } from "@/lib/groups";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const groups = await listGroups();
  return NextResponse.json({ groups });
}

export async function POST(request: Request) {
  try {
    const data = normalizeGroupPayload(await request.json());
    const group = await prisma.videoGroup.create({ data });
    return NextResponse.json({ group });
  } catch (error) {
    const message = error instanceof Error ? error.message : "创建分组失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
