import { NextResponse } from "next/server";
import { getDashboardConfig, saveDashboardConfig } from "@/lib/settings";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const current = await getDashboardConfig();
    const config = await saveDashboardConfig({
      ...current,
      ...(Array.isArray(body.customVisuals) ? { customVisuals: body.customVisuals } : {}),
      ...(Array.isArray(body.homepageVisuals) ? { homepageVisuals: body.homepageVisuals } : {}),
      ...(Array.isArray(body.homepageCustomVisualIds) ? { homepageCustomVisualIds: body.homepageCustomVisualIds } : {}),
      ...(Array.isArray(body.homepageVisualOrder) ? { homepageVisualOrder: body.homepageVisualOrder } : {})
    });
    return NextResponse.json({
      customVisuals: config.customVisuals,
      homepageVisuals: config.homepageVisuals,
      homepageCustomVisualIds: config.homepageCustomVisualIds,
      homepageVisualOrder: config.homepageVisualOrder
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "保存自定义图表失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
