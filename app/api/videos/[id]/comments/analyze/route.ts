import { NextResponse } from "next/server";
import { normalizeBlockedWords, normalizeCommentLimit, normalizeCommentSortOrder, startCommentAnalysis } from "@/lib/comment-analysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  pragma: "no-cache",
  expires: "0"
};

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = (await request.json().catch(() => ({}))) as { limit?: unknown; sortOrder?: unknown; blockedWords?: unknown };
    const run = await startCommentAnalysis(params.id, {
      limit: normalizeCommentLimit(body.limit),
      sortOrder: normalizeCommentSortOrder(body.sortOrder),
      blockedWords: normalizeBlockedWords(body.blockedWords)
    });
    return NextResponse.json({ run }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const message = error instanceof Error ? error.message : "评论分析启动失败";
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS });
  }
}
