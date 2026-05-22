import { prisma } from "@/lib/prisma";
import { GROUP_COLORS } from "@/lib/group-colors";

export { GROUP_COLORS };

export const SYSTEM_GROUP_NAMES = {
  atlas: "电子地图册"
} as const;

export type GroupPayload = {
  name?: unknown;
  color?: unknown;
  description?: unknown;
};

export function normalizeGroupPayload(input: GroupPayload) {
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 40) : "";
  if (!name) throw new Error("分组名称不能为空");
  const color = normalizeColor(input.color);
  const description = typeof input.description === "string" && input.description.trim() ? input.description.trim().slice(0, 120) : null;
  return { name, color, description };
}

function normalizeColor(value: unknown) {
  if (typeof value !== "string") return GROUP_COLORS[0];
  const color = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : GROUP_COLORS[0];
}

export async function listGroups() {
  return prisma.videoGroup.findMany({
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { memberships: true } } }
  });
}

export async function assertGroupCanBeDeleted(id: string) {
  const group = await prisma.videoGroup.findUniqueOrThrow({ where: { id } });
  if (group.name === SYSTEM_GROUP_NAMES.atlas) {
    throw new Error("“电子地图册”是系统分组，不能删除。");
  }
}

export async function setVideoGroups(videoId: string, groupIds: string[]) {
  const uniqueGroupIds = [...new Set(groupIds.filter(Boolean))];
  await prisma.video.findUniqueOrThrow({ where: { id: videoId } });
  await prisma.videoGroupMembership.deleteMany({ where: { videoId } });
  if (uniqueGroupIds.length) {
    await prisma.$transaction(
      uniqueGroupIds.map((groupId) =>
        prisma.videoGroupMembership.upsert({
          where: { videoId_groupId: { videoId, groupId } },
          create: { videoId, groupId },
          update: {}
        })
      )
    );
  }
  return prisma.video.findUnique({
    where: { id: videoId },
    include: { groupMemberships: { include: { group: true }, orderBy: { createdAt: "asc" } } }
  });
}

export async function bulkUpdateVideoGroups(videoIds: string[], groupId: string, action: "add" | "remove" | "clear") {
  const uniqueVideoIds = [...new Set(videoIds.filter(Boolean))];
  if (uniqueVideoIds.length === 0) throw new Error("请先选择视频");
  if (action === "clear") {
    await prisma.videoGroupMembership.deleteMany({ where: { videoId: { in: uniqueVideoIds } } });
    return { updatedCount: uniqueVideoIds.length };
  }
  if (!groupId) throw new Error("请选择内容分组");
  await prisma.videoGroup.findUniqueOrThrow({ where: { id: groupId } });
  if (action === "remove") {
    await prisma.videoGroupMembership.deleteMany({ where: { videoId: { in: uniqueVideoIds }, groupId } });
  } else {
    await prisma.$transaction(
      uniqueVideoIds.map((videoId) =>
        prisma.videoGroupMembership.upsert({
          where: { videoId_groupId: { videoId, groupId } },
          create: { videoId, groupId },
          update: {}
        })
      )
    );
  }
  return { updatedCount: uniqueVideoIds.length };
}

export function titleMatchGroupIds(
  title: string,
  groups: Array<{ id: string; name: string; description?: string | null }>
) {
  const normalizedTitle = normalizeText(title);
  return groups
    .filter((group) => groupKeywords(group).some((keyword) => normalizedTitle.includes(normalizeText(keyword))))
    .map((group) => group.id);
}

export async function autoAssignGroupsByTitle() {
  const videos = await prisma.video.findMany({
    select: { id: true, title: true, platformVideoId: true }
  });
  const groupCandidates = buildGeographyGroupCandidates(videos.map((video) => video.title ?? video.platformVideoId));
  const groups = await ensureAutoGroups(groupCandidates);
  let matchedVideoCount = 0;
  let createdMembershipCount = 0;
  const createdGroupCount = groups.filter((group) => group.created).length;

  for (const video of videos) {
    const matchedGroupIds = matchGeographyGroupIds(video.title ?? video.platformVideoId, groups);
    if (matchedGroupIds.length === 0) continue;
    matchedVideoCount += 1;
    for (const groupId of matchedGroupIds) {
      const existing = await prisma.videoGroupMembership.findUnique({
        where: { videoId_groupId: { videoId: video.id, groupId } }
      });
      if (existing) continue;
      await prisma.videoGroupMembership.create({ data: { videoId: video.id, groupId } });
      createdMembershipCount += 1;
    }
  }

  return { matchedVideoCount, createdMembershipCount, createdGroupCount };
}

const GEOGRAPHY_GROUP_KEYWORDS = [
  ["东亚", ["东亚", "中国", "中方", "北京", "上海", "香港", "台湾", "日本", "韩国", "朝鲜", "蒙古"]],
  ["东南亚", ["东南亚", "越南", "印尼", "印度尼西亚", "菲律宾", "泰国", "马来西亚", "新加坡", "缅甸", "老挝", "柬埔寨"]],
  ["南亚", ["南亚", "印度", "巴基斯坦", "孟加拉", "斯里兰卡", "尼泊尔", "不丹", "马尔代夫", "新德里"]],
  ["中亚", ["中亚", "哈萨克", "乌兹别克", "吉尔吉斯", "塔吉克", "土库曼"]],
  ["西亚/中东", ["西亚", "中东", "伊朗", "伊拉克", "以色列", "巴勒斯坦", "沙特", "阿联酋", "卡塔尔", "土耳其", "叙利亚", "也门", "巴以"]],
  ["欧洲", ["欧洲", "欧盟", "英国", "法国", "德国", "意大利", "西班牙", "葡萄牙", "荷兰", "波兰", "乌克兰", "希腊", "瑞典", "芬兰"]],
  ["俄罗斯及欧亚", ["俄罗斯", "俄国", "莫斯科", "白俄罗斯", "高加索", "亚美尼亚", "格鲁吉亚", "阿塞拜疆"]],
  ["非洲", ["非洲", "埃及", "埃塞俄比亚", "肯尼亚", "尼日利亚", "南非", "刚果", "坦桑尼亚", "赞比亚", "安哥拉", "苏丹", "摩洛哥", "阿尔及利亚"]],
  ["北美洲", ["北美", "北美洲", "美国", "美方", "华盛顿", "纽约", "加拿大", "墨西哥"]],
  ["拉美", ["拉美", "拉丁美洲", "南美", "巴西", "阿根廷", "智利", "秘鲁", "哥伦比亚", "委内瑞拉", "古巴"]],
  ["大洋洲", ["大洋洲", "澳大利亚", "澳洲", "新西兰", "巴布亚新几内亚"]],
  ["极地/海洋", ["北极", "南极", "太平洋", "印度洋", "大西洋", "红海", "黑海", "南海", "地中海"]]
] as const;

function buildGeographyGroupCandidates(titles: string[]) {
  const candidates = new Map<string, Set<string>>();
  for (const title of titles) {
    for (const [name, aliases] of GEOGRAPHY_GROUP_KEYWORDS) {
      const normalizedTitle = normalizeText(title);
      const matchedAliases = aliases.filter((alias) => normalizedTitle.includes(normalizeText(alias)));
      if (!matchedAliases.length) continue;
      const existing = candidates.get(name) ?? new Set<string>();
      matchedAliases.forEach((alias) => existing.add(alias));
      candidates.set(name, existing);
    }
  }
  return Array.from(candidates.entries())
    .map(([name, aliases]) => ({ name, aliases: Array.from(aliases) }))
    .slice(0, 24);
}

function matchGeographyGroupIds(
  title: string,
  groups: Array<{ id: string; name: string; description?: string | null }>
) {
  const normalizedTitle = normalizeText(title);
  return groups
    .filter((group) => geographyKeywordsForGroup(group).some((keyword) => normalizedTitle.includes(normalizeText(keyword))))
    .map((group) => group.id);
}

async function ensureAutoGroups(candidates: Array<{ name: string; aliases: string[] }>) {
  const existingGroups = await prisma.videoGroup.findMany();
  const byName = new Map(existingGroups.map((group) => [normalizeText(group.name), group]));
  const groups: Array<{ id: string; name: string; description?: string | null; created: boolean }> = [];

  for (const candidate of candidates) {
    const existingGroup = byName.get(normalizeText(candidate.name));
    if (existingGroup) {
      groups.push({ ...existingGroup, created: false });
      continue;
    }
    const group = await prisma.videoGroup.create({
      data: {
        name: candidate.name,
        color: colorForName(candidate.name),
        description: `自动分组关键词：${candidate.aliases.slice(0, 8).join("、")}`
      }
    });
    byName.set(normalizeText(group.name), group);
    groups.push({ ...group, created: true });
  }

  return groups;
}

function colorForName(name: string) {
  const total = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return GROUP_COLORS[total % GROUP_COLORS.length];
}

function geographyKeywordsForGroup(group: { name: string; description?: string | null }) {
  const preset = GEOGRAPHY_GROUP_KEYWORDS.find(([name]) => normalizeText(name) === normalizeText(group.name));
  if (preset) return Array.from(new Set([...preset[1], ...groupKeywords(group)]));
  return groupKeywords(group);
}

function groupKeywords(group: { name: string; description?: string | null }) {
  return [group.name, ...(group.description ?? "").split(/[,，;；、/｜|\s]+/)]
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length >= 2);
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/\s+/g, "");
}
