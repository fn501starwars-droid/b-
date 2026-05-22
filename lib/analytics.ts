import type { Video, VideoSnapshot } from "@prisma/client";
import type { GrowthAnalysis, SnapshotInput, VideoStatus } from "@/lib/types";
import { DEFAULT_DASHBOARD_CONFIG, type CustomStatusRule, type StatusCondition, type StatusRules } from "@/lib/settings";

function value(input?: number | null) {
  return input ?? 0;
}

function ratio(numerator: number, denominator: number) {
  if (!denominator || denominator <= 0) return 0;
  return numerator / denominator;
}

const QUARTER_HOUR_MS = 15 * 60 * 1000;

function quarterHourBucket(date: Date) {
  return Math.floor(date.getTime() / QUARTER_HOUR_MS) * QUARTER_HOUR_MS;
}

function findPreviousTimeNodeSnapshot(ordered: SnapshotInput[], current: SnapshotInput | undefined) {
  if (!current) return null;
  const currentBucket = quarterHourBucket(current.recordedAt);
  const previousBucket = currentBucket - QUARTER_HOUR_MS;
  const candidates = ordered.filter((snapshot) => snapshot.recordedAt.getTime() < current.recordedAt.getTime());
  const previousNodeSnapshot = candidates
    .filter((snapshot) => quarterHourBucket(snapshot.recordedAt) === previousBucket)
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0];
  if (previousNodeSnapshot) return previousNodeSnapshot;

  return candidates
    .filter((snapshot) => quarterHourBucket(snapshot.recordedAt) < currentBucket)
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0] ?? null;
}

function timeNodeHoursBetween(current: SnapshotInput | undefined, previous: SnapshotInput | null) {
  if (!current || !previous) return 0;
  const currentBucket = quarterHourBucket(current.recordedAt);
  const previousBucket = quarterHourBucket(previous.recordedAt);
  return Math.max(QUARTER_HOUR_MS / 3600000, (currentBucket - previousBucket) / 3600000);
}

function findViewsNear(snapshots: SnapshotInput[], publishedAt: Date | null | undefined, hours: number) {
  if (!publishedAt || snapshots.length === 0) return null;
  const target = publishedAt.getTime() + hours * 3600000;
  const candidate = snapshots
    .filter((snapshot) => snapshot.recordedAt.getTime() <= target)
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0];
  return candidate?.views ?? null;
}

export function getNextRefreshAt(publishedAt?: Date | null, now = new Date()) {
  if (!publishedAt) return new Date(now.getTime() + 24 * 3600000);
  const ageHours = (now.getTime() - publishedAt.getTime()) / 3600000;
  const intervalHours =
    ageHours <= 24 ? 1 : ageHours <= 72 ? 3 : ageHours <= 168 ? 6 : ageHours <= 720 ? 24 : 168;
  return new Date(now.getTime() + intervalHours * 3600000);
}

export function analyzeSnapshots(
  video: Pick<Video, "publishedAt">,
  snapshots: SnapshotInput[],
  accountRecentAverageViews = 0,
  accountRecentMedianViews = 0,
  accountRecentAverageInteractionRate = 0,
  statusRules: StatusRules = DEFAULT_DASHBOARD_CONFIG.statusRules
): GrowthAnalysis {
  const ordered = [...snapshots].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  const current = ordered.at(-1);
  const previous = findPreviousTimeNodeSnapshot(ordered, current);

  const views = value(current?.views);
  const likes = value(current?.likes);
  const comments = value(current?.comments);
  const shares = value(current?.shares);
  const favorites = value(current?.favorites);
  const coins = value(current?.coins);
  const danmaku = value(current?.danmaku);
  const newFollowers = value(current?.newFollowers);
  const interactions = likes + comments + shares + favorites + coins + danmaku;

  const viewGrowth = views - value(previous?.views);
  const likeGrowth = likes - value(previous?.likes);
  const commentGrowth = comments - value(previous?.comments);
  const shareGrowth = shares - value(previous?.shares);
  const favoriteGrowth = favorites - value(previous?.favorites);
  const coinGrowth = coins - value(previous?.coins);
  const danmakuGrowth = danmaku - value(previous?.danmaku);
  const followerGrowth = newFollowers - value(previous?.newFollowers);
  const hours = timeNodeHoursBetween(current, previous);
  const interactionGrowth = likeGrowth + commentGrowth + shareGrowth + favoriteGrowth + coinGrowth + danmakuGrowth;
  const hourlyViewGrowth = hours ? viewGrowth / hours : 0;
  const hourlyLikeGrowth = hours ? likeGrowth / hours : 0;
  const hourlyInteractionGrowth = hours ? interactionGrowth / hours : 0;

  const interactionRate = ratio(interactions, views);
  const publishedAt = video.publishedAt;
  const ageHours = publishedAt ? (Date.now() - publishedAt.getTime()) / 3600000 : 9999;
  const views24h = findViewsNear(ordered, publishedAt, 24);
  const views48h = findViewsNear(ordered, publishedAt, 48);
  const views7d = findViewsNear(ordered, publishedAt, 24 * 7);
  const views30d = findViewsNear(ordered, publishedAt, 24 * 30);

  const conditionValues = {
    views,
    likes,
    comments,
    shares,
    favorites,
    coins,
    danmaku,
    interactions,
    interactionRate,
    likeRate: ratio(likes, views),
    commentRate: ratio(comments, views),
    favoriteRate: ratio(favorites, views),
    viewGrowth,
    hourlyViewGrowth,
    hourlyInteractionGrowth,
    views24h: views24h ?? 0,
    views48h: views48h ?? 0,
    views7d: views7d ?? 0,
    views30d: views30d ?? 0,
    ageHours,
    accountRecentAverageViews,
    accountRecentMedianViews,
    accountRecentAverageInteractionRate
  };

  let statusKey: GrowthAnalysis["statusKey"] = "normal";
  let status: VideoStatus = statusRules.normal.label;
  const matchedRule = statusRules.customRules.find((rule) => matchesStatusRule(rule, conditionValues));
  if (matchedRule) {
    statusKey = matchedRule.id;
    status = matchedRule.label;
  }

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (hourlyViewGrowth > 0) strengths.push("播放增长仍在持续");
  if (interactionRate >= 0.06) strengths.push("互动率高于常规阈值");
  if (ratio(comments, views) >= 0.01) strengths.push("评论率较高，适合继续挖评论区选题");
  if (ratio(favorites, views) >= 0.02) strengths.push("收藏率较高，内容信息密度可能较强");
  if (views > 0 && interactionRate < 0.01) weaknesses.push("播放有了，但互动转化偏弱");
  if (views > 0 && ratio(comments, views) < 0.001) weaknesses.push("评论率偏低，争议点或讨论入口不足");
  if (viewGrowth <= 0 && ordered.length > 1) weaknesses.push("最近一次快照未出现新增播放");

  const review = buildReview(status, statusKey, {
    views,
    views24h,
    hourlyViewGrowth,
    interactionRate,
    strengths,
    weaknesses
  });

  return {
    status,
    statusKey,
    interactions,
    interactionRate,
    likeRate: ratio(likes, views),
    commentRate: ratio(comments, views),
    shareRate: ratio(shares, views),
    favoriteRate: ratio(favorites, views),
    coinRate: ratio(coins, views),
    danmakuRate: ratio(danmaku, views),
    followerRate: ratio(newFollowers, views),
    viewGrowth,
    likeGrowth,
    commentGrowth,
    shareGrowth,
    favoriteGrowth,
    coinGrowth,
    danmakuGrowth,
    followerGrowth,
    hourlyViewGrowth,
    hourlyLikeGrowth,
    hourlyInteractionGrowth,
    views24h,
    views48h,
    views7d,
    views30d,
    review,
    strengths,
    weaknesses
  };
}

function matchesStatusRule(rule: CustomStatusRule, values: Record<string, number>) {
  if (!rule.enabled || rule.conditions.length === 0) return false;
  const results = rule.conditions.map((condition) => matchesCondition(condition, values));
  return rule.match === "any" ? results.some(Boolean) : results.every(Boolean);
}

function matchesCondition(condition: StatusCondition, values: Record<string, number>) {
  const left = values[condition.metric] ?? 0;
  const targetMetricValue = values[condition.targetMetric] ?? 0;
  if (condition.targetType === "metric" && targetMetricValue <= 0) return false;
  const right = condition.targetType === "metric" ? targetMetricValue * condition.multiplier : condition.value;
  if (condition.operator === ">") return left > right;
  if (condition.operator === ">=") return left >= right;
  if (condition.operator === "<") return left < right;
  if (condition.operator === "<=") return left <= right;
  if (condition.operator === "!=") return left !== right;
  return left === right;
}

function buildReview(
  status: VideoStatus,
  statusKey: GrowthAnalysis["statusKey"],
  data: {
    views: number;
    views24h: number | null;
    hourlyViewGrowth: number;
    interactionRate: number;
    strengths: string[];
    weaknesses: string[];
  }
) {
  const lines = [`这条视频目前属于【${status}】状态。`];
  if (data.views24h !== null) {
    lines.push(`发布后 24 小时播放量记录为 ${data.views24h.toLocaleString("zh-CN")}。`);
  } else {
    lines.push(`当前最新播放量为 ${data.views.toLocaleString("zh-CN")}。`);
  }
  lines.push(`最近阶段每小时播放增长约为 ${Math.max(0, Math.round(data.hourlyViewGrowth)).toLocaleString("zh-CN")}。`);
  lines.push(`当前互动率为 ${(data.interactionRate * 100).toFixed(2)}%。`);
  if (data.strengths.length) lines.push(`优势：${data.strengths.join("；")}。`);
  if (data.weaknesses.length) lines.push(`短板：${data.weaknesses.join("；")}。`);
  lines.push(
    statusKey === "hot" || statusKey === "fastGrowth"
      ? "建议及时追加相关动态、置顶评论，并准备续集或切片。"
      : "建议继续观察下一次快照，并补充选题方向、标题风格等人工标签。"
  );
  return lines;
}

export function toSnapshotInput(snapshot: VideoSnapshot): SnapshotInput {
  return {
    views: snapshot.views,
    likes: snapshot.likes,
    comments: snapshot.comments,
    shares: snapshot.shares,
    favorites: snapshot.favorites,
    coins: snapshot.coins,
    danmaku: snapshot.danmaku,
    newFollowers: snapshot.newFollowers,
    completionRate: snapshot.completionRate,
    averageWatchTime: snapshot.averageWatchTime,
    ctr: snapshot.ctr,
    impressions: snapshot.impressions,
    profileVisits: snapshot.profileVisits,
    recordedAt: snapshot.recordedAt
  };
}
