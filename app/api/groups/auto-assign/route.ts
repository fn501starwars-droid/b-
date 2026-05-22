import { NextResponse } from "next/server";
import { autoAssignGroupsByTitle } from "@/lib/groups";

export const runtime = "nodejs";

export async function POST() {
  try {
    const result = await autoAssignGroupsByTitle();
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "自动分组失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
