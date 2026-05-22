import { refreshDueVideos } from "../lib/video-service";

const intervalMinutes = Number(process.env.REFRESH_WORKER_INTERVAL_MINUTES ?? 15);
const intervalMs = intervalMinutes * 60 * 1000;

async function tick() {
  const startedAt = new Date();
  console.log(`[worker] ${startedAt.toISOString()} checking due videos`);
  const results = await refreshDueVideos(10);
  console.log(`[worker] refreshed ${results.length} due videos`);
}

function getNextRunAt(now = new Date()) {
  const nextRunAt = new Date(now);
  const nextMinute = (Math.floor(now.getMinutes() / intervalMinutes) + 1) * intervalMinutes;
  nextRunAt.setMinutes(nextMinute, 0, 0);
  return nextRunAt;
}

function scheduleNextTick() {
  const nextRunAt = getNextRunAt();
  const delayMs = Math.max(1000, nextRunAt.getTime() - Date.now());
  console.log(`[worker] next check at ${nextRunAt.toISOString()}`);
  setTimeout(() => {
    scheduleNextTick();
    tick().catch((error) => {
      console.error("[worker] tick failed", error);
    });
  }, delayMs);
}

if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0 || intervalMs <= 0) {
  throw new Error("REFRESH_WORKER_INTERVAL_MINUTES must be a positive number");
}

scheduleNextTick();
