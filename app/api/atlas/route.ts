import { NextResponse } from "next/server";
import { getAtlasData } from "@/lib/atlas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getAtlasData();
  return NextResponse.json(data);
}
