import { prisma } from "@/lib/prisma";
import { analyzeSnapshots, getNextRefreshAt, toSnapshotInput } from "@/lib/analytics";
import { collectVideoMetrics } from "@/lib/platforms";
import { BilibiliParser } from "@/lib/platforms/bilibili";
import { getBilibiliCookie, getDashboardConfig } from "@/lib/settings";
import type { PlatformVideoMetrics } from "@/lib/types";

function stringOrNull(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

async function createSnapshot(videoId: string, metrics: PlatformVideoMetrics) {
  const shouldStoreRawData = process.env.STORE_RAW_SNAPSHOT_DATA === "true";
  return prisma.videoSnapshot.create({
    data: {
      videoId,
      recordedAt: new Date(metrics.collectedAt),
      views: metrics.views,
      likes: metrics.likes,
      comments: metrics.comments,
      shares: metrics.shares,
      favorites: metrics.favorites,
      coins: metrics.coins,
      danmaku: metrics.danmaku,
      source: "auto_scrape",
      rawData: shouldStoreRawData && metrics.rawData ? JSON.stringify(metrics.rawData) : null
    }
  });
}

const SPACE_IMPORT_MAX_VIDEOS = Number(process.env.BILIBILI_SPACE_IMPORT_MAX_VIDEOS ?? 0);
const SPACE_IMPORT_DELAY_MS = Number(process.env.BILIBILI_SPACE_IMPORT_DELAY_MS ?? 8000);
const SPACE_IMPORT_RECENT_SNAPSHOT_HOURS = Number(process.env.BILIBILI_SPACE_IMPORT_RECENT_SNAPSHOT_HOURS ?? 12);
const SPACE_IMPORT_RATE_LIMIT_DELAY_MS = Number(process.env.BILIBILI_SPACE_IMPORT_RATE_LIMIT_DELAY_MS ?? 60000);
const SPACE_IMPORT_RATE_LIMIT_RETRIES = Number(process.env.BILIBILI_SPACE_IMPORT_RATE_LIMIT_RETRIES ?? 20);
const AUTO_DISCOVERY_PAGE_SIZE = Number(process.env.BILIBILI_AUTO_DISCOVERY_PAGE_SIZE ?? 50);
const AUTO_DISCOVERY_PAGE_DELAY_MS = Number(process.env.BILIBILI_AUTO_DISCOVERY_PAGE_DELAY_MS ?? 0);
const REFRESH_VIDEO_TIMEOUT_MS = Number(process.env.BILIBILI_REFRESH_VIDEO_TIMEOUT_MS ?? 25000);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function upsertVideoFromMetrics(metrics: PlatformVideoMetrics) {
  return prisma.video.upsert({
    where: {
      platform_platformVideoId: {
        platform: metrics.platform,
        platformVideoId: metrics.videoId
      }
    },
    create: {
      platform: metrics.platform,
      platformVideoId: metrics.videoId,
      url: metrics.url,
      title: stringOrNull(metrics.title),
      author: stringOrNull(metrics.author),
      publishedAt: metrics.publishedAt ? new Date(metrics.publishedAt) : null,
      durationSeconds: metrics.durationSeconds,
      coverUrl: stringOrNull(metrics.coverUrl)
    },
    update: {
      url: metrics.url,
      title: stringOrNull(metrics.title),
      author: stringOrNull(metrics.author),
      publishedAt: metrics.publishedAt ? new Date(metrics.publishedAt) : undefined,
      durationSeconds: metrics.durationSeconds,
      coverUrl: stringOrNull(metrics.coverUrl)
    }
  });
}

async function applyBilibiliCookie() {
  BilibiliParser.setCookie(await getBilibiliCookie());
}

function extractBilibiliVideoUrls(input: string) {
  const bvids = [...new Set(input.match(/BV[0-9A-Za-z]{10}/g) ?? [])];
  return bvids.map((bvid) => `https://www.bilibili.com/video/${bvid}`);
}

export async function getAccountBaselines(excludeVideoId?: string) {
  const videos = await prisma.video.findMany({
    where: excludeVideoId ? { id: { not: excludeVideoId } } : undefined,
    orderBy: { publishedAt: "desc" },
    take: 30,
    include: {
      snapshots: {
        orderBy: { recordedAt: "desc" },
        take: 1
      }
    }
  });
  const views = videos.map((video) => video.snapshots[0]?.views ?? 0).filter((item) => item > 0);
  const rates = videos
    .map((video) => {
      const snapshot = video.snapshots[0];
      if (!snapshot?.views) return 0;
      const interactions =
        (snapshot.likes ?? 0) +
        (snapshot.comments ?? 0) +
        (snapshot.shares ?? 0) +
        (snapshot.favorites ?? 0) +
        (snapshot.coins ?? 0) +
        (snapshot.danmaku ?? 0);
      return interactions / snapshot.views;
    })
    .filter((item) => item > 0);

  const averageViews = views.length ? views.reduce((sum, item) => sum + item, 0) / views.length : 0;
  const sorted = [...views].sort((a, b) => a - b);
  const medianViews = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const averageInteractionRate = rates.length ? rates.reduce((sum, item) => sum + item, 0) / rates.length : 0;

  return { averageViews, medianViews, averageInteractionRate };
}

async function refreshStatus(videoId: string) {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: { snapshots: { orderBy: { recordedAt: "asc" } } }
  });
  if (!video) return null;

  const baselines = await getAccountBaselines(video.id);
  const config = await getDashboardConfig();
  const analysis = analyzeSnapshots(
    video,
    video.snapshots.map(toSnapshotInput),
    baselines.averageViews,
    baselines.medianViews,
    baselines.averageInteractionRate,
    config.statusRules
  );

  await prisma.video.update({
    where: { id: video.id },
    data: { status: analysis.status }
  });

  if (["hot", "fastGrowth", "weakStart", "lowPerformance"].includes(analysis.statusKey)) {
    const existing = await prisma.alert.findFirst({
      where: {
        videoId: video.id,
        alertType: analysis.status,
        createdAt: { gte: new Date(Date.now() - 24 * 3600000) }
      }
    });
    if (!existing) {
      await prisma.alert.create({
        data: {
          videoId: video.id,
          alertType: analysis.status,
          title: `${analysis.status}：${video.title ?? "未命名视频"}`,
          message: analysis.review.join("\n"),
          level: analysis.statusKey === "hot" ? "high" : "medium"
        }
      });
    }
  }

  return analysis;
}

export async function addVideoByUrl(url: string) {
  const scheduledAt = new Date();
  const job = await prisma.crawlerJob.create({
    data: {
      jobType: "initial_collect",
      platform: "bilibili",
      targetUrl: url,
      status: "running",
      scheduledAt,
      startedAt: scheduledAt
    }
  });

  try {
    await applyBilibiliCookie();
    const metrics = await collectVideoMetrics(url);
    const video = await upsertVideoFromMetrics(metrics);

    await createSnapshot(video.id, metrics);
    await refreshStatus(video.id);
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "success", videoId: video.id, finishedAt: new Date() }
    });
    await prisma.alert.create({
      data: {
        videoId: video.id,
        alertType: "new_video",
        title: "新视频已创建",
        message: `已识别并创建视频档案：《${metrics.title ?? metrics.videoId}》。`,
        level: "info"
      }
    });

    return video;
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知采集错误";
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "failed", errorMessage: message, finishedAt: new Date() }
    });
    await prisma.alert.create({
      data: {
        alertType: "collect_failed",
        title: "数据采集失败",
        message,
        level: "high"
      }
    });
    throw error;
  }
}

export async function importBilibiliSpace(spaceUrl: string, existingJobId?: string) {
  const scheduledAt = new Date();
  const job = existingJobId
    ? await prisma.crawlerJob.update({
        where: { id: existingJobId },
        data: {
          status: "running",
          startedAt: scheduledAt,
          progressMessage: "正在读取 B站空间投稿列表..."
        }
      })
    : await prisma.crawlerJob.create({
        data: {
          jobType: "import_bilibili_space",
          platform: "bilibili",
          targetUrl: spaceUrl,
          status: "running",
          scheduledAt,
          startedAt: scheduledAt,
          progressMessage: "正在读取 B站空间投稿列表..."
        }
      });

  try {
    await applyBilibiliCookie();
    const updateProgress = async (message: string) => {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: { progressMessage: message }
      });
    };
    await updateProgress("第一步：正在从 UP 主动态流获取视频网址...");
    let space = await BilibiliParser.listSpaceVideoUrls(spaceUrl, {
      rateLimitDelayMs: SPACE_IMPORT_RATE_LIMIT_DELAY_MS,
      rateLimitRetries: SPACE_IMPORT_RATE_LIMIT_RETRIES,
      onProgress: updateProgress
    });

    if (space.videos.length === 0) {
      await updateProgress("动态流没有拿到视频网址，切换到投稿列表接口继续尝试...");
      space = await BilibiliParser.listSpaceVideos(spaceUrl, {
        rateLimitDelayMs: SPACE_IMPORT_RATE_LIMIT_DELAY_MS,
        rateLimitRetries: SPACE_IMPORT_RATE_LIMIT_RETRIES,
        onProgress: updateProgress
      });
    }

    const videosToImport =
      SPACE_IMPORT_MAX_VIDEOS > 0 ? space.videos.slice(0, Math.max(1, SPACE_IMPORT_MAX_VIDEOS)) : space.videos;
    const accountName = space.videos.find((video) => video.author)?.author ?? `B站空间 ${space.accountId}`;
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        totalCount: videosToImport.length,
        progressMessage: `第一步完成：已获得 ${space.videos.length} 个视频网址。第二步：开始逐条导入视频详情...`
      }
    });
    const account = await prisma.platformAccount.upsert({
      where: { accountUrl: space.accountUrl },
      create: {
        platform: "bilibili",
        accountName,
        accountUrl: space.accountUrl,
        accountId: space.accountId,
        isActive: true,
        lastCheckedAt: new Date()
      },
      update: {
        accountName,
        accountId: space.accountId,
        isActive: true,
        lastCheckedAt: new Date()
      }
    });

    const imported: Array<{ id: string }> = [];
    const skipped: Array<{ bvid: string; reason: string }> = [];
    const failed: Array<{ bvid: string; error: string }> = [];

    for (const item of videosToImport) {
      try {
        const existing = await prisma.video.findUnique({
          where: {
            platform_platformVideoId: {
              platform: "bilibili",
              platformVideoId: item.bvid
            }
          },
          include: {
            snapshots: {
              orderBy: { recordedAt: "desc" },
              take: 1
            }
          }
        });
        const latestSnapshot = existing?.snapshots[0];
        const recentSnapshotCutoff = Date.now() - SPACE_IMPORT_RECENT_SNAPSHOT_HOURS * 3600000;
        if (latestSnapshot && latestSnapshot.recordedAt.getTime() >= recentSnapshotCutoff) {
          skipped.push({ bvid: item.bvid, reason: "近期已有快照" });
          await prisma.crawlerJob.update({
            where: { id: job.id },
            data: {
              processedCount: { increment: 1 },
              skippedCount: { increment: 1 },
              progressMessage: `跳过 ${item.title ?? item.bvid}：近期已有快照`
            }
          });
          continue;
        }

        const metrics = await collectVideoMetrics(`https://www.bilibili.com/video/${item.bvid}`);
        const video = await upsertVideoFromMetrics({
          ...metrics,
          title: metrics.title ?? item.title,
          author: metrics.author ?? item.author,
          publishedAt: metrics.publishedAt ?? item.publishedAt,
          durationSeconds: metrics.durationSeconds ?? item.durationSeconds,
          coverUrl: metrics.coverUrl ?? item.coverUrl
        });
        await createSnapshot(video.id, metrics);
        await refreshStatus(video.id);
        imported.push(video);
        await prisma.crawlerJob.update({
          where: { id: job.id },
          data: {
            processedCount: { increment: 1 },
            successCount: { increment: 1 },
            progressMessage: `已导入：${metrics.title ?? item.title ?? item.bvid}；下一个视频将在 ${Math.round(SPACE_IMPORT_DELAY_MS / 1000)} 秒后开始。`
          }
        });
        await sleep(SPACE_IMPORT_DELAY_MS);
      } catch (error) {
        failed.push({
          bvid: item.bvid,
          error: error instanceof Error ? error.message : "未知采集错误"
        });
        await prisma.crawlerJob.update({
          where: { id: job.id },
          data: {
            processedCount: { increment: 1 },
            failedCount: { increment: 1 },
            progressMessage: `导入失败：${item.title ?? item.bvid}`
          }
        });
        await sleep(SPACE_IMPORT_DELAY_MS);
      }
    }

    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: videosToImport.length > 0 && failed.length === videosToImport.length ? "failed" : "success",
        errorMessage: failed.length ? `有 ${failed.length} 条视频导入失败` : null,
        progressMessage: `导入完成：成功 ${imported.length} 条，跳过 ${skipped.length} 条，失败 ${failed.length} 条。`,
        finishedAt: new Date()
      }
    });

    await prisma.alert.create({
      data: {
        alertType: "space_import",
        title: "B站空间导入完成",
        message: `已扫描 ${space.videos.length} 条视频，本次处理最近 ${videosToImport.length} 条，成功导入 ${imported.length} 条，跳过 ${skipped.length} 条，失败 ${failed.length} 条。`,
        level: failed.length ? "medium" : "info"
      }
    });

    return {
      account,
      scannedCount: space.videos.length,
      processedCount: videosToImport.length,
      importedCount: imported.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      firstVideoId: imported[0]?.id ?? null,
      skipped,
      failed
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知空间导入错误";
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "failed", errorMessage: message, finishedAt: new Date() }
    });
    await prisma.alert.create({
      data: {
        alertType: "space_import_failed",
        title: "B站空间导入失败",
        message,
        level: "high"
      }
    });
    throw error;
  }
}

export async function startBilibiliSpaceImport(spaceUrl: string) {
  const scheduledAt = new Date();
  const job = await prisma.crawlerJob.create({
    data: {
      jobType: "import_bilibili_space",
      platform: "bilibili",
      targetUrl: spaceUrl,
      status: "queued",
      scheduledAt,
      progressMessage: "任务已创建，等待开始导入..."
    }
  });

  void importBilibiliSpace(spaceUrl, job.id).catch(async (error) => {
    const message = error instanceof Error ? error.message : "未知空间导入错误";
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        errorMessage: message,
        progressMessage: message,
        finishedAt: new Date()
      }
    });
  });

  return job;
}

export async function importMissingBilibiliSpaceVideos(
  spaceUrl: string,
  options?: {
    existingJobId?: string;
    jobType?: string;
    alertType?: string;
    alertTitle?: string;
    targetUrl?: string;
    rateLimitDelayMs?: number;
    rateLimitRetries?: number;
    maxPages?: number;
    pageSize?: number;
    pageDelayMs?: number;
    skipOnRateLimit?: boolean;
    preferArchiveList?: boolean;
  }
) {
  const scheduledAt = new Date();
  const job = options?.existingJobId
    ? await prisma.crawlerJob.update({
        where: { id: options.existingJobId },
        data: {
          status: "running",
          startedAt: scheduledAt,
          progressMessage: "正在扫描 B站空间，查找未导入的视频..."
        }
      })
    : await prisma.crawlerJob.create({
        data: {
          jobType: options?.jobType ?? "auto_import_missing_videos",
          platform: "bilibili",
          targetUrl: options?.targetUrl ?? spaceUrl,
          status: "running",
          scheduledAt,
          startedAt: scheduledAt,
          progressMessage: "正在扫描 B站空间，查找未导入的视频..."
        }
      });

  try {
    await applyBilibiliCookie();
    const updateProgress = async (message: string) => {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: { progressMessage: message }
      });
    };

    await updateProgress("第一步：正在从 UP 主动态流获取视频网址...");
    let space = await BilibiliParser.listSpaceVideoUrls(spaceUrl, {
      rateLimitDelayMs: options?.rateLimitDelayMs ?? SPACE_IMPORT_RATE_LIMIT_DELAY_MS,
      rateLimitRetries: options?.rateLimitRetries ?? SPACE_IMPORT_RATE_LIMIT_RETRIES,
      onProgress: updateProgress
    });

    if (space.videos.length === 0) {
      await updateProgress("动态流没有拿到视频网址，切换到投稿列表接口继续尝试...");
      space = await BilibiliParser.listSpaceVideos(spaceUrl, {
        rateLimitDelayMs: options?.rateLimitDelayMs ?? SPACE_IMPORT_RATE_LIMIT_DELAY_MS,
        rateLimitRetries: options?.rateLimitRetries ?? SPACE_IMPORT_RATE_LIMIT_RETRIES,
        onProgress: updateProgress
      });
    }

    const existingVideos = await prisma.video.findMany({
      where: { platform: "bilibili" },
      select: { platformVideoId: true, url: true }
    });
    const existingBvids = new Set(existingVideos.map((video) => video.platformVideoId));
    const existingUrls = new Set(existingVideos.map((video) => normalizeBilibiliVideoUrl(video.url)));
    const missingVideos = space.videos.filter((video) => !existingBvids.has(video.bvid) && !existingUrls.has(normalizeBilibiliVideoUrl(`https://www.bilibili.com/video/${video.bvid}`)));
    const videosToImport =
      SPACE_IMPORT_MAX_VIDEOS > 0 ? missingVideos.slice(0, Math.max(1, SPACE_IMPORT_MAX_VIDEOS)) : missingVideos;
    const accountName = space.videos.find((video) => video.author)?.author ?? `B站空间 ${space.accountId}`;

    await prisma.platformAccount.upsert({
      where: { accountUrl: space.accountUrl },
      create: {
        platform: "bilibili",
        accountName,
        accountUrl: space.accountUrl,
        accountId: space.accountId,
        isActive: true,
        lastCheckedAt: new Date()
      },
      update: {
        accountName,
        accountId: space.accountId,
        isActive: true,
        lastCheckedAt: new Date()
      }
    });

    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        totalCount: videosToImport.length,
        skippedCount: space.videos.length - missingVideos.length,
        progressMessage:
          videosToImport.length > 0
            ? `已扫描 ${space.videos.length} 条投稿，发现 ${missingVideos.length} 条未导入视频，开始导入...`
            : `已扫描 ${space.videos.length} 条投稿，没有发现未导入的视频。`
      }
    });

    const imported: Array<{ id: string }> = [];
    const failed: Array<{ bvid: string; error: string }> = [];

    for (const item of videosToImport) {
      try {
        const metrics = await collectVideoMetrics(`https://www.bilibili.com/video/${item.bvid}`);
        const video = await upsertVideoFromMetrics({
          ...metrics,
          title: metrics.title ?? item.title,
          author: metrics.author ?? item.author,
          publishedAt: metrics.publishedAt ?? item.publishedAt,
          durationSeconds: metrics.durationSeconds ?? item.durationSeconds,
          coverUrl: metrics.coverUrl ?? item.coverUrl
        });
        await createSnapshot(video.id, metrics);
        await refreshStatus(video.id);
        imported.push(video);
        await prisma.crawlerJob.update({
          where: { id: job.id },
          data: {
            processedCount: { increment: 1 },
            successCount: { increment: 1 },
            progressMessage: `已自动导入新视频：${metrics.title ?? item.title ?? item.bvid}`
          }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "未知采集错误";
        failed.push({ bvid: item.bvid, error: message });
        await prisma.crawlerJob.update({
          where: { id: job.id },
          data: {
            processedCount: { increment: 1 },
            failedCount: { increment: 1 },
            progressMessage: `自动导入失败：${item.title ?? item.bvid}；${message}`
          }
        });
      }
      await sleep(SPACE_IMPORT_DELAY_MS);
    }

    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: videosToImport.length > 0 && failed.length === videosToImport.length ? "failed" : "success",
        errorMessage: failed.length ? `有 ${failed.length} 条新视频导入失败` : null,
        progressMessage: `新视频扫描完成：发现未导入 ${missingVideos.length} 条，成功导入 ${imported.length} 条，失败 ${failed.length} 条。`,
        finishedAt: new Date()
      }
    });

    if (imported.length > 0 || failed.length > 0) {
      await prisma.alert.create({
        data: {
          alertType: options?.alertType ?? "auto_import_missing_videos",
          title: options?.alertTitle ?? "自动发现新视频完成",
          message: `已扫描 ${space.videos.length} 条投稿，发现未导入 ${missingVideos.length} 条，成功导入 ${imported.length} 条，失败 ${failed.length} 条。`,
          level: failed.length ? "medium" : "info"
        }
      });
    }

    return {
      job,
      scannedCount: space.videos.length,
      missingCount: missingVideos.length,
      importedCount: imported.length,
      failedCount: failed.length,
      rateLimited: false,
      failed
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "自动扫描新视频失败";
    if (options?.skipOnRateLimit && isBilibiliRateLimitMessage(message)) {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: {
          status: "success",
          errorMessage: null,
          progressMessage: "B站本轮提示请求过于频繁，已跳过新视频扫描；下一轮自动更新会继续尝试。",
          finishedAt: new Date()
        }
      });
      return {
        job,
        scannedCount: 0,
        missingCount: 0,
        importedCount: 0,
        failedCount: 0,
        rateLimited: true,
        failed: []
      };
    }
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "failed", errorMessage: message, progressMessage: message, finishedAt: new Date() }
    });
    await prisma.alert.create({
      data: {
        alertType: options?.alertType ?? "auto_import_missing_videos_failed",
        title: "自动发现新视频失败",
        message,
        level: "medium"
      }
    });
    return {
      job,
      scannedCount: 0,
      missingCount: 0,
      importedCount: 0,
      failedCount: 1,
      rateLimited: false,
      failed: [{ bvid: "", error: message }]
    };
  }
}

export async function importLatestBilibiliSpaceVideo(
  spaceUrl: string,
  options?: {
    existingJobId?: string;
    jobType?: string;
    alertType?: string;
    alertTitle?: string;
    targetUrl?: string;
  }
) {
  const scheduledAt = new Date();
  const job = options?.existingJobId
    ? await prisma.crawlerJob.update({
        where: { id: options.existingJobId },
        data: {
          status: "running",
          startedAt: scheduledAt,
          progressMessage: "正在检查 B站空间最新一期视频..."
        }
      })
    : await prisma.crawlerJob.create({
        data: {
          jobType: options?.jobType ?? "auto_import_latest_video",
          platform: "bilibili",
          targetUrl: options?.targetUrl ?? spaceUrl,
          status: "running",
          scheduledAt,
          startedAt: scheduledAt,
          progressMessage: "正在检查 B站空间最新一期视频..."
        }
      });

  try {
    await applyBilibiliCookie();
    const updateProgress = async (message: string) => {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: { progressMessage: message }
      });
    };

    let space;
    try {
      await updateProgress("正在从空间动态流读取最新一期视频...");
      space = await BilibiliParser.listSpaceVideoUrls(spaceUrl, {
        maxPages: 1,
        rateLimitDelayMs: 1000,
        rateLimitRetries: 0,
        onProgress: updateProgress
      });
    } catch (error) {
      await updateProgress(`动态流没有读到最新视频，改用投稿列表读取最新一条：${error instanceof Error ? error.message : "未知错误"}`);
      try {
        space = await BilibiliParser.listSpaceVideos(spaceUrl, {
          maxPages: 1,
          pageSize: 1,
          rateLimitDelayMs: 1000,
          rateLimitRetries: 0,
          onProgress: updateProgress
        });
      } catch (archiveError) {
        await updateProgress(`投稿列表也没有读到最新视频，改用空间网页兜底：${archiveError instanceof Error ? archiveError.message : "未知错误"}`);
        space = await BilibiliParser.listLatestSpaceVideoFromHtml(spaceUrl);
      }
    }

    if (space.videos.length === 0) {
      await updateProgress("动态流没有拿到最新视频，改用投稿列表读取最新一条...");
      try {
        space = await BilibiliParser.listSpaceVideos(spaceUrl, {
          maxPages: 1,
          pageSize: 1,
          rateLimitDelayMs: 1000,
          rateLimitRetries: 0,
          onProgress: updateProgress
        });
      } catch (archiveError) {
        await updateProgress(`投稿列表也没有读到最新视频，改用空间网页兜底：${archiveError instanceof Error ? archiveError.message : "未知错误"}`);
        space = await BilibiliParser.listLatestSpaceVideoFromHtml(spaceUrl);
      }
    }

    const latestVideo = space.videos[0];
    if (!latestVideo) {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: {
          status: "success",
          totalCount: 0,
          progressMessage: "没有读取到最新视频，本轮不导入。",
          finishedAt: new Date()
        }
      });
      return { job, scannedCount: 0, importedCount: 0, skippedCount: 0, failedCount: 0, latestBvid: null };
    }

    const accountName = latestVideo.author ?? `B站空间 ${space.accountId}`;
    await prisma.platformAccount.upsert({
      where: { accountUrl: space.accountUrl },
      create: {
        platform: "bilibili",
        accountName,
        accountUrl: space.accountUrl,
        accountId: space.accountId,
        isActive: true,
        lastCheckedAt: new Date()
      },
      update: {
        accountName,
        accountId: space.accountId,
        isActive: true,
        lastCheckedAt: new Date()
      }
    });

    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        totalCount: 1,
        progressMessage: `已读取最新视频：${latestVideo.title ?? latestVideo.bvid}，正在检查是否已导入...`
      }
    });

    const existing = await prisma.video.findUnique({
      where: {
        platform_platformVideoId: {
          platform: "bilibili",
          platformVideoId: latestVideo.bvid
        }
      }
    });

    if (existing) {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: {
          status: "success",
          processedCount: 1,
          skippedCount: 1,
          progressMessage: `最新视频已在看板中：${latestVideo.title ?? latestVideo.bvid}，无需导入。`,
          finishedAt: new Date()
        }
      });
      return { job, scannedCount: 1, importedCount: 0, skippedCount: 1, failedCount: 0, latestBvid: latestVideo.bvid };
    }

    const metrics = await collectVideoMetrics(`https://www.bilibili.com/video/${latestVideo.bvid}`);
    const video = await upsertVideoFromMetrics({
      ...metrics,
      title: metrics.title ?? latestVideo.title,
      author: metrics.author ?? latestVideo.author,
      publishedAt: metrics.publishedAt ?? latestVideo.publishedAt,
      durationSeconds: metrics.durationSeconds ?? latestVideo.durationSeconds,
      coverUrl: metrics.coverUrl ?? latestVideo.coverUrl
    });
    await createSnapshot(video.id, metrics);
    await refreshStatus(video.id);

    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: "success",
        processedCount: 1,
        successCount: 1,
        progressMessage: `已自动导入最新视频：${metrics.title ?? latestVideo.title ?? latestVideo.bvid}`,
        finishedAt: new Date()
      }
    });
    await prisma.alert.create({
      data: {
        alertType: options?.alertType ?? "auto_import_latest_video",
        title: options?.alertTitle ?? "自动导入新视频",
        message: `已自动导入最新视频：${metrics.title ?? latestVideo.title ?? latestVideo.bvid}`,
        level: "info"
      }
    });

    return { job, scannedCount: 1, importedCount: 1, skippedCount: 0, failedCount: 0, latestBvid: latestVideo.bvid, videoId: video.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "检查最新视频失败";
    if (isBilibiliRateLimitMessage(message)) {
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: {
          status: "success",
          skippedCount: 1,
          errorMessage: null,
          progressMessage: "B站本轮提示请求过于频繁，已跳过最新视频检查；下一轮自动更新会继续尝试。",
          finishedAt: new Date()
        }
      });
      return { job, scannedCount: 0, importedCount: 0, skippedCount: 1, failedCount: 0, latestBvid: null, rateLimited: true };
    }
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        failedCount: 1,
        errorMessage: message,
        progressMessage: message,
        finishedAt: new Date()
      }
    });
    await prisma.alert.create({
      data: {
        alertType: options?.alertType ?? "auto_import_latest_video_failed",
        title: "自动检查最新视频失败",
        message,
        level: "medium"
      }
    });
    return { job, scannedCount: 0, importedCount: 0, skippedCount: 0, failedCount: 1, latestBvid: null, failed: [{ error: message }] };
  }
}

function isBilibiliRateLimitMessage(message: string) {
  return message.includes("请求过于频繁") || message.includes("风控") || message.includes("412") || message.includes("-412");
}

function normalizeBilibiliVideoUrl(url: string) {
  const bvid = url.match(/BV[0-9A-Za-z]{10}/)?.[0];
  return bvid ? `https://www.bilibili.com/video/${bvid}` : url.split("?")[0].replace(/\/$/, "");
}

export async function importBilibiliVideoUrls(input: string) {
  const urls = extractBilibiliVideoUrls(input);
  if (urls.length === 0) throw new Error("没有识别到 BV 视频链接");

  const scheduledAt = new Date();
  const job = await prisma.crawlerJob.create({
    data: {
      jobType: "import_bilibili_urls",
      platform: "bilibili",
      targetUrl: "manual_url_list",
      status: "queued",
      totalCount: urls.length,
      scheduledAt,
      progressMessage: `已识别 ${urls.length} 个视频链接，准备逐条导入...`
    }
  });

  void (async () => {
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "running", startedAt: new Date() }
    });
    for (const url of urls) {
      try {
        const video = await addVideoByUrl(url);
        await prisma.crawlerJob.update({
          where: { id: job.id },
          data: {
            processedCount: { increment: 1 },
            successCount: { increment: 1 },
            progressMessage: `已导入：${video.title ?? video.platformVideoId}`
          }
        });
      } catch (error) {
        await prisma.crawlerJob.update({
          where: { id: job.id },
          data: {
            processedCount: { increment: 1 },
            failedCount: { increment: 1 },
            progressMessage: error instanceof Error ? error.message : "导入失败"
          }
        });
      }
      await sleep(SPACE_IMPORT_DELAY_MS);
    }
    const latest = await prisma.crawlerJob.findUnique({ where: { id: job.id } });
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: latest?.failedCount === urls.length ? "failed" : "success",
        finishedAt: new Date(),
        progressMessage: `导入完成：成功 ${latest?.successCount ?? 0} 条，失败 ${latest?.failedCount ?? 0} 条。`
      }
    });
  })().catch(async (error) => {
    const message = error instanceof Error ? error.message : "导入失败";
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "failed", errorMessage: message, progressMessage: message, finishedAt: new Date() }
    });
  });

  return job;
}

export async function addBilibiliInput(url: string) {
  const urls = extractBilibiliVideoUrls(url);
  if (urls.length > 1) {
    const job = await importBilibiliVideoUrls(url);
    return {
      type: "space" as const,
      jobId: job.id
    };
  }

  if (urls.length === 1 && !BilibiliParser.detectSpace(url)) {
    return {
      type: "video" as const,
      video: await addVideoByUrl(urls[0])
    };
  }

  if (BilibiliParser.detectSpace(url)) {
    const job = await startBilibiliSpaceImport(url);
    return {
      type: "space" as const,
      jobId: job.id
    };
  }

  return {
    type: "video" as const,
    video: await addVideoByUrl(url)
  };
}

export async function getCrawlerJob(jobId: string) {
  return prisma.crawlerJob.findUnique({ where: { id: jobId } });
}

export async function refreshVideo(videoId: string) {
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video) throw new Error("视频不存在");

  const scheduledAt = new Date();
  const job = await prisma.crawlerJob.create({
    data: {
      jobType: "refresh_video",
      platform: video.platform,
      targetUrl: video.url,
      videoId: video.id,
      status: "running",
      scheduledAt,
      startedAt: scheduledAt
    }
  });

  try {
    await applyBilibiliCookie();
    const metrics = await collectVideoMetrics(video.url);
    await prisma.video.update({
      where: { id: video.id },
      data: {
        title: stringOrNull(metrics.title),
        author: stringOrNull(metrics.author),
        publishedAt: metrics.publishedAt ? new Date(metrics.publishedAt) : undefined,
        durationSeconds: metrics.durationSeconds,
        coverUrl: stringOrNull(metrics.coverUrl)
      }
    });
    await createSnapshot(video.id, metrics);
    const analysis = await refreshStatus(video.id);
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "success", finishedAt: new Date() }
    });
    return analysis;
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知采集错误";
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        errorMessage: message,
        retryCount: { increment: 1 },
        finishedAt: new Date()
      }
    });
    await prisma.alert.create({
      data: {
        videoId: video.id,
        alertType: "collect_failed",
        title: `采集失败：${video.title ?? video.platformVideoId}`,
        message,
        level: "high"
      }
    });
    throw error;
  }
}

export async function listVideos(options?: { snapshotTake?: number }) {
  return prisma.video.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      snapshots: {
        orderBy: { recordedAt: "desc" },
        take: options?.snapshotTake ?? 2
      },
      alerts: {
        where: { isRead: false },
        take: 3,
        orderBy: { createdAt: "desc" }
      },
      groupMemberships: { include: { group: true }, orderBy: { createdAt: "asc" } }
    }
  });
}

export async function getVideoDetail(videoId: string) {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: {
      snapshots: { orderBy: { recordedAt: "asc" } },
      crawlerJobs: { orderBy: { createdAt: "desc" }, take: 5 },
      alerts: { orderBy: { createdAt: "desc" }, take: 10 },
      groupMemberships: { include: { group: true }, orderBy: { createdAt: "asc" } }
    }
  });
  if (!video) return null;

  const baselines = await getAccountBaselines(video.id);
  const config = await getDashboardConfig();
  const analysis = analyzeSnapshots(
    video,
    video.snapshots.map(toSnapshotInput),
    baselines.averageViews,
    baselines.medianViews,
    baselines.averageInteractionRate,
    config.statusRules
  );
  const nextRefreshAt = getNextRefreshAt(video.publishedAt);
  return { video, analysis, nextRefreshAt };
}

export async function deleteVideo(videoId: string) {
  const video = await prisma.video.findUnique({ where: { id: videoId } });
  if (!video) throw new Error("视频不存在或已删除");

  await prisma.video.delete({ where: { id: videoId } });
  return video;
}

export async function refreshAllVideos() {
  const videos = await prisma.video.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, platformVideoId: true }
  });

  const results = [];
  for (const video of videos) {
    try {
      const analysis = await refreshVideo(video.id);
      results.push({
        videoId: video.id,
        title: video.title ?? video.platformVideoId,
        ok: true,
        status: analysis?.status ?? null
      });
      await sleep(1500);
    } catch (error) {
      results.push({
        videoId: video.id,
        title: video.title ?? video.platformVideoId,
        ok: false,
        error: error instanceof Error ? error.message : "未知错误"
      });
      await sleep(1500);
    }
  }

  const successCount = results.filter((result) => result.ok).length;
  const failedCount = results.length - successCount;
  await prisma.alert.create({
    data: {
      alertType: "manual_refresh_all",
      title: "手动更新完成",
      message: `本次手动更新 ${results.length} 条视频，成功 ${successCount} 条，失败 ${failedCount} 条。`,
      level: failedCount ? "medium" : "info"
    }
  });

  return {
    totalCount: results.length,
    successCount,
    failedCount,
    results
  };
}

export async function startRefreshAllVideos(options?: { jobType?: string; targetUrl?: string; alertType?: string; alertTitle?: string }) {
  const config = await getDashboardConfig();
  const concurrency = Math.max(1, Math.min(config.refreshConcurrency, 10));
  const batchDelayMs = Math.max(0, config.refreshBatchDelayMs);
  const videos = await prisma.video.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, platformVideoId: true }
  });
  const scheduledAt = new Date();
  const job = await prisma.crawlerJob.create({
    data: {
      jobType: options?.jobType ?? "manual_refresh_all",
      platform: "bilibili",
      targetUrl: options?.targetUrl ?? "all_videos",
      status: "queued",
      totalCount: videos.length,
      scheduledAt,
      progressMessage: `已创建更新任务，共 ${videos.length} 条视频；每批同时更新 ${concurrency} 条。`
    }
  });

  void (async () => {
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "running", startedAt: new Date(), progressMessage: "开始逐条更新视频..." }
    });

    for (let index = 0; index < videos.length; index += concurrency) {
      const batch = videos.slice(index, index + concurrency);
      await prisma.crawlerJob.update({
        where: { id: job.id },
        data: { progressMessage: `正在更新第 ${index + 1}-${Math.min(index + batch.length, videos.length)} 条，共 ${videos.length} 条。` }
      });

      await Promise.all(
        batch.map(async (video) => {
          try {
            const analysis = await withTimeout(
              refreshVideo(video.id),
              REFRESH_VIDEO_TIMEOUT_MS,
              `刷新超时：${Math.round(REFRESH_VIDEO_TIMEOUT_MS / 1000)} 秒内没有完成`
            );
            await prisma.crawlerJob.update({
              where: { id: job.id },
              data: {
                processedCount: { increment: 1 },
                successCount: { increment: 1 },
                progressMessage: `已更新：${video.title ?? video.platformVideoId}（${analysis?.status ?? "正常"}）`
              }
            });
          } catch (error) {
            await prisma.crawlerJob.update({
              where: { id: job.id },
              data: {
                processedCount: { increment: 1 },
                failedCount: { increment: 1 },
                progressMessage: `更新失败：${video.title ?? video.platformVideoId}；${error instanceof Error ? error.message : "未知错误"}`
              }
            });
          }
        })
      );

      if (index + concurrency < videos.length && batchDelayMs > 0) {
        await sleep(batchDelayMs);
      }
    }

    const latest = await prisma.crawlerJob.findUnique({ where: { id: job.id } });
    const failedCount = latest?.failedCount ?? 0;
    const successCount = latest?.successCount ?? 0;
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: {
        status: failedCount === videos.length && videos.length > 0 ? "failed" : "success",
        finishedAt: new Date(),
        progressMessage: `全部更新完成：成功 ${successCount} 条，失败 ${failedCount} 条。`
      }
    });

    await prisma.alert.create({
      data: {
        alertType: options?.alertType ?? "manual_refresh_all",
        title: options?.alertTitle ?? "手动更新完成",
        message: `本次${options?.jobType === "auto_refresh_all" ? "自动" : "手动"}更新 ${videos.length} 条视频，成功 ${successCount} 条，失败 ${failedCount} 条。`,
        level: failedCount ? "medium" : "info"
      }
    });
  })().catch(async (error) => {
    const message = error instanceof Error ? error.message : "更新失败";
    await prisma.crawlerJob.update({
      where: { id: job.id },
      data: { status: "failed", errorMessage: message, progressMessage: message, finishedAt: new Date() }
    });
  });

  return job;
}

export async function refreshDueVideos(limit = 10) {
  const videos = await prisma.video.findMany({
    include: {
      snapshots: { orderBy: { recordedAt: "desc" }, take: 1 }
    },
    take: limit
  });

  const now = new Date();
  const due = videos.filter((video) => {
    const lastSnapshot = video.snapshots[0];
    if (!lastSnapshot) return true;
    return getNextRefreshAt(video.publishedAt, lastSnapshot.recordedAt) <= now;
  });

  const results = [];
  for (const video of due) {
    try {
      results.push({ videoId: video.id, ok: true, analysis: await refreshVideo(video.id) });
    } catch (error) {
      results.push({
        videoId: video.id,
        ok: false,
        error: error instanceof Error ? error.message : "未知错误"
      });
    }
  }
  return results;
}
