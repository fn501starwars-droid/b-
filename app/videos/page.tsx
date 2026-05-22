import Link from "next/link";
import { listVideos } from "@/lib/video-service";
import { analyzeSnapshots, toSnapshotInput } from "@/lib/analytics";
import { getMetricValue } from "@/lib/metric-values";
import { getDashboardConfig, getMetricDefinitions } from "@/lib/settings";
import { listGroups } from "@/lib/groups";
import VideoTable from "@/components/video-table";

export const dynamic = "force-dynamic";

export default async function VideosPage() {
  const videos = await listVideos({ snapshotTake: 120 });
  const groups = await listGroups();
  const config = await getDashboardConfig();
  const metricDefinitions = getMetricDefinitions(config);
  const tableRows = videos.map((video) => {
    const snapshots = video.snapshots
      .slice()
      .reverse()
      .map(toSnapshotInput);
    const latest = video.snapshots[0];
    const analysis = analyzeSnapshots(video, snapshots, 0, 0, 0, config.statusRules);
    const metrics = Object.fromEntries(config.listMetrics.map((key) => [key, getMetricValue(key, { latest, analysis }, metricDefinitions)]));
    return {
      id: video.id,
      title: video.title ?? video.platformVideoId,
      author: video.author ?? "未知作者",
      status: analysis.status,
      statusKey: analysis.statusKey,
      publishedAt: video.publishedAt?.toISOString() ?? null,
      latestSnapshotAt: latest?.recordedAt.toISOString() ?? null,
      groups: video.groupMemberships.map((membership) => membership.group),
      metrics
    };
  });

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded border border-line bg-white p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-ink">
            返回总览
          </Link>
          <p className="mt-3 text-sm text-bilibili">视频档案</p>
          <h1 className="mt-1 text-2xl font-semibold">视频列表</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">搜索、筛选和排序全部视频，查看发布时间、内容分组和自定义数据变量。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/videos/export?format=xlsx" className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium text-ink hover:border-bilibili">
            导出 XLSX
          </a>
          <a href="/api/videos/export?format=dta" className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium text-ink hover:border-bilibili">
            导出 DTA
          </a>
          <Link href="/videos/new" className="inline-flex h-10 items-center justify-center rounded bg-bilibili px-4 text-sm font-medium text-white">
            导入视频
          </Link>
        </div>
      </section>

      <section className="overflow-hidden rounded border border-line bg-white">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-semibold">全部视频</h2>
        </div>
        {videos.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted">还没有视频档案。先添加一个 B站链接，第一条曲线就会长出来。</div>
        ) : (
          <VideoTable rows={tableRows} listMetrics={config.listMetrics} metricDefinitions={metricDefinitions} groups={groups} />
        )}
      </section>
    </div>
  );
}
