import crypto from "node:crypto";
import type { PlatformVideoMetrics } from "@/lib/types";

type BilibiliViewResponse = {
  code: number;
  message: string;
  data?: {
    bvid: string;
    aid: number;
    title: string;
    pubdate: number;
    pic: string;
    duration: number;
    owner?: {
      name?: string;
    };
    stat?: {
      view?: number;
      like?: number;
      reply?: number;
      share?: number;
      favorite?: number;
      coin?: number;
      danmaku?: number;
    };
  };
};

type BilibiliSpaceArchiveResponse = {
  code: number;
  message: string;
  data?: {
    list?: {
      vlist?: Array<{
        bvid?: string;
        aid?: number;
        title?: string;
        author?: string;
        mid?: number;
        created?: number;
        pic?: string;
        length?: string;
      }>;
    };
    page?: {
      count?: number;
      pn?: number;
      ps?: number;
    };
  };
};

type BilibiliNavResponse = {
  code: number;
  data?: {
    wbi_img?: {
      img_url?: string;
      sub_url?: string;
    };
  };
};

type BilibiliDynamicSpaceResponse = {
  code: number;
  message?: string;
  data?: {
    has_more?: boolean;
    offset?: string;
    items?: Array<{
      modules?: {
        module_author?: {
          name?: string;
          pub_ts?: number;
        };
        module_dynamic?: {
          major?: {
            type?: string;
            archive?: {
              bvid?: string;
              title?: string;
              cover?: string;
              duration_text?: string;
            };
            ugc_season?: {
              title?: string;
              cover?: string;
              sections?: Array<{
                archives?: Array<{
                  bvid?: string;
                  title?: string;
                  cover?: string;
                  duration_text?: string;
                }>;
              }>;
            };
          };
        };
      };
    }>;
  };
};

type BilibiliRelationStatResponse = {
  code: number;
  message?: string;
  data?: {
    following?: number;
    follower?: number;
  };
};

type BilibiliAccountInfoResponse = {
  code: number;
  message?: string;
  data?: {
    mid?: number;
    name?: string;
    face?: string;
  };
};

type BilibiliCardResponse = {
  code: number;
  message?: string;
  data?: {
    card?: {
      mid?: string;
      name?: string;
      face?: string;
      fans?: number;
    };
  };
};

export type BilibiliSpaceVideo = {
  bvid: string;
  title?: string;
  author?: string;
  publishedAt?: string;
  coverUrl?: string;
  durationSeconds?: number;
};

export type BilibiliFollowerMetrics = {
  platform: "bilibili";
  accountId: string;
  accountUrl: string;
  accountName?: string;
  avatarUrl?: string;
  followers: number;
  collectedAt: string;
  rawData: {
    relation: BilibiliRelationStatResponse;
    account?: BilibiliAccountInfoResponse | BilibiliCardResponse;
  };
};

const BV_PATTERN = /BV[0-9A-Za-z]{10}/;
const AV_PATTERN = /(?:\/video\/|^|[?&])av(\d+)/i;
const SPACE_PATTERN = /space\.bilibili\.com\/(\d+)/i;
const WBI_MIXIN_KEY_TABLE = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12,
  38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
  36, 20, 34, 44, 52
];

let cachedMixinKey: string | null = null;
let configuredCookie = "";

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const BILIBILI_FETCH_TIMEOUT_MS = Number(process.env.BILIBILI_FETCH_TIMEOUT_MS ?? 8000);
const BILIBILI_ACCOUNT_FETCH_TIMEOUT_MS = Number(process.env.BILIBILI_ACCOUNT_FETCH_TIMEOUT_MS ?? 3500);

function randomHex(length: number) {
  return crypto.randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length).toUpperCase();
}

function biliHeaders(referer: string) {
  const now = Math.floor(Date.now() / 1000);
  const buvid3 = `${randomHex(32)}infoc`;
  const fallbackCookie = `buvid3=${buvid3}; b_nut=${now}; CURRENT_FNVAL=4048; buvid_fp=${randomHex(32)};`;
  return {
    "user-agent": process.env.BILIBILI_USER_AGENT ?? BROWSER_USER_AGENT,
    accept: "application/json, text/plain, */*",
    "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
    origin: "https://space.bilibili.com",
    referer,
    cookie: configuredCookie || fallbackCookie
  };
}

function normalizeImageUrl(url?: string) {
  if (!url) return undefined;
  if (url.startsWith("//")) return `https:${url}`;
  if (url.startsWith("http://")) return url.replace("http://", "https://");
  return url;
}

function parseDurationSeconds(value?: string) {
  if (!value) return undefined;
  const parts = value.split(":").map((part) => Number(part));
  if (parts.some((part) => Number.isNaN(part))) return undefined;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

function extractKeyFromUrl(url?: string) {
  if (!url) return "";
  const filename = url.split("/").pop() ?? "";
  return filename.split(".")[0] ?? "";
}

function getMixinKey(imgKey: string, subKey: string) {
  const key = imgKey + subKey;
  return WBI_MIXIN_KEY_TABLE.map((index) => key[index] ?? "")
    .join("")
    .slice(0, 32);
}

function encodeWbiValue(value: string) {
  return value.replace(/[!'()*]/g, "");
}

function isRateLimitedPayload(payload: { code?: number; message?: string }) {
  return payload.code === -412 || payload.message?.includes("请求过于频繁");
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs = BILIBILI_FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`B站接口请求超时：${Math.round(timeoutMs / 1000)} 秒未响应`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export class BilibiliParser {
  static platform = "bilibili" as const;

  static setCookie(cookie?: string) {
    configuredCookie = cookie?.trim() ?? "";
  }

  static detect(url: string) {
    return /bilibili\.com|b23\.tv/.test(url);
  }

  static detectSpace(url: string) {
    return SPACE_PATTERN.test(url);
  }

  static extractSpaceId(url: string) {
    const mid = url.trim().match(SPACE_PATTERN)?.[1];
    if (!mid) throw new Error("未识别到 B站空间 ID，请使用 https://space.bilibili.com/数字ID");
    return mid;
  }

  static extractVideoId(url: string) {
    const normalized = url.trim();
    const bv = normalized.match(BV_PATTERN)?.[0];
    if (bv) return { bvid: bv };

    const av = normalized.match(AV_PATTERN)?.[1];
    if (av) return { aid: av };

    throw new Error("未识别到 B站 BV 或 av 视频 ID");
  }

  static async parse(url: string): Promise<PlatformVideoMetrics> {
    if (!this.detect(url)) {
      throw new Error("当前 MVP 只支持 B站视频链接");
    }

    const id = this.extractVideoId(url);
    const params = new URLSearchParams(id.bvid ? { bvid: id.bvid } : { aid: id.aid ?? "" });
    const endpoint = `https://api.bilibili.com/x/web-interface/view?${params.toString()}`;
    const response = await fetchWithTimeout(endpoint, {
      headers: {
        "user-agent": process.env.BILIBILI_USER_AGENT ?? BROWSER_USER_AGENT,
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        referer: "https://www.bilibili.com",
        ...(configuredCookie ? { cookie: configuredCookie } : {})
      },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`B站接口请求失败：${response.status}`);
    }

    const payload = (await response.json()) as BilibiliViewResponse;
    if (payload.code !== 0 || !payload.data) {
      throw new Error(payload.message || "B站未返回视频数据");
    }

    const data = payload.data;
    return {
      platform: "bilibili",
      videoId: data.bvid || `av${data.aid}`,
      url: `https://www.bilibili.com/video/${data.bvid || `av${data.aid}`}`,
      title: data.title,
      author: data.owner?.name,
      publishedAt: data.pubdate ? new Date(data.pubdate * 1000).toISOString() : undefined,
      durationSeconds: data.duration,
      coverUrl: normalizeImageUrl(data.pic),
      views: data.stat?.view,
      likes: data.stat?.like,
      comments: data.stat?.reply,
      shares: data.stat?.share,
      favorites: data.stat?.favorite,
      coins: data.stat?.coin,
      danmaku: data.stat?.danmaku,
      collectedAt: new Date().toISOString(),
      rawData: payload
    };
  }

  static async getFollowerMetrics(spaceUrl: string): Promise<BilibiliFollowerMetrics> {
    const mid = this.extractSpaceId(spaceUrl);
    const relationEndpoint = `https://api.bilibili.com/x/relation/stat?vmid=${encodeURIComponent(mid)}`;
    const response = await fetchWithTimeout(relationEndpoint, {
      headers: biliHeaders(`https://space.bilibili.com/${mid}`),
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`B站粉丝数请求失败：${response.status}`);
    }

    const payload = (await response.json()) as BilibiliRelationStatResponse;
    if (payload.code !== 0 || typeof payload.data?.follower !== "number") {
      throw new Error(payload.message || "B站未返回粉丝数");
    }

    let accountPayload: BilibiliAccountInfoResponse | BilibiliCardResponse | undefined;
    try {
      accountPayload = await this.getAccountCard(mid);
    } catch {
      try {
        accountPayload = await this.getAccountInfo(mid);
      } catch {
        accountPayload = undefined;
      }
    }
    const account = this.extractAccountProfile(accountPayload);

    return {
      platform: "bilibili",
      accountId: mid,
      accountUrl: `https://space.bilibili.com/${mid}`,
      accountName: account.name,
      avatarUrl: normalizeImageUrl(account.face),
      followers: account.fans ?? payload.data.follower,
      collectedAt: new Date().toISOString(),
      rawData: { relation: payload, account: accountPayload }
    };
  }

  private static extractAccountProfile(payload?: BilibiliAccountInfoResponse | BilibiliCardResponse): { name?: string; face?: string; fans?: number } {
    if (!payload?.data) return {};
    const data = payload.data as { name?: string; face?: string; card?: { name?: string; face?: string; fans?: number } };
    if (data.card) {
      return {
        name: data.card.name,
        face: data.card.face,
        fans: data.card.fans
      };
    }
    return {
      name: data.name,
      face: data.face,
      fans: undefined
    };
  }

  private static async getAccountCard(mid: string) {
    const endpoint = `https://api.bilibili.com/x/web-interface/card?mid=${encodeURIComponent(mid)}`;
    const response = await fetchWithTimeout(
      endpoint,
      {
        headers: biliHeaders(`https://space.bilibili.com/${mid}`),
        cache: "no-store"
      },
      BILIBILI_ACCOUNT_FETCH_TIMEOUT_MS
    );
    if (!response.ok) throw new Error(`B站账号名片请求失败：${response.status}`);
    const payload = (await response.json()) as BilibiliCardResponse;
    if (payload.code !== 0 || !payload.data?.card) throw new Error(payload.message || "B站未返回账号名片");
    return payload;
  }

  private static async getAccountInfo(mid: string) {
    const signedQuery = await this.signWbiParams({
      mid,
      token: "",
      platform: "web",
      web_location: "1550101"
    });
    const endpoint = `https://api.bilibili.com/x/space/wbi/acc/info?${signedQuery}`;
    const response = await fetchWithTimeout(
      endpoint,
      {
        headers: biliHeaders(`https://space.bilibili.com/${mid}`),
        cache: "no-store"
      },
      BILIBILI_ACCOUNT_FETCH_TIMEOUT_MS
    );
    if (!response.ok) throw new Error(`B站账号资料请求失败：${response.status}`);
    const payload = (await response.json()) as BilibiliAccountInfoResponse;
    if (payload.code !== 0 || !payload.data) throw new Error(payload.message || "B站未返回账号资料");
    return payload;
  }

  private static async getMixinKey() {
    if (cachedMixinKey) return cachedMixinKey;
    const response = await fetchWithTimeout("https://api.bilibili.com/x/web-interface/nav", {
      headers: biliHeaders("https://www.bilibili.com"),
      cache: "no-store"
    });
    if (!response.ok) throw new Error(`B站 WBI key 请求失败：${response.status}`);
    const payload = (await response.json()) as BilibiliNavResponse;
    const imgKey = extractKeyFromUrl(payload.data?.wbi_img?.img_url);
    const subKey = extractKeyFromUrl(payload.data?.wbi_img?.sub_url);
    if (!imgKey || !subKey) throw new Error("B站未返回 WBI key");
    cachedMixinKey = getMixinKey(imgKey, subKey);
    return cachedMixinKey;
  }

  private static async signWbiParams(params: Record<string, string>) {
    const mixinKey = await this.getMixinKey();
    const signedParams: Record<string, string> = {
      ...params,
      wts: `${Math.floor(Date.now() / 1000)}`
    };
    const query = Object.keys(signedParams)
      .sort()
      .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(encodeWbiValue(signedParams[key]))}`)
      .join("&");
    const wRid = crypto.createHash("md5").update(query + mixinKey).digest("hex");
    return `${query}&w_rid=${wRid}`;
  }

  private static async fetchSpaceArchivePage(mid: string, page: number, pageSize: number) {
    const baseParams = {
      mid,
      ps: `${pageSize}`,
      tid: "0",
      pn: `${page}`,
      keyword: "",
      order: "pubdate",
      platform: "web",
      web_location: "1550101"
    };
    const headers = biliHeaders(`https://space.bilibili.com/${mid}/video`);

    try {
      const signedQuery = await this.signWbiParams(baseParams);
      const signedEndpoint = `https://api.bilibili.com/x/space/wbi/arc/search?${signedQuery}`;
      const signedResponse = await fetchWithTimeout(signedEndpoint, {
        headers,
        cache: "no-store"
      });
      if (signedResponse.ok) {
        const payload = (await signedResponse.json()) as BilibiliSpaceArchiveResponse;
        if (payload.code === 0 && payload.data) return payload;
        if (isRateLimitedPayload(payload)) return payload;
      }
    } catch {
      // Fall back to the legacy endpoint below when WBI key/signing is unavailable.
    }

    const legacyParams = new URLSearchParams({
      mid,
      ps: `${pageSize}`,
      tid: "0",
      pn: `${page}`,
      keyword: "",
      order: "pubdate"
    });
    const legacyEndpoint = `https://api.bilibili.com/x/space/arc/search?${legacyParams.toString()}`;
    const legacyResponse = await fetchWithTimeout(legacyEndpoint, {
      headers,
      cache: "no-store"
    });
    if (!legacyResponse.ok) {
      throw new Error(`B站空间视频列表请求失败：${legacyResponse.status}`);
    }
    return (await legacyResponse.json()) as BilibiliSpaceArchiveResponse;
  }

  private static async fetchDynamicSpacePage(mid: string, offset?: string) {
    const params = new URLSearchParams({ host_mid: mid, timezone_offset: "-480", features: "itemOpusStyle" });
    if (offset) params.set("offset", offset);
    const endpoint = `https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space?${params.toString()}`;
    const response = await fetchWithTimeout(endpoint, {
      headers: biliHeaders(`https://space.bilibili.com/${mid}/dynamic`),
      cache: "no-store"
    });
    if (!response.ok) {
      throw new Error(`B站动态视频列表请求失败：${response.status}`);
    }
    return (await response.json()) as BilibiliDynamicSpaceResponse;
  }

  static async listLatestSpaceVideoFromHtml(spaceUrl: string): Promise<{
    platform: "bilibili";
    accountId: string;
    accountUrl: string;
    videos: BilibiliSpaceVideo[];
  }> {
    const mid = this.extractSpaceId(spaceUrl);
    const endpoint = `https://space.bilibili.com/${mid}/video`;
    const response = await fetchWithTimeout(
      endpoint,
      {
        headers: {
          ...biliHeaders(endpoint),
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        },
        cache: "no-store"
      },
      5000
    );
    if (!response.ok) {
      throw new Error(`B站空间网页请求失败：${response.status}`);
    }
    const html = await response.text();
    const bvid = html.match(BV_PATTERN)?.[0];
    if (!bvid) {
      throw new Error("空间网页里没有识别到最新视频 BV");
    }
    return {
      platform: "bilibili" as const,
      accountId: mid,
      accountUrl: `https://space.bilibili.com/${mid}`,
      videos: [{ bvid }]
    };
  }

  static async listSpaceVideoUrls(
    spaceUrl: string,
    options: {
      maxPages?: number;
      rateLimitRetries?: number;
      rateLimitDelayMs?: number;
      pageDelayMs?: number;
      onProgress?: (message: string) => Promise<void> | void;
    } = {}
  ) {
    const mid = this.extractSpaceId(spaceUrl);
    const maxPages = Math.max(options.maxPages ?? 300, 1);
    const rateLimitRetries = Math.max(options.rateLimitRetries ?? 20, 0);
    const rateLimitDelayMs = Math.max(options.rateLimitDelayMs ?? 60000, 1000);
    const pageDelayMs = Math.max(options.pageDelayMs ?? 1200, 0);
    const seen = new Set<string>();
    const videos: BilibiliSpaceVideo[] = [];
    let offset: string | undefined;

    for (let page = 1; page <= maxPages; page += 1) {
      let payload = await this.fetchDynamicSpacePage(mid, offset);
      let retry = 0;
      while (isRateLimitedPayload(payload) && retry < rateLimitRetries) {
        retry += 1;
        await options.onProgress?.(`动态流也被限流，等待 ${Math.round(rateLimitDelayMs / 1000)} 秒后重试第 ${retry}/${rateLimitRetries} 次...`);
        await wait(rateLimitDelayMs);
        payload = await this.fetchDynamicSpacePage(mid, offset);
      }

      if (payload.code !== 0 || !payload.data) {
        throw new Error(payload.message || "B站未返回动态视频列表");
      }

      const items = payload.data.items ?? [];
      for (const item of items) {
        const author = item.modules?.module_author?.name;
        const publishedAt = item.modules?.module_author?.pub_ts ? new Date(item.modules.module_author.pub_ts * 1000).toISOString() : undefined;
        const major = item.modules?.module_dynamic?.major;
        const archives = [
          ...(major?.archive ? [major.archive] : []),
          ...(major?.ugc_season?.sections?.flatMap((section) => section.archives ?? []) ?? [])
        ];

        for (const archive of archives) {
          if (!archive.bvid || seen.has(archive.bvid)) continue;
          seen.add(archive.bvid);
          videos.push({
            bvid: archive.bvid,
            title: archive.title ?? major?.ugc_season?.title,
            author,
            publishedAt,
            coverUrl: normalizeImageUrl(archive.cover ?? major?.ugc_season?.cover),
            durationSeconds: parseDurationSeconds(archive.duration_text)
          });
        }
      }

      await options.onProgress?.(`已从动态流读取第 ${page} 页，目前获得 ${videos.length} 个视频网址。`);
      if (!payload.data.has_more || !payload.data.offset || payload.data.offset === offset) break;
      offset = payload.data.offset;
      if (pageDelayMs > 0) {
        await options.onProgress?.(`动态流本页扫描完成，等待 ${Math.round(pageDelayMs / 1000)} 秒后继续读取下一页...`);
        await wait(pageDelayMs);
      }
    }

    return {
      platform: "bilibili" as const,
      accountId: mid,
      accountUrl: `https://space.bilibili.com/${mid}`,
      videos
    };
  }

  static async listSpaceVideos(
    spaceUrl: string,
    options: {
      maxPages?: number;
      pageSize?: number;
      rateLimitRetries?: number;
      rateLimitDelayMs?: number;
      pageDelayMs?: number;
      onProgress?: (message: string) => Promise<void> | void;
    } = {}
  ) {
    const mid = this.extractSpaceId(spaceUrl);
    const pageSize = Math.min(Math.max(options.pageSize ?? 30, 1), 50);
    const maxPages = Math.max(options.maxPages ?? 100, 1);
    const rateLimitRetries = Math.max(options.rateLimitRetries ?? 20, 0);
    const rateLimitDelayMs = Math.max(options.rateLimitDelayMs ?? 60000, 1000);
    const pageDelayMs = Math.max(options.pageDelayMs ?? 0, 0);
    const videos: BilibiliSpaceVideo[] = [];
    let total = Infinity;

    for (let page = 1; page <= maxPages && videos.length < total; page += 1) {
      let payload = await this.fetchSpaceArchivePage(mid, page, pageSize);
      let retry = 0;
      while (isRateLimitedPayload(payload) && retry < rateLimitRetries) {
        retry += 1;
        await options.onProgress?.(`B站提示请求过于频繁，等待 ${Math.round(rateLimitDelayMs / 1000)} 秒后重试第 ${retry}/${rateLimitRetries} 次...`);
        await wait(rateLimitDelayMs);
        payload = await this.fetchSpaceArchivePage(mid, page, pageSize);
      }

      if (payload.code !== 0 || !payload.data) {
        throw new Error(payload.message || "B站未返回空间视频列表");
      }

      total = payload.data.page?.count ?? videos.length;
      const pageVideos = payload.data.list?.vlist ?? [];
      if (pageVideos.length === 0) break;
      await options.onProgress?.(`已读取第 ${page} 页投稿列表，目前发现 ${videos.length + pageVideos.length}/${total === Infinity ? "未知" : total} 条。`);

      for (const item of pageVideos) {
        const bvid = item.bvid;
        if (!bvid) continue;
        videos.push({
          bvid,
          title: item.title,
          author: item.author,
          publishedAt: item.created ? new Date(item.created * 1000).toISOString() : undefined,
          coverUrl: normalizeImageUrl(item.pic),
          durationSeconds: parseDurationSeconds(item.length)
        });
      }

      if (pageDelayMs > 0 && page < maxPages && videos.length < total) {
        await options.onProgress?.(`已读取 ${pageVideos.length} 条，本次累计 ${videos.length} 条；等待 ${Math.round(pageDelayMs / 1000)} 秒后继续扫描下一批...`);
        await wait(pageDelayMs);
      }
    }

    return {
      platform: "bilibili" as const,
      accountId: mid,
      accountUrl: `https://space.bilibili.com/${mid}`,
      videos
    };
  }
}
