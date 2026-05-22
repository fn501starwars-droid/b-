import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { resolveCommentArtifactPath } from "@/lib/comment-analysis";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string; path: string[] } }) {
  const [runId, ...segments] = params.path ?? [];
  if (!runId || segments.length === 0) {
    return NextResponse.json({ error: "产物路径不完整" }, { status: 400 });
  }

  const run = await prisma.commentAnalysisRun.findUnique({
    where: { id: runId },
    select: { videoId: true, artifactDir: true }
  });
  if (!run || run.videoId !== params.id || !run.artifactDir) {
    return NextResponse.json({ error: "产物不存在" }, { status: 404 });
  }

  const filePath = resolveCommentArtifactPath(run.artifactDir, segments);
  if (!filePath || !existsSync(filePath)) {
    return NextResponse.json({ error: "产物不存在" }, { status: 404 });
  }

  const content = await readFile(filePath);
  return new NextResponse(content, {
    headers: {
      "content-type": contentType(filePath),
      "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      pragma: "no-cache",
      expires: "0"
    }
  });
}

function contentType(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".json" || ext === ".geojson") return "application/json; charset=utf-8";
  if (ext === ".csv") return "text/csv; charset=utf-8";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  return "application/octet-stream";
}
