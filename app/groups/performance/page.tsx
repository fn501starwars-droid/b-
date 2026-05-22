import Link from "next/link";
import GroupPerformance from "@/components/group-performance";
import type { GroupPerformanceRow } from "@/components/group-performance";
import { analyzeSnapshots, toSnapshotInput } from "@/lib/analytics";
import { listGroups } from "@/lib/groups";
import { getDashboardConfig } from "@/lib/settings";
import { listVideos } from "@/lib/video-service";

export const dynamic = "force-dynamic";

export default async function GroupPerformancePage() {
  const [groups, videos, config] = await Promise.all([listGroups(), listVideos(), getDashboardConfig()]);
  const videoInputs = videos.map((video) => {
    const snapshots = video.snapshots
      .slice()
      .reverse()
      .map(toSnapshotInput);
    const latest = video.snapshots[0];
    const analysis = analyzeSnapshots(video, snapshots, 0, 0, 0, config.statusRules);
    return {
      id: video.id,
      title: video.title ?? video.platformVideoId,
      status: analysis.status,
      statusKey: analysis.statusKey,
      groups: video.groupMemberships.map((membership) => membership.group),
      views: latest?.views ?? 0,
      interactions: analysis.interactions,
      interactionRate: analysis.interactionRate
    };
  });
  const groupedVideoIds = new Set(videoInputs.filter((video) => video.groups.length > 0).map((video) => video.id));
  const rows: GroupPerformanceRow[] = groups
    .map((group) => {
      const groupVideos = videoInputs.filter((video) => video.groups.some((item) => item.id === group.id));
      const totalViews = groupVideos.reduce((sum, video) => sum + video.views, 0);
      const totalInteractions = groupVideos.reduce((sum, video) => sum + video.interactions, 0);
      const topVideo = [...groupVideos].sort((a, b) => b.views - a.views)[0];
      return {
        id: group.id,
        name: group.name,
        color: group.color,
        description: group.description,
        count: groupVideos.length,
        totalViews,
        averageViews: groupVideos.length ? totalViews / groupVideos.length : 0,
        totalInteractions,
        averageInteractionRate: groupVideos.length ? groupVideos.reduce((sum, video) => sum + video.interactionRate, 0) / groupVideos.length : 0,
        hotCount: groupVideos.filter((video) => video.statusKey === "hot").length,
        topVideoTitle: topVideo?.title ?? "",
        topVideoViews: topVideo?.views ?? 0
      };
    })
    .sort((a, b) => b.averageViews - a.averageViews);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded border border-line bg-white p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <Link href="/groups" className="text-sm text-muted hover:text-ink">
            返回分组管理
          </Link>
          <h1 className="mt-3 text-2xl font-semibold">分组表现分析</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">
            按内容分组查看视频数量、平均播放、互动率和爆款数量。一个视频属于多个分组时，会分别计入每个分组。
          </p>
        </div>
        <Link href="/settings" className="inline-flex h-10 items-center justify-center rounded border border-line bg-white px-4 text-sm font-medium text-ink hover:border-bilibili">
          设置首页图表
        </Link>
      </section>

      <GroupPerformance rows={rows} summary={{ totalGroups: groups.length, groupedVideos: groupedVideoIds.size, ungroupedVideos: videos.length - groupedVideoIds.size }} />
    </div>
  );
}
