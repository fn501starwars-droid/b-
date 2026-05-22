import { NextResponse } from "next/server";
import { collectFollowerSnapshot, getFollowerMonitorData } from "@/lib/follower-service";

export const runtime = "nodejs";

export async function GET() {
  const data = await getFollowerMonitorData();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const accountUrl = typeof body.accountUrl === "string" ? body.accountUrl : "";
    const snapshot = await collectFollowerSnapshot(accountUrl);
    const data = await getFollowerMonitorData();
    return NextResponse.json({ snapshot, ...data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "刷新粉丝数失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
