import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { listVideos } from "@/lib/video-service";
import { analyzeSnapshots, toSnapshotInput } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import { DashboardVisualCard } from "@/components/dashboard-visuals";
import { CustomVisualHomeCard } from "@/components/custom-visuals";
import AtlasHomeCard from "@/components/atlas/atlas-home-card";
import type { AtlasGeoFeature } from "@/components/atlas/atlas-explorer";
import FollowerMonitor from "@/components/follower-monitor";
import { getFollowerMonitorData } from "@/lib/follower-service";
import { getAtlasData } from "@/lib/atlas";
import { getMetricValue } from "@/lib/metric-values";
import { getDashboardConfig, getMetricDefinitions } from "@/lib/settings";
import type { HomepageVisualKey } from "@/lib/settings";
import RefreshAllButton from "@/components/refresh-all-button";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const videos = await listVideos({ snapshotTake: 120 });
  const config = await getDashboardConfig();
  const followerMonitor = await getFollowerMonitorData();
  const [atlasData, atlasGeoFeatures] = await Promise.all([getAtlasData(), readAtlasGeoFeatures()]);
  const metricDefinitions = getMetricDefinitions(config);
  const totals = videos.reduce(
    (acc, video) => {
      const snapshot = video.snapshots[0];
      acc.views += snapshot?.views ?? 0;
      acc.interactions +=
        (snapshot?.likes ?? 0) +
        (snapshot?.comments ?? 0) +
        (snapshot?.shares ?? 0) +
        (snapshot?.favorites ?? 0) +
        (snapshot?.coins ?? 0) +
        (snapshot?.danmaku ?? 0);
      if (video.status === "爆款") acc.hot += 1;
      return acc;
    },
    { views: 0, interactions: 0, hot: 0 }
  );
  const dashboardVideos = videos.map((video) => {
    const snapshots = video.snapshots
      .slice()
      .reverse()
      .map(toSnapshotInput);
    const latest = video.snapshots[0];
    const analysis = analyzeSnapshots(video, snapshots, 0, 0, 0, config.statusRules);
    const metrics = Object.fromEntries(metricDefinitions.map((metric) => [metric.key, getMetricValue(metric.key, { latest, analysis }, metricDefinitions)]));
    const historyMetrics = snapshots.map((snapshot, index) => {
      const pointAnalysis = analyzeSnapshots(video, snapshots.slice(0, index + 1), 0, 0, 0, config.statusRules);
      const pointMetrics = Object.fromEntries(metricDefinitions.map((metric) => [metric.key, getMetricValue(metric.key, { latest: normalizeSnapshotMetricSource(snapshot), analysis: pointAnalysis }, metricDefinitions)]));
      return {
        recordedAt: snapshot.recordedAt.toISOString(),
        metrics: pointMetrics
      };
    });
    return {
      id: video.id,
      title: video.title ?? video.platformVideoId,
      author: video.author ?? "未知作者",
      status: video.status,
      platform: video.platform,
      publishedAt: video.publishedAt?.toISOString() ?? null,
      topicDirection: video.topicDirection,
      titleStyle: video.titleStyle,
      videoType: video.videoType,
      groups: video.groupMemberships.map((membership) => membership.group),
      views: latest?.views ?? 0,
      likes: latest?.likes ?? 0,
      comments: latest?.comments ?? 0,
      favorites: latest?.favorites ?? 0,
      coins: latest?.coins ?? 0,
      danmaku: latest?.danmaku ?? 0,
      interactions: analysis.interactions,
      interactionRate: analysis.interactionRate,
      viewGrowth: analysis.viewGrowth,
      hourlyViewGrowth: analysis.hourlyViewGrowth,
      metrics,
      snapshots: historyMetrics
    };
  });
  const homepageCustomVisualMap = new Map(config.customVisuals.filter((visual) => config.homepageCustomVisualIds.includes(visual.id)).map((visual) => [visual.id, visual]));
  const followerLatest = followerMonitor.latest
    ? {
        id: followerMonitor.latest.id,
        followers: followerMonitor.latest.followers,
        recordedAt: followerMonitor.latest.recordedAt.toISOString(),
        accountName: followerMonitor.latest.accountName,
        avatarUrl: followerMonitor.latest.avatarUrl
      }
    : null;
  const followerPrevious = followerMonitor.previous
    ? {
        id: followerMonitor.previous.id,
        followers: followerMonitor.previous.followers,
        recordedAt: followerMonitor.previous.recordedAt.toISOString(),
        accountName: followerMonitor.previous.accountName,
        avatarUrl: followerMonitor.previous.avatarUrl
      }
    : null;
  const chartHistorySince = Date.now() - 48 * 60 * 60 * 1000;
  const videoViewHistory = videos.flatMap((video) =>
    video.snapshots
      .filter((snapshot) => snapshot.recordedAt.getTime() >= chartHistorySince && snapshot.views !== null && snapshot.views !== undefined)
      .map((snapshot) => ({
        id: snapshot.id,
        videoId: video.id,
        title: video.title ?? video.platformVideoId,
        recordedAt: snapshot.recordedAt.toISOString(),
        views: snapshot.views ?? 0
      }))
  );
  return (
    <div className="space-y-6">
      <FollowerMonitor accountUrl={followerMonitor.accountUrl} latest={followerLatest} previous={followerPrevious} followerHistory={followerMonitor.followerHistory} videoViewHistory={videoViewHistory} />
      <AtlasHomeCard data={atlasData} geoFeatures={atlasGeoFeatures} />

      <section className="flex flex-col gap-4 rounded border border-line bg-white p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm text-bilibili">B站半自动模式</p>
          <h1 className="mt-1 text-2xl font-semibold">视频数据追踪总览</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            输入 B站空间链接后，系统会扫描投稿并批量创建档案；也可以输入单条 BV 链接做单视频追踪。
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-3 md:justify-end">
          <RefreshAllButton disabled={videos.length === 0} />
          <Link href="/visualizations" className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium text-ink hover:border-bilibili">
            自定义可视化
          </Link>
          <Link href="/videos" className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium text-ink hover:border-bilibili">
            视频列表
          </Link>
          <Link href="/videos/new" className="inline-flex h-10 items-center justify-center rounded bg-bilibili px-4 text-sm font-medium text-white">
            导入视频
          </Link>
        </div>
      </section>

      <section className="metric-grid">
        <Metric label="追踪视频" value={videos.length.toString()} />
        <Metric label="总播放量" value={formatNumber(totals.views)} />
        <Metric label="总互动量" value={formatNumber(totals.interactions)} />
        <Metric label="爆款数量" value={totals.hot.toString()} />
      </section>

      {config.homepageVisualOrder.length > 0 && videos.length > 0 ? (
        <section className="grid gap-5 xl:grid-cols-2">
          {config.homepageVisualOrder.map((item) => {
            if (item.startsWith("preset:")) {
              const visualKey = item.slice("preset:".length) as HomepageVisualKey;
              return <DashboardVisualCard key={item} visualKey={visualKey} videos={dashboardVideos} />;
            }
            const visual = homepageCustomVisualMap.get(item.slice("custom:".length));
            return visual ? <CustomVisualHomeCard key={item} visual={visual} videos={dashboardVideos} metricDefinitions={metricDefinitions} /> : null;
          })}
        </section>
      ) : null}
    </div>
  );
}

async function readAtlasGeoFeatures() {
  try {
    const content = await readFile(path.join(process.cwd(), "public/maps/atlas-countries.geojson"), "utf8");
    const payload = JSON.parse(content) as { features?: AtlasGeoFeature[] };
    return payload.features ?? [];
  } catch {
    return [];
  }
}

function normalizeSnapshotMetricSource(snapshot: {
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  favorites?: number | null;
  coins?: number | null;
  danmaku?: number | null;
}) {
  return {
    views: snapshot.views ?? null,
    likes: snapshot.likes ?? null,
    comments: snapshot.comments ?? null,
    shares: snapshot.shares ?? null,
    favorites: snapshot.favorites ?? null,
    coins: snapshot.coins ?? null,
    danmaku: snapshot.danmaku ?? null
  };
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}
