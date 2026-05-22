import { prisma } from "@/lib/prisma";
import atlasCountryData from "@/lib/atlas-country-data.json";

const ATLAS_GROUP_NAME = "电子地图册";

export type AtlasCountryPreset = {
  code: string;
  name: string;
  aliases: string[];
  position: [number, number];
};

const CORE_ATLAS_COUNTRY_PRESETS: AtlasCountryPreset[] = [
  { code: "CN", name: "中国", aliases: ["中国", "中方", "北京", "上海", "香港", "澳门", "台湾", "中国台湾"], position: [77, 42] },
  { code: "US", name: "美国", aliases: ["美国", "美方", "华盛顿", "纽约", "洛杉矶"], position: [20, 40] },
  { code: "CA", name: "加拿大", aliases: ["加拿大", "渥太华", "多伦多"], position: [18, 26] },
  { code: "MX", name: "墨西哥", aliases: ["墨西哥"], position: [18, 51] },
  { code: "BR", name: "巴西", aliases: ["巴西", "巴西利亚", "里约"], position: [36, 70] },
  { code: "AR", name: "阿根廷", aliases: ["阿根廷"], position: [33, 84] },
  { code: "CL", name: "智利", aliases: ["智利"], position: [29, 83] },
  { code: "PE", name: "秘鲁", aliases: ["秘鲁"], position: [28, 69] },
  { code: "CO", name: "哥伦比亚", aliases: ["哥伦比亚"], position: [28, 63] },
  { code: "VE", name: "委内瑞拉", aliases: ["委内瑞拉"], position: [31, 61] },
  { code: "CU", name: "古巴", aliases: ["古巴"], position: [25, 56] },
  { code: "GB", name: "英国", aliases: ["英国", "伦敦", "英方"], position: [47, 35] },
  { code: "FR", name: "法国", aliases: ["法国", "巴黎", "法方"], position: [49, 40] },
  { code: "DE", name: "德国", aliases: ["德国", "柏林", "德方"], position: [51, 38] },
  { code: "IT", name: "意大利", aliases: ["意大利", "罗马"], position: [52, 45] },
  { code: "ES", name: "西班牙", aliases: ["西班牙"], position: [47, 46] },
  { code: "PT", name: "葡萄牙", aliases: ["葡萄牙"], position: [46, 46] },
  { code: "NL", name: "荷兰", aliases: ["荷兰"], position: [50, 36] },
  { code: "BE", name: "比利时", aliases: ["比利时"], position: [49, 38] },
  { code: "CH", name: "瑞士", aliases: ["瑞士"], position: [50, 41] },
  { code: "AT", name: "奥地利", aliases: ["奥地利"], position: [52, 41] },
  { code: "PL", name: "波兰", aliases: ["波兰"], position: [54, 37] },
  { code: "UA", name: "乌克兰", aliases: ["乌克兰", "基辅"], position: [57, 40] },
  { code: "BY", name: "白俄罗斯", aliases: ["白俄罗斯"], position: [57, 36] },
  { code: "RU", name: "俄罗斯", aliases: ["俄罗斯", "俄国", "莫斯科", "俄方"], position: [68, 27] },
  { code: "SE", name: "瑞典", aliases: ["瑞典"], position: [53, 28] },
  { code: "NO", name: "挪威", aliases: ["挪威"], position: [51, 26] },
  { code: "FI", name: "芬兰", aliases: ["芬兰"], position: [56, 26] },
  { code: "DK", name: "丹麦", aliases: ["丹麦"], position: [51, 33] },
  { code: "GR", name: "希腊", aliases: ["希腊"], position: [54, 48] },
  { code: "TR", name: "土耳其", aliases: ["土耳其", "安卡拉"], position: [58, 47] },
  { code: "JP", name: "日本", aliases: ["日本", "东京", "日方"], position: [86, 43] },
  { code: "KR", name: "韩国", aliases: ["韩国", "首尔", "韩方"], position: [83, 43] },
  { code: "KP", name: "朝鲜", aliases: ["朝鲜", "平壤"], position: [83, 41] },
  { code: "MN", name: "蒙古", aliases: ["蒙古", "乌兰巴托"], position: [76, 37] },
  { code: "IN", name: "印度", aliases: ["印度", "新德里", "印方"], position: [70, 55] },
  { code: "PK", name: "巴基斯坦", aliases: ["巴基斯坦"], position: [67, 52] },
  { code: "BD", name: "孟加拉国", aliases: ["孟加拉", "孟加拉国"], position: [74, 56] },
  { code: "LK", name: "斯里兰卡", aliases: ["斯里兰卡"], position: [71, 64] },
  { code: "NP", name: "尼泊尔", aliases: ["尼泊尔"], position: [71, 52] },
  { code: "MM", name: "缅甸", aliases: ["缅甸"], position: [75, 57] },
  { code: "TH", name: "泰国", aliases: ["泰国", "曼谷"], position: [77, 61] },
  { code: "VN", name: "越南", aliases: ["越南", "河内"], position: [79, 59] },
  { code: "LA", name: "老挝", aliases: ["老挝"], position: [78, 58] },
  { code: "KH", name: "柬埔寨", aliases: ["柬埔寨"], position: [78, 62] },
  { code: "MY", name: "马来西亚", aliases: ["马来西亚", "马来"], position: [79, 68] },
  { code: "SG", name: "新加坡", aliases: ["新加坡"], position: [79, 70] },
  { code: "ID", name: "印度尼西亚", aliases: ["印度尼西亚", "印尼", "雅加达"], position: [82, 72] },
  { code: "PH", name: "菲律宾", aliases: ["菲律宾", "马尼拉"], position: [84, 62] },
  { code: "AU", name: "澳大利亚", aliases: ["澳大利亚", "澳洲", "堪培拉"], position: [84, 84] },
  { code: "NZ", name: "新西兰", aliases: ["新西兰"], position: [94, 89] },
  { code: "IR", name: "伊朗", aliases: ["伊朗", "德黑兰"], position: [62, 51] },
  { code: "IQ", name: "伊拉克", aliases: ["伊拉克"], position: [59, 50] },
  { code: "SA", name: "沙特阿拉伯", aliases: ["沙特", "沙特阿拉伯", "利雅得"], position: [59, 58] },
  { code: "AE", name: "阿联酋", aliases: ["阿联酋", "迪拜", "阿布扎比"], position: [63, 58] },
  { code: "QA", name: "卡塔尔", aliases: ["卡塔尔"], position: [62, 57] },
  { code: "IL", name: "以色列", aliases: ["以色列"], position: [57, 52] },
  { code: "PS", name: "巴勒斯坦", aliases: ["巴勒斯坦"], position: [57, 53] },
  { code: "SY", name: "叙利亚", aliases: ["叙利亚"], position: [58, 49] },
  { code: "YE", name: "也门", aliases: ["也门"], position: [60, 63] },
  { code: "EG", name: "埃及", aliases: ["埃及", "开罗"], position: [55, 55] },
  { code: "ET", name: "埃塞俄比亚", aliases: ["埃塞俄比亚", "亚的斯亚贝巴"], position: [57, 66] },
  { code: "KE", name: "肯尼亚", aliases: ["肯尼亚", "内罗毕"], position: [58, 71] },
  { code: "TZ", name: "坦桑尼亚", aliases: ["坦桑尼亚"], position: [58, 75] },
  { code: "UG", name: "乌干达", aliases: ["乌干达"], position: [56, 70] },
  { code: "RW", name: "卢旺达", aliases: ["卢旺达"], position: [56, 72] },
  { code: "NG", name: "尼日利亚", aliases: ["尼日利亚"], position: [49, 66] },
  { code: "ZA", name: "南非", aliases: ["南非"], position: [54, 86] },
  { code: "CD", name: "刚果（金）", aliases: ["刚果金", "刚果（金）", "刚果民主共和国"], position: [53, 72] },
  { code: "CG", name: "刚果（布）", aliases: ["刚果布", "刚果（布）", "刚果共和国"], position: [51, 71] },
  { code: "ZM", name: "赞比亚", aliases: ["赞比亚"], position: [55, 78] },
  { code: "AO", name: "安哥拉", aliases: ["安哥拉"], position: [51, 77] },
  { code: "SD", name: "苏丹", aliases: ["苏丹"], position: [55, 62] },
  { code: "MA", name: "摩洛哥", aliases: ["摩洛哥"], position: [46, 54] },
  { code: "DZ", name: "阿尔及利亚", aliases: ["阿尔及利亚"], position: [49, 56] },
  { code: "KZ", name: "哈萨克斯坦", aliases: ["哈萨克斯坦", "哈萨克"], position: [64, 39] },
  { code: "UZ", name: "乌兹别克斯坦", aliases: ["乌兹别克斯坦", "乌兹别克"], position: [64, 45] },
  { code: "KG", name: "吉尔吉斯斯坦", aliases: ["吉尔吉斯斯坦", "吉尔吉斯"], position: [67, 45] },
  { code: "TJ", name: "塔吉克斯坦", aliases: ["塔吉克斯坦", "塔吉克"], position: [66, 48] },
  { code: "TM", name: "土库曼斯坦", aliases: ["土库曼斯坦", "土库曼"], position: [62, 47] },
  { code: "AM", name: "亚美尼亚", aliases: ["亚美尼亚"], position: [58, 46] },
  { code: "GE", name: "格鲁吉亚", aliases: ["格鲁吉亚"], position: [58, 45] },
  { code: "AZ", name: "阿塞拜疆", aliases: ["阿塞拜疆"], position: [59, 46] }
];

export const ATLAS_COUNTRY_PRESETS: AtlasCountryPreset[] = mergeAtlasCountryPresets([
  ...(atlasCountryData as AtlasCountryPreset[]),
  ...CORE_ATLAS_COUNTRY_PRESETS
]);

export type AtlasVideoItem = {
  id: string;
  title: string;
  url: string;
  author: string;
  publishedAt: string | null;
  coverUrl: string | null;
  views: number;
  interactions: number;
};

export type AtlasCountryItem = {
  code: string;
  name: string;
  aliases: string[];
  svgElementId: string;
  position: [number, number];
  videos: Array<AtlasVideoItem & { source: string; isPrimary: boolean }>;
};

export async function ensureAtlasCountries() {
  await prisma.$transaction(
    ATLAS_COUNTRY_PRESETS.map((country, index) =>
      prisma.atlasCountry.upsert({
        where: { code: country.code },
        create: {
          code: country.code,
          name: country.name,
          aliases: JSON.stringify(country.aliases),
          svgElementId: `country-${country.code}`,
          positionX: country.position[0],
          positionY: country.position[1],
          sortOrder: index
        },
        update: {
          name: country.name,
          aliases: JSON.stringify(country.aliases),
          svgElementId: `country-${country.code}`,
          positionX: country.position[0],
          positionY: country.position[1],
          sortOrder: index
        }
      })
    )
  );
}

function mergeAtlasCountryPresets(countries: AtlasCountryPreset[]) {
  const byCode = new Map<string, AtlasCountryPreset>();
  for (const country of countries) {
    const existing = byCode.get(country.code);
    if (!existing) {
      byCode.set(country.code, {
        ...country,
        aliases: Array.from(new Set(country.aliases))
      });
      continue;
    }
    byCode.set(country.code, {
      ...existing,
      ...country,
      position: existing.position,
      aliases: Array.from(new Set([...existing.aliases, ...country.aliases]))
    });
  }
  return Array.from(byCode.values());
}

export async function getAtlasData() {
  await ensureAtlasCountries();
  const [group, countries] = await Promise.all([
    prisma.videoGroup.findUnique({ where: { name: ATLAS_GROUP_NAME } }),
    prisma.atlasCountry.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        videos: {
          orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
          include: {
            video: {
              include: {
                snapshots: { orderBy: { recordedAt: "desc" }, take: 1 }
              }
            }
          }
        }
      }
    })
  ]);

  const atlasVideos = group
    ? await prisma.video.findMany({
        where: { groupMemberships: { some: { groupId: group.id } } },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        include: {
          atlasBindings: true,
          snapshots: { orderBy: { recordedAt: "desc" }, take: 1 }
        }
      })
    : [];

  const atlasVideoItems = atlasVideos.map(toAtlasVideoItem);
  const boundVideoIds = new Set(countries.flatMap((country) => country.videos.map((binding) => binding.videoId)));
  const countryItems = countries.map((country) => ({
    code: country.code,
    name: country.name,
    aliases: parseAliases(country.aliases),
    svgElementId: country.svgElementId ?? `country-${country.code}`,
    position: [country.positionX ?? 50, country.positionY ?? 50] as [number, number],
    videos: country.videos.map((binding) => ({
      ...toAtlasVideoItem(binding.video),
      source: binding.source,
      isPrimary: binding.isPrimary
    }))
  }));
  const coveredCountries = countryItems.filter((country) => country.videos.length > 0);

  return {
    atlasGroupExists: Boolean(group),
    atlasGroupName: ATLAS_GROUP_NAME,
    countries: countryItems,
    videos: atlasVideoItems,
    unboundVideos: atlasVideos.filter((video) => !boundVideoIds.has(video.id)).map(toAtlasVideoItem),
    stats: {
      coveredCountryCount: coveredCountries.length,
      boundVideoCount: boundVideoIds.size,
      missingPrimaryCount: coveredCountries.filter((country) => !country.videos.some((video) => video.isPrimary)).length,
      atlasVideoCount: atlasVideos.length
    }
  };
}

export async function autoBindAtlasVideos() {
  await ensureAtlasCountries();
  const group = await prisma.videoGroup.findUnique({ where: { name: ATLAS_GROUP_NAME } });
  if (!group) {
    return { matchedVideoCount: 0, createdBindingCount: 0, skippedVideoCount: 0, message: "还没有“电子地图册”分组。" };
  }

  const [countries, videos] = await Promise.all([
    prisma.atlasCountry.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.video.findMany({
      where: { groupMemberships: { some: { groupId: group.id } } },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }]
    })
  ]);

  let matchedVideoCount = 0;
  let createdBindingCount = 0;
  let skippedVideoCount = 0;

  for (const video of videos) {
    const matchedCodes = matchAtlasCountryCodes([video.title, video.autoTags, video.manualTags].filter(Boolean).join(" "), countries);
    const matchedCountries = countries.filter((country) => matchedCodes.includes(country.code));
    if (!matchedCountries.length) {
      skippedVideoCount += 1;
      continue;
    }
    matchedVideoCount += 1;
    for (const country of matchedCountries) {
      const existing = await prisma.atlasCountryVideo.findUnique({
        where: { countryCode_videoId: { countryCode: country.code, videoId: video.id } }
      });
      if (existing) continue;
      await prisma.atlasCountryVideo.create({
        data: {
          countryCode: country.code,
          videoId: video.id,
          source: "auto",
          confidence: 0.9
        }
      });
      createdBindingCount += 1;
    }
  }

  return { matchedVideoCount, createdBindingCount, skippedVideoCount };
}

export function matchAtlasCountryCodes(
  value: string,
  countries: Array<{ code: string; name: string; aliases: string }>
) {
  const text = normalizeText(value);
  return countries
    .filter((country) => countryAliases(country).some((alias) => text.includes(normalizeText(alias))))
    .map((country) => country.code);
}

export async function setCountryVideos(countryCode: string, videoIds: string[]) {
  await ensureAtlasCountries();
  const normalizedCode = normalizeCountryCode(countryCode);
  const uniqueVideoIds = [...new Set(videoIds.filter(Boolean))];
  await prisma.atlasCountry.findUniqueOrThrow({ where: { code: normalizedCode } });
  const allowedVideoIds = await getAllowedAtlasVideoIds(uniqueVideoIds);
  if (allowedVideoIds.length !== uniqueVideoIds.length) throw new Error("只能绑定“电子地图册”分组内的视频");

  await prisma.$transaction(async (tx) => {
    await tx.atlasCountryVideo.deleteMany({
      where: {
        countryCode: normalizedCode,
        videoId: { notIn: uniqueVideoIds }
      }
    });
    for (const videoId of uniqueVideoIds) {
      await tx.atlasCountryVideo.upsert({
        where: { countryCode_videoId: { countryCode: normalizedCode, videoId } },
        create: { countryCode: normalizedCode, videoId, source: "manual", confidence: 1 },
        update: { source: "manual", confidence: 1 }
      });
    }
  });

  return getAtlasData();
}

export async function setCountryPrimaryVideo(countryCode: string, videoId: string | null) {
  await ensureAtlasCountries();
  const normalizedCode = normalizeCountryCode(countryCode);
  await prisma.atlasCountry.findUniqueOrThrow({ where: { code: normalizedCode } });
  if (videoId) {
    const allowedVideoIds = await getAllowedAtlasVideoIds([videoId]);
    if (!allowedVideoIds.length) throw new Error("只能把“电子地图册”分组内的视频设为主视频");
  }

  await prisma.$transaction(async (tx) => {
    await tx.atlasCountryVideo.updateMany({ where: { countryCode: normalizedCode }, data: { isPrimary: false } });
    if (videoId) {
      await tx.atlasCountryVideo.upsert({
        where: { countryCode_videoId: { countryCode: normalizedCode, videoId } },
        create: { countryCode: normalizedCode, videoId, source: "manual", confidence: 1, isPrimary: true },
        update: { source: "manual", confidence: 1, isPrimary: true }
      });
    }
  });

  return getAtlasData();
}

function toAtlasVideoItem(video: {
  id: string;
  title: string | null;
  url: string;
  author: string | null;
  publishedAt: Date | null;
  coverUrl: string | null;
  snapshots?: Array<{
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    favorites: number | null;
    coins: number | null;
    danmaku: number | null;
  }>;
}): AtlasVideoItem {
  const latest = video.snapshots?.[0];
  return {
    id: video.id,
    title: video.title ?? "未命名视频",
    url: video.url,
    author: video.author ?? "未知作者",
    publishedAt: video.publishedAt?.toISOString() ?? null,
    coverUrl: video.coverUrl,
    views: latest?.views ?? 0,
    interactions:
      (latest?.likes ?? 0) +
      (latest?.comments ?? 0) +
      (latest?.shares ?? 0) +
      (latest?.favorites ?? 0) +
      (latest?.coins ?? 0) +
      (latest?.danmaku ?? 0)
  };
}

function countryAliases(country: { name: string; aliases: string }) {
  return [country.name, ...parseAliases(country.aliases)].filter((alias) => alias.length >= 2);
}

function parseAliases(value: string) {
  try {
    const aliases = JSON.parse(value);
    return Array.isArray(aliases) ? aliases.filter((alias): alias is string => typeof alias === "string") : [];
  } catch {
    return value
      .split(/[,，;；、/｜|\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/\s+/g, "");
}

function normalizeCountryCode(value: string) {
  return value.trim().toUpperCase();
}

async function getAllowedAtlasVideoIds(videoIds: string[]) {
  if (!videoIds.length) return [];
  const group = await prisma.videoGroup.findUnique({ where: { name: ATLAS_GROUP_NAME } });
  if (!group) return [];
  const videos = await prisma.video.findMany({
    where: {
      id: { in: videoIds },
      groupMemberships: { some: { groupId: group.id } }
    },
    select: { id: true }
  });
  return videos.map((video) => video.id);
}
