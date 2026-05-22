import { BilibiliParser } from "@/lib/platforms/bilibili";
import type { PlatformVideoMetrics } from "@/lib/types";

export async function collectVideoMetrics(url: string): Promise<PlatformVideoMetrics> {
  if (BilibiliParser.detectSpace(url)) {
    throw new Error("这是 B站空间链接，请使用空间导入功能");
  }

  if (BilibiliParser.detect(url)) {
    return BilibiliParser.parse(url);
  }

  throw new Error("当前 MVP 只支持 B站视频链接，请输入 bilibili.com/video/BV... 链接");
}
