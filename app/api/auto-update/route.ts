import { NextResponse } from "next/server";
import { getAutoUpdateDashboardData, runAutoUpdateCycle } from "@/lib/auto-update-service";

export const runtime = "nodejs";

export async function GET() {
  const data = await getAutoUpdateDashboardData();
  return NextResponse.json(data);
}

export async function POST() {
  try {
    const result = await runAutoUpdateCycle("manual");
    const data = await getAutoUpdateDashboardData();
    return NextResponse.json({ result, ...data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "启动自动更新失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
