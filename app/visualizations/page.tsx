import Link from "next/link";
import { analyzeSnapshots, toSnapshotInput } from "@/lib/analytics";
import { getMetricValue } from "@/lib/metric-values";
import { getDashboardConfig, getMetricDefinitions } from "@/lib/settings";
import { listVideos } from "@/lib/video-service";
import CustomVisuals from "@/components/custom-visuals";

export const dynamic = "force-dynamic";

export default async function VisualizationsPage() {
  const videos = await listVideos({ snapshotTake: 120 });
  const config = await getDashboardConfig();
  const metricDefinitions = getMetricDefinitions(config);
  const visualVideos = videos.map((video) => {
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
      status: analysis.status,
      platform: video.platform,
      publishedAt: video.publishedAt?.toISOString() ?? null,
      topicDirection: video.topicDirection,
      titleStyle: video.titleStyle,
      videoType: video.videoType,
      groups: video.groupMemberships.map((membership) => membership.group),
      metrics,
      snapshots: historyMetrics
    };
  });

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded border border-line bg-white p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-ink">
            返回总览
          </Link>
          <h1 className="mt-3 text-2xl font-semibold">可视化设置</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">统一管理首页展示哪些图表，以及创建、编辑和保存自己的自定义可视化。</p>
        </div>
        <Link href="/settings" className="inline-flex h-10 items-center justify-center rounded border border-line px-4 text-sm font-medium hover:border-bilibili">
          管理变量
        </Link>
      </section>

      <CustomVisuals
        videos={visualVideos}
        metricDefinitions={metricDefinitions}
        initialVisuals={config.customVisuals}
        initialHomepageVisuals={config.homepageVisuals}
        initialHomepageCustomVisualIds={config.homepageCustomVisualIds}
        initialHomepageVisualOrder={config.homepageVisualOrder}
      />
    </div>
  );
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
