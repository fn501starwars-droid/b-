import { NextResponse } from "next/server";
import { bulkUpdateVideoGroups } from "@/lib/groups";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await bulkUpdateVideoGroups(
      Array.isArray(body.videoIds) ? body.videoIds : [],
      typeof body.groupId === "string" ? body.groupId : "",
      body.action === "remove" || body.action === "clear" ? body.action : "add"
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "批量分组失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
