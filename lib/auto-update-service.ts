import { collectFollowerSnapshot } from "@/lib/follower-service";
import { prisma } from "@/lib/prisma";
import { getDashboardConfig } from "@/lib/settings";
import { importLatestBilibiliSpaceVideo, startRefreshAllVideos } from "@/lib/video-service";

const AUTO_UPDATE_INTERVAL_MS = 15 * 60 * 1000;
const AUTO_UPDATE_INTERVAL_MINUTES = AUTO_UPDATE_INTERVAL_MS / 60000;
const STALE_JOB_TIMEOUT_MS = 5 * 60 * 1000;
const ACTIVE_AUTO_UPDATE_JOB_TYPES = ["manual_refresh_all", "auto_refresh_all", "refresh_video"];
const DASHBOARD_AUTO_UPDATE_JOB_TYPES = ["auto_import_latest_video", "auto_import_missing_videos", "auto_refresh_all"];

type AutoUpdateState = {
  started: boolean;
  running: boolean;
  timer?: NodeJS.Timeout;
  lastRunAt?: Date;
  nextRunAt?: Date;
  lastMessage?: string;
};

const globalState = globalThis as typeof globalThis & {
  __videoDashboardAutoUpdate?: AutoUpdateState;
};

export function ensureAutoUpdateScheduler() {
  if (process.env.NEXT_PHASE === "phase-production-build") return getAutoUpdateState();
  const state = getAutoUpdateState();
  if (state.started) return state;

  state.started = true;
  scheduleNextAutoUpdate(state);
  state.lastMessage = "自动更新已启动，将按每小时 00、15、30、45 分更新粉丝量、扫描新视频和刷新全部视频数据。";
  return state;
}

export function getAutoUpdateState() {
  globalState.__videoDashboardAutoUpdate ??= {
    started: false,
    running: false
  };
  return globalState.__videoDashboardAutoUpdate;
}

export async function runAutoUpdateCycle(trigger: "interval" | "manual" = "manual") {
  const state = getAutoUpdateState();
  await markStaleRefreshJobs();
  if (state.running) {
    state.lastMessage = "上一轮自动更新还在运行，本轮已跳过。";
    return { started: false, reason: state.lastMessage };
  }

  const activeJob = await prisma.crawlerJob.findFirst({
    where: {
      jobType: { in: ACTIVE_AUTO_UPDATE_JOB_TYPES },
      status: { in: ["queued", "running"] }
    },
    orderBy: { createdAt: "desc" }
  });
  if (activeJob) {
    state.lastMessage = "已有全部更新任务在运行，本轮自动更新已跳过。";
    return { started: false, reason: state.lastMessage, activeJobId: activeJob.id };
  }

  state.running = true;
  state.lastRunAt = new Date();
  state.lastMessage = trigger === "interval" ? "自动更新开始。" : "手动触发自动更新流程。";

  try {
    const config = await getDashboardConfig();
    if (config.followerMonitorSpaceUrl?.trim()) {
      void collectFollowerForAutoUpdate(config.followerMonitorSpaceUrl);
      const discoveryJob = await startLatestVideoDiscoveryIfIdle(config.followerMonitorSpaceUrl, state);
      const refreshJob = await startRefreshAllVideos({
        jobType: "auto_refresh_all",
        targetUrl: "auto_every_15_minutes",
        alertType: "auto_refresh_all",
        alertTitle: "自动更新完成"
      });
      state.lastMessage = discoveryJob
        ? `自动更新已启动：后台正在检查最新一期视频，同时更新已有视频数据。视频更新任务 ${refreshJob.id} 正在运行。`
        : `自动更新已启动：最新视频检查任务仍在后台运行，本轮继续更新已有视频数据。视频更新任务 ${refreshJob.id} 正在运行。`;
      return { started: true, jobId: refreshJob.id, discoveryJobId: discoveryJob?.id ?? null };
    }

    const job = await startRefreshAllVideos({
      jobType: "auto_refresh_all",
      targetUrl: "auto_every_15_minutes",
      alertType: "auto_refresh_all",
      alertTitle: "自动更新完成"
    });
    state.lastMessage = `自动更新已启动：已扫描新视频，并开始更新全部视频数据。视频更新任务 ${job.id} 正在后台运行。`;
    return { started: true, jobId: job.id };
  } finally {
    state.running = false;
  }
}

async function collectFollowerForAutoUpdate(spaceUrl: string) {
  try {
    await collectFollowerSnapshot(spaceUrl);
  } catch (error) {
    const message = error instanceof Error ? error.message : "粉丝量更新失败";
    await prisma.alert.create({
      data: {
        alertType: "auto_follower_refresh_failed",
        title: "自动更新粉丝量失败",
        message,
        level: "medium"
      }
    });
  }
}

async function startLatestVideoDiscoveryIfIdle(spaceUrl: string, state: AutoUpdateState) {
  const activeDiscoveryJob = await prisma.crawlerJob.findFirst({
    where: {
      jobType: "auto_import_latest_video",
      status: { in: ["queued", "running"] }
    },
    orderBy: { updatedAt: "desc" }
  });
  if (activeDiscoveryJob) return null;

  const discoveryJob = await prisma.crawlerJob.create({
    data: {
      jobType: "auto_import_latest_video",
      platform: "bilibili",
      targetUrl: spaceUrl,
      status: "queued",
      scheduledAt: new Date(),
      progressMessage: "自动更新已开始，等待检查最新一期视频..."
    }
  });

  void runLatestVideoDiscovery(spaceUrl, discoveryJob.id, state);
  return discoveryJob;
}

async function runLatestVideoDiscovery(spaceUrl: string, discoveryJobId: string, state: AutoUpdateState) {
  try {
    const discovery = await importLatestBilibiliSpaceVideo(spaceUrl, {
      existingJobId: discoveryJobId,
      jobType: "auto_import_latest_video",
      targetUrl: spaceUrl,
      alertType: "auto_import_latest_video",
      alertTitle: "自动导入最新视频"
    });
    state.lastMessage =
      discovery.importedCount > 0
        ? "已自动导入最新一期视频。"
        : discovery.skippedCount > 0
          ? "最新一期视频已在看板中，本轮无需导入。"
          : "最新一期视频检查完成，本轮没有导入。";
  } catch (error) {
    const message = error instanceof Error ? error.message : "自动更新流程失败";
    state.lastMessage = message;
    await prisma.alert.create({
      data: {
        alertType: "auto_refresh_all",
        title: "自动更新失败",
        message,
        level: "medium"
      }
    });
  }
}

export { AUTO_UPDATE_INTERVAL_MINUTES };

export function getNextQuarterHourRunAt(now = new Date()) {
  const nextRunAt = new Date(now);
  const nextMinute = (Math.floor(now.getMinutes() / AUTO_UPDATE_INTERVAL_MINUTES) + 1) * AUTO_UPDATE_INTERVAL_MINUTES;
  nextRunAt.setMinutes(nextMinute, 0, 0);
  return nextRunAt;
}

function scheduleNextAutoUpdate(state: AutoUpdateState) {
  state.nextRunAt = getNextQuarterHourRunAt();
  const delayMs = Math.max(1000, state.nextRunAt.getTime() - Date.now());
  state.timer = setTimeout(() => {
    scheduleNextAutoUpdate(state);
    void runAutoUpdateCycle("interval");
  }, delayMs);
  state.timer.unref?.();
}

export async function getAutoUpdateDashboardData() {
  const state = ensureAutoUpdateScheduler();
  await markStaleRefreshJobs();
  const [latestJobs, latestFollowerSnapshot, autoAlerts, activeRefreshJob] = await Promise.all([
    prisma.crawlerJob.findMany({
      where: { jobType: { in: DASHBOARD_AUTO_UPDATE_JOB_TYPES } },
      orderBy: { createdAt: "desc" },
      take: 8
    }),
    prisma.followerSnapshot.findFirst({ orderBy: { recordedAt: "desc" } }),
    prisma.alert.findMany({
      where: { alertType: { in: ["auto_refresh_all", "auto_follower_refresh_failed", "auto_import_latest_video", "auto_import_latest_video_failed", "auto_import_missing_videos", "auto_import_missing_videos_failed"] } },
      orderBy: { createdAt: "desc" },
      take: 5
    }),
    prisma.crawlerJob.findFirst({
      where: {
        jobType: { in: ["manual_refresh_all", "auto_refresh_all", "auto_import_latest_video"] },
        status: { in: ["queued", "running"] }
      },
      orderBy: { updatedAt: "desc" }
    })
  ]);

  return {
    scheduler: {
      started: state.started,
      running: state.running,
      lastRunAt: state.lastRunAt?.toISOString() ?? null,
      nextRunAt: state.nextRunAt?.toISOString() ?? null,
      lastMessage: state.lastMessage ?? null,
      intervalMinutes: AUTO_UPDATE_INTERVAL_MINUTES
    },
    activeJob: activeRefreshJob,
    latestJobs,
    latestFollowerSnapshot,
    autoAlerts
  };
}

async function markStaleRefreshJobs() {
  const staleBefore = new Date(Date.now() - STALE_JOB_TIMEOUT_MS);
  await prisma.crawlerJob.updateMany({
    where: {
      jobType: { in: ["manual_refresh_all", "auto_refresh_all", "auto_import_latest_video", "auto_import_missing_videos"] },
      status: { in: ["queued", "running"] },
      updatedAt: { lt: staleBefore }
    },
    data: {
      status: "failed",
      finishedAt: new Date(),
      errorMessage: "任务长时间没有进度，已自动标记为失败。可以重新点击立即更新一次。",
      progressMessage: "任务长时间没有进度，已自动标记为失败。"
    }
  });
  await prisma.crawlerJob.updateMany({
    where: {
      jobType: { in: ["refresh_video", "import_bilibili_space", "import_bilibili_urls"] },
      status: "running",
      updatedAt: { lt: staleBefore }
    },
    data: {
      status: "failed",
      finishedAt: new Date(),
      errorMessage: "任务长时间没有进度，已自动标记为失败。",
      progressMessage: "任务长时间没有进度，已自动标记为失败。"
    }
  });
}
