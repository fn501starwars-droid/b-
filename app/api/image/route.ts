import { NextResponse } from "next/server";

export const runtime = "nodejs";

const IMAGE_FETCH_TIMEOUT_MS = Number(process.env.IMAGE_FETCH_TIMEOUT_MS ?? 5000);

function isAllowedImageHost(hostname: string) {
  return hostname === "hdslb.com" || hostname.endsWith(".hdslb.com") || hostname === "biliimg.com" || hostname.endsWith(".biliimg.com");
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const rawUrl = requestUrl.searchParams.get("url");

  if (!rawUrl) {
    return NextResponse.json({ error: "缺少图片地址" }, { status: 400 });
  }

  let imageUrl: URL;
  try {
    const normalizedUrl = rawUrl.startsWith("//") ? `https:${rawUrl}` : rawUrl.replace(/^http:\/\//, "https://");
    imageUrl = new URL(normalizedUrl);
  } catch {
    return NextResponse.json({ error: "图片地址无效" }, { status: 400 });
  }

  if (imageUrl.protocol !== "https:" || !isAllowedImageHost(imageUrl.hostname)) {
    return NextResponse.json({ error: "不支持的图片来源" }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
  let response: Response;

  try {
    response = await fetch(imageUrl.toString(), {
      headers: {
        "user-agent":
          process.env.BILIBILI_USER_AGENT ??
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        referer: "https://www.bilibili.com/",
        origin: "https://www.bilibili.com"
      },
      cache: "force-cache",
      next: { revalidate: 60 * 60 * 24 },
      signal: controller.signal
    });
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError" ? "图片加载超时" : "图片加载失败";
    return NextResponse.json({ error: message }, { status: 504 });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    return NextResponse.json({ error: `图片加载失败：${response.status}` }, { status: response.status });
  }

  const contentType = response.headers.get("content-type") ?? "image/jpeg";
  const body = await response.arrayBuffer();

  return new Response(body, {
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=86400, stale-while-revalidate=604800"
    }
  });
}
