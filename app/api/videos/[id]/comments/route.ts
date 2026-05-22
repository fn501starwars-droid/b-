import { NextResponse } from "next/server";
import { clearVideoCommentAnalysis, getVideoCommentAnalysis } from "@/lib/comment-analysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  pragma: "no-cache",
  expires: "0"
};

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const analysis = await getVideoCommentAnalysis(params.id);
  return NextResponse.json(analysis, { headers: NO_STORE_HEADERS });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    const result = await clearVideoCommentAnalysis(params.id);
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const message = error instanceof Error ? error.message : "清除评论数据失败";
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS });
  }
}
