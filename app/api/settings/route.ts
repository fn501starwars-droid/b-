import { NextResponse } from "next/server";
import { saveDashboardConfig } from "@/lib/settings";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const config = await saveDashboardConfig(body);
    return NextResponse.json({ config });
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存设置失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
