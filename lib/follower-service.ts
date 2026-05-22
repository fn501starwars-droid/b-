import { BilibiliParser } from "@/lib/platforms/bilibili";
import { prisma } from "@/lib/prisma";
import { getBilibiliCookie, getDashboardConfig, saveDashboardConfig } from "@/lib/settings";

export async function getFollowerMonitorData() {
  const config = await getDashboardConfig();
  const accountUrl = config.followerMonitorSpaceUrl?.trim() ?? "";
  const accountId = accountUrl ? safeSpaceId(accountUrl) : "";
  const historySince = new Date(Date.now() - 48 * 3600000);
  const recentSnapshots = accountId
    ? await prisma.followerSnapshot.findMany({
        where: { platform: "bilibili", accountId },
        orderBy: { recordedAt: "desc" },
        take: 240
      })
    : [];
  const historySnapshots = accountId
    ? await prisma.followerSnapshot.findMany({
        where: { platform: "bilibili", accountId, recordedAt: { gte: historySince } },
        orderBy: { recordedAt: "asc" }
      })
    : [];
  const fallbackAccount = accountId
    ? await prisma.platformAccount.findFirst({
        where: {
          platform: "bilibili",
          OR: [{ accountId }, { accountUrl }]
        }
      })
    : null;
  const latest = recentSnapshots[0] ?? null;
  const previous = latest ? findFollowerComparisonSnapshot(latest, recentSnapshots) : null;
  const fallbackAuthor = accountId ? await getMostCommonBilibiliAuthor() : null;
  const fallbackAccountName = pickAccountName(latest?.accountName, fallbackAccount?.accountName, fallbackAuthor);
  const fallbackAvatarUrl = latest?.avatarUrl ?? recentSnapshots.find((snapshot) => snapshot.avatarUrl)?.avatarUrl ?? null;

  return {
    accountUrl,
    latest: latest
      ? {
          ...latest,
          accountName: fallbackAccountName,
          avatarUrl: fallbackAvatarUrl
        }
      : fallbackAccount
        ? {
            id: "",
            platform: "bilibili",
            accountId: fallbackAccount.accountId ?? accountId,
            accountUrl: fallbackAccount.accountUrl,
            accountName: fallbackAccountName ?? fallbackAccount.accountName,
            avatarUrl: null,
            followers: 0,
            recordedAt: fallbackAccount.lastCheckedAt ?? fallbackAccount.updatedAt,
            source: "local_cache",
            rawData: null,
            createdAt: fallbackAccount.createdAt
          }
        : null,
    previous,
    followerHistory: historySnapshots.map((snapshot) => ({
      id: snapshot.id,
      recordedAt: snapshot.recordedAt.toISOString(),
      followers: snapshot.followers,
      accountName: snapshot.accountName,
      avatarUrl: snapshot.avatarUrl
    }))
  };
}

export async function collectFollowerSnapshot(accountUrl: string) {
  const config = await getDashboardConfig();
  const normalizedUrl = normalizeSpaceUrl(accountUrl || config.followerMonitorSpaceUrl || "");
  await BilibiliParser.setCookie(await getBilibiliCookie());
  const metrics = await BilibiliParser.getFollowerMetrics(normalizedUrl);
  await saveDashboardConfig({ ...config, followerMonitorSpaceUrl: metrics.accountUrl });
  const latestSnapshot = await prisma.followerSnapshot.findFirst({
    where: { platform: metrics.platform, accountId: metrics.accountId },
    orderBy: { recordedAt: "desc" }
  });
  const existingAccount = await prisma.platformAccount.findUnique({ where: { accountUrl: metrics.accountUrl } });
  const savedAccountName = metrics.accountName ?? pickAccountName(existingAccount?.accountName, await getMostCommonBilibiliAuthor());
  await prisma.platformAccount.upsert({
    where: { accountUrl: metrics.accountUrl },
    create: {
      platform: "bilibili",
      accountName: savedAccountName ?? `B站空间 ${metrics.accountId}`,
      accountUrl: metrics.accountUrl,
      accountId: metrics.accountId,
      lastCheckedAt: new Date(metrics.collectedAt)
    },
    update: {
      accountName: savedAccountName ?? `B站空间 ${metrics.accountId}`,
      accountId: metrics.accountId,
      lastCheckedAt: new Date(metrics.collectedAt)
    }
  });

  if (latestSnapshot && latestSnapshot.followers === metrics.followers && Date.now() - latestSnapshot.recordedAt.getTime() < 2 * 60 * 1000) {
    return latestSnapshot;
  }

  return prisma.followerSnapshot.create({
    data: {
      platform: metrics.platform,
      accountId: metrics.accountId,
      accountUrl: metrics.accountUrl,
      accountName: metrics.accountName,
      avatarUrl: metrics.avatarUrl,
      followers: metrics.followers,
      recordedAt: new Date(metrics.collectedAt),
      source: "auto_scrape",
      rawData: JSON.stringify(metrics.rawData)
    }
  });
}

function normalizeSpaceUrl(value: string) {
  const trimmed = value.trim();
  const mid = safeSpaceId(trimmed);
  if (!mid) throw new Error("请输入 B站空间链接，例如 https://space.bilibili.com/1140672573");
  return `https://space.bilibili.com/${mid}`;
}

function safeSpaceId(value: string) {
  return value.match(/space\.bilibili\.com\/(\d+)/i)?.[1] ?? value.match(/^\d+$/)?.[0] ?? "";
}

function findFollowerComparisonSnapshot(
  latest: {
    followers: number;
    recordedAt: Date;
  },
  snapshots: Array<{
    id: string;
    followers: number;
    recordedAt: Date;
    accountName?: string | null;
    avatarUrl?: string | null;
  }>
) {
  const fifteenMinutesAgo = latest.recordedAt.getTime() - 15 * 60 * 1000;
  return (
    snapshots.find((snapshot) => snapshot.recordedAt.getTime() <= fifteenMinutesAgo) ??
    snapshots.find((snapshot) => snapshot.followers !== latest.followers) ??
    snapshots[1] ??
    null
  );
}

async function getMostCommonBilibiliAuthor() {
  const authors = await prisma.video.groupBy({
    by: ["author"],
    where: {
      platform: "bilibili",
      author: { not: null }
    },
    _count: { author: true },
    orderBy: { _count: { author: "desc" } },
    take: 1
  });
  return authors[0]?.author ?? null;
}

function pickAccountName(...candidates: Array<string | null | undefined>) {
  return candidates.find((name) => name && !/^B站空间\s+\d+$/.test(name)) ?? candidates.find(Boolean) ?? null;
}
